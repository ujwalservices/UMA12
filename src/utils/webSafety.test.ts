import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractReadablePage,
  isPrivateOrBlockedIp,
  sanitizeExternalHref,
  validateSafePublicUrl,
} from './webSafety';

test('validateSafePublicUrl permits public https/http URLs and prepends https', () => {
  const ok1 = validateSafePublicUrl('example.com/docs');
  assert.equal(ok1.ok, true);
  if (ok1.ok) assert.equal(ok1.url.toString(), 'https://example.com/docs');

  const ok2 = validateSafePublicUrl('http://httpbin.org/html');
  assert.equal(ok2.ok, true);
});

test('validateSafePublicUrl blocks loopback, metadata, private IPs, and unsafe schemes', () => {
  assert.equal(validateSafePublicUrl('http://127.0.0.1:3000').ok, false);
  assert.equal(validateSafePublicUrl('http://localhost/admin').ok, false);
  assert.equal(validateSafePublicUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateSafePublicUrl('http://10.0.0.5/secret').ok, false);
  assert.equal(validateSafePublicUrl('http://192.168.1.1/').ok, false);
  assert.equal(validateSafePublicUrl('http://[::1]/').ok, false);
  assert.equal(validateSafePublicUrl('file:///etc/passwd').ok, false);
  assert.equal(validateSafePublicUrl('javascript:alert(1)').ok, false);
  assert.equal(isPrivateOrBlockedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrBlockedIp('93.184.216.34'), false);
});

test('extractReadablePage strips scripts/styles and sanitizes extracted links', () => {
  const html = `
    <html>
      <head><title>GST Filing &amp; Guide</title><script>alert("xss")</script></head>
      <body>
        <h1>Monthly Return Steps</h1>
        <p>File GSTR-3B before the 20th.</p>
        <a href="/next-page">Next Guide</a>
        <a href="javascript:evil()">Bad Link</a>
        <a href="https://127.0.0.1/hidden">Local Link</a>
      </body>
    </html>`;
  const page = extractReadablePage(html, 'https://example.com/gst');
  assert.equal(page.title, 'GST Filing & Guide');
  assert.ok(!page.excerpt.includes('alert("xss")'));
  assert.deepEqual(page.headings, ['Monthly Return Steps']);
  assert.deepEqual(page.links, [{ title: 'Next Guide', url: 'https://example.com/next-page' }]);
  assert.equal(sanitizeExternalHref('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalHref('https://drive.google.com'), 'https://drive.google.com/');
});
