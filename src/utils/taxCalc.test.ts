import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateIndianIncomeTax, calculateGst } from './taxCalc';

test('new regime gives zero tax up to 12.75L gross (12L taxable with 87A rebate)', () => {
  const res = calculateIndianIncomeTax({
    annualIncome: 1_275_000,
    deductions80C: 0,
    deductions80D: 0,
    hraExemption: 0,
    otherDeductions: 0,
  });
  assert.equal(res.newRegime.taxableIncome, 1_200_000);
  assert.equal(res.newRegime.totalTax, 0);
  assert.equal(res.recommended, 'new');
});

test('new regime applies marginal relief right above 12L taxable income', () => {
  const res = calculateIndianIncomeTax({
    annualIncome: 1_285_000, // 12,10,000 taxable
    deductions80C: 0,
    deductions80D: 0,
    hraExemption: 0,
    otherDeductions: 0,
  });
  assert.equal(res.newRegime.taxableIncome, 1_210_000);
  assert.equal(res.newRegime.taxBeforeCess, 10_000);
  assert.equal(res.newRegime.totalTax, 10_400);
});

test('old regime wins when deductions are large enough', () => {
  const res = calculateIndianIncomeTax({
    annualIncome: 1_800_000,
    deductions80C: 150_000,
    deductions80D: 50_000,
    hraExemption: 420_000,
    otherDeductions: 200_000,
  });
  assert.ok(res.oldRegime.taxableIncome < res.newRegime.taxableIncome);
  assert.equal(res.recommended, 'old');
  assert.equal(res.annualSavings, Math.abs(res.newRegime.totalTax - res.oldRegime.totalTax));
});

test('exclusive GST splits into equal CGST and SGST for intra-state', () => {
  const res = calculateGst({
    amount: 1000,
    ratePercent: 18,
    mode: 'exclusive',
    interState: false,
  });
  assert.equal(res.baseAmount, 1000);
  assert.equal(res.gstAmount, 180);
  assert.equal(res.totalAmount, 1180);
  assert.equal(res.cgst, 90);
  assert.equal(res.sgst, 90);
  assert.equal(res.igst, 0);
});

test('inclusive GST back-calculates base and IGST for inter-state', () => {
  const res = calculateGst({
    amount: 1180,
    ratePercent: 18,
    mode: 'inclusive',
    interState: true,
  });
  assert.equal(res.baseAmount, 1000);
  assert.equal(res.gstAmount, 180);
  assert.equal(res.cgst, 0);
  assert.equal(res.sgst, 0);
  assert.equal(res.igst, 180);
});
