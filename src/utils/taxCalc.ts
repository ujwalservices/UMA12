export interface IncomeTaxInput {
  annualIncome: number;
  deductions80C: number;
  deductions80D: number;
  hraExemption: number;
  otherDeductions: number;
}

export interface SlabBreakdownItem {
  label: string;
  taxableAmount: number;
  ratePercent: number;
  tax: number;
}

export interface RegimeResult {
  regime: 'new' | 'old';
  grossIncome: number;
  standardDeduction: number;
  chapterVIA: number;
  taxableIncome: number;
  slabTax: number;
  rebate87A: number;
  marginalRelief: number;
  taxBeforeCess: number;
  cess: number;
  totalTax: number;
  effectiveRatePercent: number;
  monthlyTakeHome: number;
  slabs: SlabBreakdownItem[];
}

export interface IncomeTaxComparison {
  newRegime: RegimeResult;
  oldRegime: RegimeResult;
  recommended: 'new' | 'old';
  annualSavings: number;
}

const NEW_REGIME_STD_DEDUCTION = 75_000;
const OLD_REGIME_STD_DEDUCTION = 50_000;

function computeSlabs(
  taxableIncome: number,
  brackets: Array<{ upTo: number; rate: number; label: string }>
): { total: number; slabs: SlabBreakdownItem[] } {
  let prev = 0;
  let total = 0;
  const slabs: SlabBreakdownItem[] = [];

  for (const b of brackets) {
    if (taxableIncome <= prev) break;
    const band = Math.min(taxableIncome, b.upTo) - prev;
    const tax = Math.round(band * b.rate);
    slabs.push({
      label: b.label,
      taxableAmount: Math.round(band),
      ratePercent: Math.round(b.rate * 100),
      tax,
    });
    total += tax;
    prev = b.upTo;
  }

  return { total, slabs };
}

/**
 * Indian Income Tax calculator (FY 2025-26 / 2026-27 reference slabs).
 * New Regime reflects updated slabs with ₹75,000 standard deduction
 * and Section 87A rebate up to ₹12,00,000 taxable income (with marginal relief).
 * Old Regime uses standard ₹50,000 deduction + 80C/80D/HRA/other deductions.
 */
