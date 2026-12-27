import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateSafeArithmetic,
  runOfflineMath,
  findTaskMatch,
  pickOutfitForContext,
  extractMemoryFact,
} from './offlineAgent';

test('safe arithmetic evaluates precedence and parentheses without eval', () => {
  assert.equal(evaluateSafeArithmetic('1250 * 14'), 17500);
  assert.equal(evaluateSafeArithmetic('(100 + 50) * 2 / 3'), 100);
  assert.equal(evaluateSafeArithmetic('10 / 0'), null);
  assert.equal(evaluateSafeArithmetic('process.exit(1)'), null);
});

test('offline math handles English and Hinglish percentage phrases', () => {
  assert.deepEqual(runOfflineMath('18% of 45000'), { expression: '18% of 45000', result: 8100 });
  assert.deepEqual(runOfflineMath('50000 ka 12 percent'), { expression: '12% of 50000', result: 6000 });
  assert.equal(runOfflineMath('calc 2500 + 750')?.result, 3250);
});

test('findTaskMatch matches open tasks by keyword overlap', () => {
  const tasks = [
    { id: '1', title: 'File monthly GST return', category: 'Tax' as const, completed: false, createdAt: 'Today' },
    { id: '2', title: 'Build Android APK', category: 'Code' as const, completed: false, createdAt: 'Today' },
  ];
  assert.equal(findTaskMatch(tasks, 'GST return')?.id, '1');
  assert.equal(findTaskMatch(tasks, 'apk')?.id, '2');
});

test('pickOutfitForContext matches color words, cycling, and time-of-day self-choice', () => {
  assert.equal(pickOutfitForContext('red saree pehno', 'royal'), 'festive');
  assert.equal(pickOutfitForContext('green look karo', 'royal'), 'emerald');
  assert.equal(pickOutfitForContext('change outfit', 'royal'), 'festive');
  assert.equal(pickOutfitForContext('apni pasand se pehno', 'royal', 11), 'emerald');
  assert.equal(pickOutfitForContext('apni pasand se pehno', 'royal', 22), 'pastel');
});

test('extractMemoryFact captures explicit and preference statements', () => {
  assert.equal(extractMemoryFact('yaad rakhna mera office 10 baje khulta hai.'), 'mera office 10 baje khulta hai');
  assert.equal(extractMemoryFact('remember that I prefer short bullet answers'), 'I prefer short bullet answers');
  assert.equal(extractMemoryFact('mujhe masala chai pasand hai'), 'mujhe masala chai pasand hai');
  assert.equal(extractMemoryFact('aaj mausam kaisa hai'), null);
});
