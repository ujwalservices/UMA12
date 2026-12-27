import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProviderOrder,
  getCooldownMs,
  isQuotaOrRateLimitError,
  normalizeBaseUrl,
  parseKeyList,
  pickNextAvailableKeyIndex,
} from './providerRouter';

test('parseKeyList splits comma/newline keys, deduplicates, and ignores placeholders', () => {
  const keys = parseKeyList('MY_GEMINI_API_KEY', 'key_alpha_1234, key_beta_5678\nkey_alpha_1234;  key_gamma_9012');
  assert.deepEqual(keys, ['key_alpha_1234', 'key_beta_5678', 'key_gamma_9012']);
});

test('pickNextAvailableKeyIndex rotates around cooled-down keys', () => {
  const keys = ['k0', 'k1', 'k2'];
  const cooldowns = new Map<string, number>([
    ['gemini:0', 10000],
    ['gemini:1', 500],
  ]);
  assert.equal(pickNextAvailableKeyIndex(keys, cooldowns, 'gemini', 0, 1000), 1);
  assert.equal(pickNextAvailableKeyIndex(keys, cooldowns, 'gemini', 2, 1000), 2);
  cooldowns.set('gemini:1', 10000);
  cooldowns.set('gemini:2', 10000);
  assert.equal(pickNextAvailableKeyIndex(keys, cooldowns, 'gemini', 0, 1000), -1);
});

test('isQuotaOrRateLimitError and getCooldownMs classify limits accurately', () => {
  assert.equal(isQuotaOrRateLimitError(429, ''), true);
  assert.equal(isQuotaOrRateLimitError(500, 'RESOURCE_EXHAUSTED quota exceeded'), true);
  assert.equal(isQuotaOrRateLimitError(400, 'Bad request'), false);
  assert.equal(getCooldownMs('limit: 10 requests per day'), 10 * 60 * 1000);
  assert.equal(getCooldownMs('rate limit per minute'), 60 * 1000);
});

test('normalizeBaseUrl allows only http(s) URLs and trims trailing slash', () => {
  assert.equal(normalizeBaseUrl('http://localhost:11434/v1/'), 'http://localhost:11434/v1');
  assert.equal(normalizeBaseUrl('https://api.groq.com/openai/v1'), 'https://api.groq.com/openai/v1');
  assert.equal(normalizeBaseUrl('ftp://invalid.host'), null);
  assert.equal(normalizeBaseUrl('not-a-url'), null);
});

test('buildProviderOrder respects explicit preference, env order, and failover fallback', () => {
  assert.deepEqual(
    buildProviderOrder('auto', ['ollama', 'gemini', 'groq', 'claude', 'meta', 'manus'], 'groq,claude,meta'),
    ['groq', 'claude', 'meta', 'gemini', 'manus', 'ollama']
  );
  assert.deepEqual(
    buildProviderOrder('manus', ['gemini', 'claude', 'meta', 'manus']),
    ['manus', 'gemini', 'claude', 'meta']
  );
  assert.deepEqual(
    buildProviderOrder('ollama', ['gemini', 'groq', 'ollama']),
    ['ollama', 'gemini', 'groq']
  );
});
