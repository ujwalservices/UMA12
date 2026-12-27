import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  FileText,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import type { WorkTask } from '../types';
import { calculateGst, calculateIndianIncomeTax, formatINR } from '../utils/taxCalc';

interface TaxReportsViewProps {
  incomeOverride?: number | null;
  onClearIncomeOverride?: () => void;
  tasks: WorkTask[];
  onAddTask: (title: string, category: WorkTask['category']) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAskUmaReport: (prompt: string) => void;
}

export const TaxReportsView: React.FC<TaxReportsViewProps> = ({
  incomeOverride,
  onClearIncomeOverride,
  tasks,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAskUmaReport,
}) => {
  // Income tax state
  const [annualIncome, setAnnualIncome] = useState(1_500_000);
  const [deductions80C, setDeductions80C] = useState(150_000);
  const [deductions80D, setDeductions80D] = useState(25_000);
  const [hraExemption, setHraExemption] = useState(120_000);
  const [otherDeductions, setOtherDeductions] = useState(0);

  // GST state
  const [gstAmount, setGstAmount] = useState(50_000);
  const [gstRate, setGstRate] = useState<0 | 5 | 12 | 18 | 28>(18);
  const [gstMode, setGstMode] = useState<'exclusive' | 'inclusive'>('exclusive');
  const [interState, setInterState] = useState(false);

  // Task CRUD state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskCategory, setNewTaskCategory] = useState<WorkTask['category']>('Work');

  React.useEffect(() => {
    if (typeof incomeOverride === 'number' && incomeOverride > 0) {
      setAnnualIncome(incomeOverride);
      onClearIncomeOverride?.();
    }
  }, [incomeOverride, onClearIncomeOverride]);

  const taxComparison = useMemo(
    () =>
      calculateIndianIncomeTax({
        annualIncome,
        deductions80C,
        deductions80D,
        hraExemption,
        otherDeductions,
      }),
    [annualIncome, deductions80C, deductions80D, hraExemption, otherDeductions]
  );

  const gstResult = useMemo(
    () =>
      calculateGst({
        amount: gstAmount,
        ratePercent: gstRate,
        mode: gstMode,
        interState,
      }),
    [gstAmount, gstRate, gstMode, interState]
  );

  const handleExportTaxSummary = () => {
    const md = `# Uma Tax & GST Summary Report

Generated: ${new Date().toLocaleString('en-IN')}

## Indian Income Tax Comparison (FY 2025-26 / 2026-27 Reference)
- Annual Gross Income: ${formatINR(annualIncome)}
- Recommended Regime: **${taxComparison.recommended === 'new' ? 'New Regime' : 'Old Regime'}**
- Estimated Annual Savings: **${formatINR(taxComparison.annualSavings)}**

| Metric | New Regime | Old Regime |
| :--- | ---: | ---: |
| Standard Deduction | ${formatINR(taxComparison.newRegime.standardDeduction)} | ${formatINR(taxComparison.oldRegime.standardDeduction)} |
| Chapter VI-A / HRA | ${formatINR(taxComparison.newRegime.chapterVIA)} | ${formatINR(taxComparison.oldRegime.chapterVIA)} |
| Taxable Income | ${formatINR(taxComparison.newRegime.taxableIncome)} | ${formatINR(taxComparison.oldRegime.taxableIncome)} |
| Rebate u/s 87A | ${formatINR(taxComparison.newRegime.rebate87A)} | ${formatINR(taxComparison.oldRegime.rebate87A)} |
| Cess (4%) | ${formatINR(taxComparison.newRegime.cess)} | ${formatINR(taxComparison.oldRegime.cess)} |
| Total Tax | **${formatINR(taxComparison.newRegime.totalTax)}** | **${formatINR(taxComparison.oldRegime.totalTax)}** |
| Est. Monthly Take-Home | ${formatINR(taxComparison.newRegime.monthlyTakeHome)} | ${formatINR(taxComparison.oldRegime.monthlyTakeHome)} |

## GST Calculation
- Input Amount (${gstMode}): ${formatINR(gstAmount)}
- GST Rate: ${gstRate}%
- Base Amount: ${formatINR(gstResult.baseAmount)}
- GST Amount: ${formatINR(gstResult.gstAmount)} (${interState ? `IGST: ${formatINR(gstResult.igst)}` : `CGST: ${formatINR(gstResult.cgst)} + SGST: ${formatINR(gstResult.sgst)}`})
- Total Invoice Value: **${formatINR(gstResult.totalAmount)}**

*Note: Reference estimator only. Verify final ITR and GST returns with a Chartered Accountant.*
`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'uma-tax-gst-report.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    onAddTask(newTaskTitle.trim(), newTaskCategory);
    setNewTaskTitle('');
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white font-display tracking-tight">
            Tax, GST &amp; Reports Workspace
          </h1>
          <p className="mt-1 text-sm text-slate-400 max-w-2xl">
            Instant offline-capable Indian Income Tax comparison, GST invoice breakdown, and task/report execution.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportTaxSummary}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-white/10 text-sm font-medium text-slate-200 hover:text-white hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export Report
          </button>
          <button
            type="button"
            onClick={() =>
              onAskUmaReport(
                `Meri annual income ${formatINR(annualIncome)} hai, 80C ${formatINR(deductions80C)}, 80D ${formatINR(deductions80D)}, HRA ${formatINR(hraExemption)}. New vs Old regime me tax bachane ke practical aur legal tips ek structured report table me do.`
              )
            }
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl uma-accent-btn text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            Draft Tax Strategy
          </button>
        </div>
      </div>

      {/* Income Tax Estimator */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 rounded-2xl uma-glass p-5 flex flex-col justify-between space-y-4">
          <h2 className="text-base font-semibold text-white font-display">
            Income Tax Inputs (Annual INR)
          </h2>

          <div className="space-y-3">
            <div>
              <label htmlFor="tax-income" className="block text-xs text-slate-400 mb-1">
                Annual Gross Income (₹)
              </label>
              <input
                id="tax-income"
                type="number"
                min={0}
                step={25000}
                value={annualIncome}
                onChange={(e) => setAnnualIncome(Number(e.target.value) || 0)}
                className="w-full rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tax-80c" className="block text-xs text-slate-400 mb-1">
                  80C (max ₹1.5L)
                </label>
                <input
                  id="tax-80c"
                  type="number"
                  min={0}
                  max={150000}
                  step={5000}
                  value={deductions80C}
                  onChange={(e) => setDeductions80C(Number(e.target.value) || 0)}
                  className="w-full rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label htmlFor="tax-80d" className="block text-xs text-slate-400 mb-1">
                  80D Health (max ₹1L)
                </label>
                <input
                  id="tax-80d"
                  type="number"
                  min={0}
                  max={100000}
                  step={5000}
                  value={deductions80D}
                  onChange={(e) => setDeductions80D(Number(e.target.value) || 0)}
                  className="w-full rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tax-hra" className="block text-xs text-slate-400 mb-1">
                  HRA Exemption (₹)
                </label>
                <input
                  id="tax-hra"
                  type="number"
                  min={0}
                  step={10000}
                  value={hraExemption}
                  onChange={(e) => setHraExemption(Number(e.target.value) || 0)}
                  className="w-full rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label htmlFor="tax-other" className="block text-xs text-slate-400 mb-1">
                  Other (NPS / 24b)
                </label>
                <input
                  id="tax-other"
                  type="number"
                  min={0}
                  step={10000}
                  value={otherDeductions}
                  onChange={(e) => setOtherDeductions(Number(e.target.value) || 0)}
                  className="w-full rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-500 pt-2 border-t border-white/8">
            FY 2025-26 / 2026-27 reference slabs (₹75,000 standard deduction &amp; Section 87A rebate up to ₹12L taxable income in New Regime). Confirm filings with a CA.
          </p>
        </div>

        {/* Comparison Table */}
        <div className="lg:col-span-7 rounded-2xl uma-glass p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/8">
            <div>
              <h2 className="text-base font-semibold text-white font-display">
                New Regime vs Old Regime
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Better option:{' '}
                <span className="text-emerald-400 font-medium">
                  {taxComparison.recommended === 'new' ? 'New Regime' : 'Old Regime'}
                </span>
                {' '}· Saves{' '}
                <span className="font-mono text-white tabular-nums">
                  {formatINR(taxComparison.annualSavings)}
                </span>
                /year
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="text-left text-xs text-slate-400 border-b border-white/8">
                  <th className="py-2 pr-3 font-medium">Component</th>
                  <th className="py-2 px-3 text-right font-medium">New Regime</th>
                  <th className="py-2 pl-3 text-right font-medium">Old Regime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-slate-300 tabular-nums font-mono text-[13px]">
                <tr>
                  <td className="py-2.5 pr-3 font-sans text-slate-300">Standard Deduction</td>
                  <td className="py-2.5 px-3 text-right">{formatINR(taxComparison.newRegime.standardDeduction)}</td>
                  <td className="py-2.5 pl-3 text-right">{formatINR(taxComparison.oldRegime.standardDeduction)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 font-sans text-slate-300">80C / 80D / HRA / Other</td>
                  <td className="py-2.5 px-3 text-right text-slate-500">₹0</td>
                  <td className="py-2.5 pl-3 text-right">{formatINR(taxComparison.oldRegime.chapterVIA)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 font-sans text-slate-300">Taxable Income</td>
                  <td className="py-2.5 px-3 text-right text-white">{formatINR(taxComparison.newRegime.taxableIncome)}</td>
                  <td className="py-2.5 pl-3 text-right text-white">{formatINR(taxComparison.oldRegime.taxableIncome)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 font-sans text-slate-300">Rebate u/s 87A &amp; Relief</td>
                  <td
                    className={`py-2.5 px-3 text-right ${
                      taxComparison.newRegime.rebate87A + taxComparison.newRegime.marginalRelief > 0
                        ? 'text-emerald-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {taxComparison.newRegime.rebate87A + taxComparison.newRegime.marginalRelief > 0
                      ? `-${formatINR(taxComparison.newRegime.rebate87A + taxComparison.newRegime.marginalRelief)}`
                      : '₹0'}
                  </td>
                  <td
                    className={`py-2.5 pl-3 text-right ${
                      taxComparison.oldRegime.rebate87A > 0 ? 'text-emerald-400' : 'text-slate-500'
                    }`}
                  >
                    {taxComparison.oldRegime.rebate87A > 0
                      ? `-${formatINR(taxComparison.oldRegime.rebate87A)}`
                      : '₹0'}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 font-sans text-slate-300">Health &amp; Edu Cess (4%)</td>
                  <td className="py-2.5 px-3 text-right">{formatINR(taxComparison.newRegime.cess)}</td>
                  <td className="py-2.5 pl-3 text-right">{formatINR(taxComparison.oldRegime.cess)}</td>
                </tr>
                <tr className="text-white font-semibold">
                  <td className="py-3 pr-3 font-sans">Total Annual Tax</td>
                  <td
                    data-testid="new-regime-tax"
                    className={`py-3 px-3 text-right ${taxComparison.recommended === 'new' ? 'text-emerald-400' : ''}`}
                  >
                    {formatINR(taxComparison.newRegime.totalTax)}
                  </td>
                  <td
                    data-testid="old-regime-tax"
                    className={`py-3 pl-3 text-right ${taxComparison.recommended === 'old' ? 'text-emerald-400' : ''}`}
                  >
                    {formatINR(taxComparison.oldRegime.totalTax)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 font-sans text-slate-300">Effective Tax Rate</td>
                  <td className="py-2.5 px-3 text-right">{taxComparison.newRegime.effectiveRatePercent}%</td>
                  <td className="py-2.5 pl-3 text-right">{taxComparison.oldRegime.effectiveRatePercent}%</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 font-sans text-slate-300">Est. Monthly Take-Home</td>
                  <td className="py-2.5 px-3 text-right text-white">{formatINR(taxComparison.newRegime.monthlyTakeHome)}</td>
                  <td className="py-2.5 pl-3 text-right text-white">{formatINR(taxComparison.oldRegime.monthlyTakeHome)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Bottom row: GST Calculator + Task Tracker */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* GST */}
        <div className="lg:col-span-5 rounded-2xl uma-glass p-5 space-y-4">
          <h2 className="text-base font-semibold text-white font-display">
            GST Invoice Calculator
          </h2>

          <div className="space-y-3">
            <div>
              <label htmlFor="gst-amount" className="block text-xs text-slate-400 mb-1">
                Invoice Amount (₹)
              </label>
              <input
                id="gst-amount"
                type="number"
                min={0}
                step={500}
                value={gstAmount}
                onChange={(e) => setGstAmount(Number(e.target.value) || 0)}
                className="w-full rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="gst-rate" className="block text-xs text-slate-400 mb-1">
                  GST Rate
                </label>
                <select
                  id="gst-rate"
                  value={gstRate}
                  onChange={(e) => setGstRate(Number(e.target.value) as 0 | 5 | 12 | 18 | 28)}
                  className="w-full rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={0}>0%</option>
                  <option value={5}>5%</option>
                  <option value={12}>12%</option>
                  <option value={18}>18%</option>
                  <option value={28}>28%</option>
                </select>
              </div>
              <div>
                <label htmlFor="gst-mode" className="block text-xs text-slate-400 mb-1">
                  Calculation Mode
                </label>
                <select
                  id="gst-mode"
                  value={gstMode}
                  onChange={(e) => setGstMode(e.target.value as 'exclusive' | 'inclusive')}
                  className="w-full rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="exclusive">Exclusive (Add GST)</option>
                  <option value="inclusive">Inclusive (Remove GST)</option>
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={interState}
                onChange={(e) => setInterState(e.target.checked)}
                className="rounded border-white/20 bg-[#0B0F17] accent-blue-600"
              />
              Inter-state supply (apply IGST instead of CGST + SGST)
            </label>
          </div>

          <div className="pt-4 border-t border-white/8 space-y-2 text-sm tabular-nums font-mono">
            <div className="flex justify-between text-slate-300">
              <span className="font-sans">Base Amount</span>
              <span>{formatINR(gstResult.baseAmount)}</span>
            </div>
            {interState ? (
              <div className="flex justify-between text-slate-300">
                <span className="font-sans">IGST ({gstRate}%)</span>
                <span>{formatINR(gstResult.igst)}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between text-slate-300">
                  <span className="font-sans">CGST ({gstRate / 2}%)</span>
                  <span>{formatINR(gstResult.cgst)}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span className="font-sans">SGST ({gstRate / 2}%)</span>
                  <span>{formatINR(gstResult.sgst)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between text-white font-semibold pt-2 border-t border-white/8">
              <span className="font-sans">Total Invoice Value</span>
              <span data-testid="gst-total">{formatINR(gstResult.totalAmount)}</span>
            </div>
          </div>
        </div>

        {/* Persistent Task Tracker */}
        <div className="lg:col-span-7 rounded-2xl uma-glass p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white font-display">
              Action Tasks &amp; Filing Checklist
            </h2>
            <span className="text-xs text-slate-400 tabular-nums">
              {tasks.filter((t) => t.completed).length} / {tasks.length} done
            </span>
          </div>

          <form onSubmit={handleTaskSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="new-task-input" className="sr-only">
              Add new task
            </label>
            <input
              id="new-task-input"
              type="text"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="e.g., Reconcile Q3 GST invoices..."
              className="flex-1 rounded-lg bg-[#0B0F17] border border-white/10 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[42px]"
            />
            <label htmlFor="new-task-category" className="sr-only">
              Task category
            </label>
            <select
              id="new-task-category"
              value={newTaskCategory}
              onChange={(e) => setNewTaskCategory(e.target.value as WorkTask['category'])}
              className="rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[42px]"
            >
              <option value="Work">Work</option>
              <option value="Tax">Tax</option>
              <option value="Code">Code</option>
              <option value="Report">Report</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl uma-accent-btn text-sm font-semibold whitespace-nowrap shrink-0 min-h-[42px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Task
            </button>
          </form>

          {tasks.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              No tasks yet. Add one above or say “add task: …” using Uma voice commands.
            </p>
          ) : (
            <ul className="divide-y divide-white/8">
              {tasks.map((task) => (
                <li key={task.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      aria-label={`Toggle task ${task.title}`}
                      className="text-slate-400 hover:text-blue-400 shrink-0 cursor-pointer"
                    >
                      {task.completed ? (
                        <CheckSquare className="w-5 h-5 text-emerald-400" />
                      ) : (
                        <Square className="w-5 h-5" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-sm truncate ${
                          task.completed ? 'line-through text-slate-500' : 'text-slate-100'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {task.category} · {task.createdAt}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Delete task ${task.title}`}
                    className="p-1.5 text-slate-500 hover:text-red-400 transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};