export function calculateIndianIncomeTax(input: IncomeTaxInput): IncomeTaxComparison {
  const gross = Math.max(0, Math.round(input.annualIncome || 0));
  const c80C = Math.min(150_000, Math.max(0, Math.round(input.deductions80C || 0)));
  const c80D = Math.min(100_000, Math.max(0, Math.round(input.deductions80D || 0)));
  const hra = Math.max(0, Math.round(input.hraExemption || 0));
  const other = Math.max(0, Math.round(input.otherDeductions || 0));

  // New Regime
  const newTaxable = Math.max(0, gross - NEW_REGIME_STD_DEDUCTION);
  const newBrackets = [
    { upTo: 400_000, rate: 0, label: 'Up to ₹4,00,000' },
    { upTo: 800_000, rate: 0.05, label: '₹4L – ₹8L' },
    { upTo: 1_200_000, rate: 0.1, label: '₹8L – ₹12L' },
    { upTo: 1_600_000, rate: 0.15, label: '₹12L – ₹16L' },
    { upTo: 2_000_000, rate: 0.2, label: '₹16L – ₹20L' },
    { upTo: 2_400_000, rate: 0.25, label: '₹20L – ₹24L' },
    { upTo: Infinity, rate: 0.3, label: 'Above ₹24,00,000' },
  ];
  const newComputed = computeSlabs(newTaxable, newBrackets);
  const newRebate = newTaxable <= 1_200_000 ? Math.min(newComputed.total, 60_000) : 0;
  let newMarginalRelief = 0;
  if (newTaxable > 1_200_000) {
    const excessOver12L = newTaxable - 1_200_000;
    if (newComputed.total > excessOver12L) {
      newMarginalRelief = newComputed.total - excessOver12L;
    }
  }
  const newBeforeCess = Math.max(0, newComputed.total - newRebate - newMarginalRelief);
  const newCess = Math.round(newBeforeCess * 0.04);
  const newTotal = newBeforeCess + newCess;

  const newRegime: RegimeResult = {
    regime: 'new',
    grossIncome: gross,
    standardDeduction: Math.min(gross, NEW_REGIME_STD_DEDUCTION),
    chapterVIA: 0,
    taxableIncome: newTaxable,
    slabTax: newComputed.total,
    rebate87A: newRebate,
    marginalRelief: newMarginalRelief,
    taxBeforeCess: newBeforeCess,
    cess: newCess,
    totalTax: newTotal,
    effectiveRatePercent: gross > 0 ? Number(((newTotal / gross) * 100).toFixed(2)) : 0,
    monthlyTakeHome: Math.round((gross - newTotal) / 12),
    slabs: newComputed.slabs,
  };

  // Old Regime
  const chapterVIA = c80C + c80D + hra + other;
  const oldTaxable = Math.max(0, gross - OLD_REGIME_STD_DEDUCTION - chapterVIA);
  const oldBrackets = [
    { upTo: 250_000, rate: 0, label: 'Up to ₹2,50,000' },
    { upTo: 500_000, rate: 0.05, label: '₹2.5L – ₹5L' },
    { upTo: 1_000_000, rate: 0.2, label: '₹5L – ₹10L' },
    { upTo: Infinity, rate: 0.3, label: 'Above ₹10,00,000' },
  ];
  const oldComputed = computeSlabs(oldTaxable, oldBrackets);
  const oldRebate = oldTaxable <= 500_000 ? Math.min(oldComputed.total, 12_500) : 0;
  const oldBeforeCess = Math.max(0, oldComputed.total - oldRebate);
  const oldCess = Math.round(oldBeforeCess * 0.04);
  const oldTotal = oldBeforeCess + oldCess;

  const oldRegime: RegimeResult = {
    regime: 'old',
    grossIncome: gross,
    standardDeduction: Math.min(gross, OLD_REGIME_STD_DEDUCTION),
    chapterVIA,
    taxableIncome: oldTaxable,
    slabTax: oldComputed.total,
    rebate87A: oldRebate,
    marginalRelief: 0,
    taxBeforeCess: oldBeforeCess,
    cess: oldCess,
    totalTax: oldTotal,
    effectiveRatePercent: gross > 0 ? Number(((oldTotal / gross) * 100).toFixed(2)) : 0,
    monthlyTakeHome: Math.round((gross - oldTotal) / 12),
    slabs: oldComputed.slabs,
  };

  const recommended: 'new' | 'old' = oldTotal < newTotal ? 'old' : 'new';
  const annualSavings = Math.abs(newTotal - oldTotal);

  return { newRegime, oldRegime, recommended, annualSavings };
}

export interface GstInput {
  amount: number;
  ratePercent: 0 | 5 | 12 | 18 | 28;
  mode: 'exclusive' | 'inclusive';
  interState: boolean;
}

export interface GstResult {
  baseAmount: number;
  gstAmount: number;
  totalAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  ratePercent: number;
  mode: 'exclusive' | 'inclusive';
  interState: boolean;
}

export function calculateGst(input: GstInput): GstResult {
  const amt = Math.max(0, Number(input.amount) || 0);
  const rate = input.ratePercent;

  let baseAmount: number;
  let gstAmount: number;
  let totalAmount: number;

  if (input.mode === 'exclusive') {
    baseAmount = amt;
    gstAmount = (amt * rate) / 100;
    totalAmount = baseAmount + gstAmount;
  } else {
    totalAmount = amt;
    baseAmount = amt / (1 + rate / 100);
    gstAmount = totalAmount - baseAmount;
  }

  const round2 = (v: number) => Math.round(v * 100) / 100;
  const rBase = round2(baseAmount);
  const rGst = round2(gstAmount);
  const rTotal = round2(totalAmount);

  return {
    baseAmount: rBase,
    gstAmount: rGst,
    totalAmount: rTotal,
    cgst: input.interState ? 0 : round2(rGst / 2),
    sgst: input.interState ? 0 : round2(rGst - round2(rGst / 2)),
    igst: input.interState ? rGst : 0,
    ratePercent: rate,
    mode: input.mode,
    interState: input.interState,
  };
}

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: Math.round(value) === value ? 0 : 2,
  }).format(value);
}
