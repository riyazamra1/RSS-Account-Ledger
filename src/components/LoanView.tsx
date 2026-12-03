import React, { useState, useMemo } from 'react';
import { LoanEntry } from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';
import { matchesLoan } from '../utils/searchUtils';
import {
  Plus,
  Landmark,
  Trash2,
  CheckCircle,
  Clock,
  Calculator,
  ArrowRight,
  Edit2,
} from 'lucide-react';

interface LoanViewProps {
  loans: LoanEntry[];
  onAddLoan: () => void;
  onEditLoan?: (entry: LoanEntry) => void;
  onDeleteLoan: (id: string) => void;
  onRecordEMIPayment: (loanId: string, emiAmount: number) => void;
  currency: string;
  globalSearch?: string;
}

export const LoanView: React.FC<LoanViewProps> = ({
  loans,
  onAddLoan,
  onEditLoan,
  onDeleteLoan,
  onRecordEMIPayment,
  currency,
  globalSearch = '',
}) => {
  // Built-in Loan / EMI calculator tool state
  const [calcPrincipal, setCalcPrincipal] = useState(250000);
  const [calcRate, setCalcRate] = useState(9.5);
  const [calcTenure, setCalcTenure] = useState(36);

  // EMI Formula: E = P * r * (1 + r)^n / ((1 + r)^n - 1)
  const monthlyRate = calcRate / (12 * 100);
  const calculatedEMI =
    monthlyRate > 0
      ? (calcPrincipal * monthlyRate * Math.pow(1 + monthlyRate, calcTenure)) /
        (Math.pow(1 + monthlyRate, calcTenure) - 1)
      : calcPrincipal / calcTenure;

  const totalRepayment = calculatedEMI * calcTenure;
  const totalInterest = totalRepayment - calcPrincipal;

  const filteredLoans = useMemo(
    () => loans.filter((l) => matchesLoan(l, globalSearch)),
    [loans, globalSearch]
  );

  const totalSanctioned = filteredLoans.reduce((acc, l) => acc + l.principalAmount, 0);
  const totalPaid = filteredLoans.reduce((acc, l) => acc + l.totalPaid, 0);
  const totalOutstanding = filteredLoans.reduce((acc, l) => acc + l.remainingPrincipal, 0);
  const totalMonthlyEMI = filteredLoans.reduce((acc, l) => acc + l.monthlyEMI, 0);

  return (
    <div className="space-y-6">
      {/* Top Action & Stat Cards */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Loans, Bank Facilities & EMI Liability Register
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track business term loans, delivery vehicle finance, and working capital credit lines with automated amortization tracking.
          </p>
        </div>

        <button
          onClick={onAddLoan}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors shadow-2xs whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add New Loan Facility</span>
        </button>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-xs">
        <div>
          <span className="text-slate-400 block text-[11px]">Total Principal Borrowed</span>
          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 text-sm">
            {formatCurrency(totalSanctioned, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Total Principal & Interest Repaid</span>
          <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 text-sm">
            {formatCurrency(totalPaid, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Current Outstanding Liabilities</span>
          <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400 text-sm">
            {formatCurrency(totalOutstanding, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Total Monthly EMI Outflow</span>
          <span className="font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400 text-sm">
            {formatCurrency(totalMonthlyEMI, currency)}/mo
          </span>
        </div>
      </div>

      {/* Excel Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-400 font-mono text-[10px] border-b border-slate-200 dark:border-slate-700 text-center select-none">
                <th className="w-10 py-1 border-r border-slate-200 dark:border-slate-700">#</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">A: Loan #</th>
                <th className="py-1 px-4 border-r border-slate-200 dark:border-slate-700 text-left">B: Lender / Bank</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">C: Facility Type</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">D: Principal Sanctioned</th>
                <th className="py-1 px-2 border-r border-slate-200 dark:border-slate-700 text-right">E: Rate %</th>
                <th className="py-1 px-2 border-r border-slate-200 dark:border-slate-700 text-right">F: Tenure (Mo)</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-blue-50/40 dark:bg-blue-950/20 font-bold">G: Monthly EMI</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">H: Total Paid</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-rose-50/40 dark:bg-rose-950/20 font-bold">I: Remaining Balance (=D-H)</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Next Due</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-center">Status</th>
                <th className="py-1 px-2 text-center no-print">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLoans.map((l, idx) => (
                <tr
                  key={l.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                >
                  <td className="py-2.5 text-center font-mono text-[11px] text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 border-r border-slate-200 dark:border-slate-700">
                    {idx + 3}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {l.loanNo}
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {l.lenderName}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {l.loanType}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {formatCurrency(l.principalAmount, currency)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600">
                    {l.interestRateAnnual}%
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600">
                    {l.tenureMonths}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400">
                    {formatCurrency(l.monthlyEMI, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(l.totalPaid, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400" title={`=D${idx+3}-H${idx+3}`}>
                    {formatCurrency(l.remainingPrincipal, currency)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatDate(l.nextDueDate)}
                  </td>
                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {l.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-center whitespace-nowrap no-print">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        onClick={() => onRecordEMIPayment(l.id, l.monthlyEMI)}
                        className="px-1.5 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 rounded hover:bg-emerald-100"
                        title="Record 1 Monthly EMI payment"
                      >
                        Pay EMI
                      </button>
                      {onEditLoan && (
                        <button
                          onClick={() => onEditLoan(l)}
                          className="p-1 text-slate-400 hover:text-blue-600 rounded transition-colors"
                          title="Edit loan record"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => onDeleteLoan(l.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                        title="Delete loan record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredLoans.length === 0 && (
                <tr>
                  <td colSpan={13} className="py-8 text-center text-slate-400">
                    No loan facilities match your search criteria.
                  </td>
                </tr>
              )}
            </tbody>

            <tfoot>
              <tr className="bg-slate-100 dark:bg-slate-800 font-bold border-t-2 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100">
                <td className="py-2.5 text-center font-mono text-[11px] text-slate-400">∑</td>
                <td colSpan={3} className="py-2.5 px-3">
                  TOTALS (=SUM FORMULAS)
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                  {formatCurrency(totalSanctioned, currency)}
                </td>
                <td colSpan={2}>-</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-blue-600">
                  {formatCurrency(totalMonthlyEMI, currency)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600">
                  {formatCurrency(totalPaid, currency)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600 bg-rose-50/50 dark:bg-rose-950/30">
                  {formatCurrency(totalOutstanding, currency)}
                </td>
                <td colSpan={3} className="py-2.5 px-3 text-slate-400 font-normal italic">
                  Formula Audited
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Built-in Interactive Excel Loan & EMI Simulator */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex items-center gap-2 mb-3">
          <Calculator className="w-4 h-4 text-emerald-600" />
          <h3 className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
            Live Excel EMI Formula Calculator (=PMT Simulation)
          </h3>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          Estimate monthly installments, total interest cost, and repayment schedule for new vehicle purchases or working capital credit lines.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Loan Amount (Principal)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-xs">
                {currency}
              </span>
              <input
                type="number"
                value={calcPrincipal === 0 ? '' : calcPrincipal}
                onChange={(e) => setCalcPrincipal(e.target.value === '' ? 0 : Number(e.target.value))}
                onFocus={(e) => e.target.select()}
                className="w-full pl-8 pr-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Annual Interest Rate (% p.a.)
            </label>
            <input
              type="number"
              step="0.1"
              value={calcRate === 0 ? '' : calcRate}
              onChange={(e) => setCalcRate(e.target.value === '' ? 0 : Number(e.target.value))}
              onFocus={(e) => e.target.select()}
              className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tenure (Months)
            </label>
            <input
              type="number"
              value={calcTenure === 0 ? '' : calcTenure}
              onChange={(e) => setCalcTenure(e.target.value === '' ? 0 : Number(e.target.value))}
              onFocus={(e) => e.target.select()}
              className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-md border border-slate-200 dark:border-slate-700/60 text-xs">
          <div>
            <span className="text-slate-400 block text-[11px]">Calculated Monthly EMI</span>
            <span className="font-mono tabular-nums font-bold text-base text-emerald-600 dark:text-emerald-400">
              {formatCurrency(calculatedEMI, currency)}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Total Interest Over Tenure</span>
            <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
              {formatCurrency(totalInterest, currency)}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Total Repayment (Principal + Interest)</span>
            <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
              {formatCurrency(totalRepayment, currency)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
