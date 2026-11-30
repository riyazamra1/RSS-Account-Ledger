import React from 'react';
import { X, Calculator, CheckCircle2, FileSpreadsheet, ArrowRight } from 'lucide-react';

interface FormulaAuditorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FormulaAuditorModal: React.FC<FormulaAuditorModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  const formulas = [
    {
      sheet: 'Day Book (Cash & Bank Ledger)',
      title: 'Running Cash & Bank Balance Formulas',
      excelSyntax: '=H2+F3-G3 (for Cash) and =K2+I3-J3 (for Bank)',
      logic: 'Takes the preceding row balance and adds new incoming credits (Cash/Bank In) while subtracting debits (Cash/Bank Out).',
      accuracyGuarantee: 'Ensures zero ledger drift. Contra transactions (cash deposit to bank or withdrawal) auto-offset perfectly.',
    },
    {
      sheet: 'Sales & Invoicing',
      title: 'Invoice Line Item Math & Customer Receivables',
      excelSyntax: 'Subtotal: =E3*F3 | Tax: =G3*(H3/100) | Total: =G3+I3 | Balance Due: =J3-K3',
      logic: 'Computes total sales value and customer balance outstanding due at row level; status is evaluated dynamically: IF(Due=0,"Paid",IF(Paid>0,"Partial","Unpaid")).',
      accuracyGuarantee: 'Eliminates manual arithmetic errors. Balances update in real time when collections or partial payments are recorded.',
    },
    {
      sheet: 'Purchases & Stock In',
      title: 'Supplier Payables & Accounts Payable Due',
      excelSyntax: 'Balance Due: =F3-G3 | Total Payables: =SUM(H3:H50)',
      logic: 'Subtracts disbursed vendor payments from total purchase bill values to yield active supplier liabilities.',
      accuracyGuarantee: 'Cross-verified against bank transfer references and issued cheques.',
    },
    {
      sheet: 'Staff Salary & Payroll',
      title: 'Net Salary Payout Calculation',
      excelSyntax: 'Net Payable: =E3+G3-H3 (Base + Overtime/Bonus - Advance Deductions)',
      logic: 'Factors in daily attendance, route sales commissions/bonuses, and recovers prior salary advances.',
      accuracyGuarantee: 'Prevents advance leakage. Employee pay slips reflect exact breakdown for authorized transparency.',
    },
    {
      sheet: 'Loans & EMI Tracker',
      title: 'Loan Amortization & Outstanding Principal',
      excelSyntax: 'Remaining Principal: =D3-H3 | Monthly EMI: =PMT(AnnualRate/12, TenureMonths, -Principal)',
      logic: 'Tracks monthly debt service obligations and computes remaining balance on term facilities and vehicle loans.',
      accuracyGuarantee: 'Syncs with monthly auto-debits recorded in the Day Book ledger.',
    },
    {
      sheet: 'Cheques Register',
      title: 'Float & Pending Bank Clearance Pipeline',
      excelSyntax: 'Pending Inflows: =SUMIFS(G3:G50, D3:D50, "Received", H3:H50, "Pending")',
      logic: 'Isolates uncleared customer cheques and pending supplier debits before they hit the bank statement.',
      accuracyGuarantee: 'Prevents cheque bounce penalties and protects operating cash flow.',
    },
    {
      sheet: 'Executive Dashboard',
      title: 'Net Operating Profit & Loss',
      excelSyntax: '=TotalSales - TotalPurchases - TotalExpenses - TotalSalaries',
      logic: 'Rolls up total turnover, subtracts inventory acquisition costs (COGS), operational overheads, and staff payroll.',
      accuracyGuarantee: 'Provides instant real-time profit visibility for RSS Account Ledger management.',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-3xl w-full p-6 shadow-xl relative max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <Calculator className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Automated Excel Formula Engine & Audit Inspector
              </h2>
              <p className="text-xs text-slate-500">
                All calculations embedded in the RSS Account Ledger workbook maintain 100% mathematical parity with Microsoft Excel & Google Sheets.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content list */}
        <div className="py-4 overflow-y-auto space-y-4 flex-1">
          {formulas.map((f, i) => (
            <div
              key={i}
              className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700/60"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {f.title}
                </span>
                <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200/50 dark:border-emerald-800/50">
                  {f.sheet}
                </span>
              </div>

              <div className="font-mono text-xs text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 p-2 rounded border border-slate-200 dark:border-slate-800 mb-2 select-all font-semibold">
                {f.excelSyntax}
              </div>

              <div className="space-y-1 text-xs">
                <p className="text-slate-600 dark:text-slate-300">
                  <strong className="text-slate-700 dark:text-slate-200">Logic:</strong> {f.logic}
                </p>
                <p className="text-slate-500 text-[11px] flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{f.accuracyGuarantee}</span>
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <span className="text-xs text-slate-500 flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Formulas exported directly to native .xlsx format</span>
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
          >
            Close Auditor
          </button>
        </div>
      </div>
    </div>
  );
};
