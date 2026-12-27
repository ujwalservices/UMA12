import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BackendUnavailableError,
  getOfflineGreetingReply,
  isBackendUnavailableError,
  normalizeBackendUrl,
  readJsonResponse,
} from './apiBase.ts';

test('normalizeBackendUrl allows http/https origins and strips paths/trailing slashes', () => {
  assert.equal(normalizeBackendUrl('https://uma-backend.run.app/'), 'https://uma-backend.run.app');
  assert.equal(
    normalizeBackendUrl('https://uma-backend.run.app/api/chat'),
    'https://uma-backend.run.app'
  );
  assert.equal(normalizeBackendUrl('http://192.168.1.5:3000/'), 'http://192.168.1.5:3000');
  assert.equal(normalizeBackendUrl('uma-backend.run.app'), 'https://uma-backend.run.app');
  assert.equal(normalizeBackendUrl('javascript:alert(1)'), '');
  assert.equal(normalizeBackendUrl('   '), '');
});

test('readJsonResponse converts HTML fallback into BackendUnavailableError', async () => {
  const htmlRes = new Response('<!doctype html><html><body>Uma</body></html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
  await assert.rejects(() => readJsonResponse(htmlRes), BackendUnavailableError);
});

test('readJsonResponse parses valid JSON cleanly', async () => {
  const jsonRes = new Response(JSON.stringify({ ok: true, reply: 'Namaste' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  const data = await readJsonResponse<{ ok: boolean; reply: string }>(jsonRes);
  assert.equal(data.ok, true);
  assert.equal(data.reply, 'Namaste');
});

test('isBackendUnavailableError detects syntax errors from HTML JSON parse', () => {
  assert.equal(isBackendUnavailableError(new BackendUnavailableError()), true);
  assert.equal(
    isBackendUnavailableError(new SyntaxError(`Unexpected token '<', "<!doctype "... is not valid JSON`)),
    true
  );
  assert.equal(isBackendUnavailableError(new Error('Rate limit hit')), false);
});

test('getOfflineGreetingReply handles common greetings and ignores normal queries', () => {
  const reply = getOfflineGreetingReply('hello', 'Ujwal');
  assert.ok(reply && reply.includes('Ujwal'));
  assert.ok(getOfflineGreetingReply('kaise ho?', 'Ujwal'));
  assert.equal(getOfflineGreetingReply('explain quantum computing', 'Ujwal'), null);
});
