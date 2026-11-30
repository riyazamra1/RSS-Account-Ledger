import React from 'react';
import { Calculator, CheckCircle2, Info } from 'lucide-react';
import { SheetTab } from '../types';

interface FormulaBarProps {
  activeTab: SheetTab;
  selectedFormulaDescription?: string;
  selectedExcelFormula?: string;
  activeCellLabel?: string;
  onOpenAudit: () => void;
}

export const FormulaBar: React.FC<FormulaBarProps> = ({
  activeTab,
  selectedFormulaDescription,
  selectedExcelFormula,
  activeCellLabel = 'A1',
  onOpenAudit,
}) => {
  const getDefaultFormulaForTab = (tab: SheetTab) => {
    switch (tab) {
      case 'dashboard':
        return {
          cell: 'B12',
          formula: '=B8-B9-B10-B11',
          desc: 'Net Operating Profit = Total Revenue (Sales) - COGS (Purchases) - Daily Expenses - Staff Payroll',
        };
      case 'reports':
        return {
          cell: 'C6',
          formula: '=(B6-B5)/B5',
          desc: 'Month-over-Month Trend = (Current Month Metric - Previous Month Metric) / Previous Month Metric',
        };
      case 'daybook':
        return {
          cell: 'H4',
          formula: '=H3+F4-G4',
          desc: 'Running Cash Balance = Previous Cash Balance + Cash Inflows - Cash Outflows',
        };
      case 'sales':
        return {
          cell: 'M3',
          formula: '=K3-L3',
          desc: 'Balance Due = Total Invoice Amount (Subtotal + Tax) - Amount Paid',
        };
      case 'purchases':
        return {
          cell: 'H3',
          formula: '=F3-G3',
          desc: 'Supplier Balance Due = Total Purchase Bill - Amount Paid',
        };
      case 'salary':
        return {
          cell: 'J3',
          formula: '=(E3*F3)+H3-I3',
          desc: 'Net Daily Salary Payable = (Daily Rate × Days Worked) + Overtime/Bonus - Advance Deductions',
        };
      case 'loans':
        return {
          cell: 'I3',
          formula: '=D3-H3',
          desc: 'Remaining Outstanding Loan Principal = Sanctioned Principal - Total Amount Paid',
        };
      case 'cheques':
        return {
          cell: 'G12',
          formula: '=SUMIFS(G3:G11, H3:H11, "Pending")',
          desc: 'Pending Cheques Total = Sum of all un-cleared cheques requiring bank presentation',
        };
      case 'expenses':
        return {
          cell: 'F10',
          formula: '=SUM(F3:F9)',
          desc: 'Total Operational Overhead = Sum of Fuel, Rent, Utilities, Packaging and Refreshments',
        };
      case 'budgeting':
        return {
          cell: 'E3',
          formula: '=IF(B3>0, C3/B3, 0)',
          desc: 'Monthly Budget Utilization % = Actual Recorded Category Spend / Monthly Spending Limit',
        };
      default:
        return {
          cell: 'A1',
          formula: '=SUM(ALL)',
          desc: 'Automated Real-Time Formula Engine for RSS Account Ledger',
        };
    }
  };

  const defaultFormula = getDefaultFormulaForTab(activeTab);
  const cell = activeCellLabel || defaultFormula.cell;
  const formula = selectedExcelFormula || defaultFormula.formula;
  const desc = selectedFormulaDescription || defaultFormula.desc;

  return (
    <div className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex flex-col md:flex-row items-stretch md:items-center gap-2 text-xs">
      <div className="flex items-center gap-2 shrink-0">
        <span className="font-mono font-semibold px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 min-w-[56px] text-center shadow-2xs">
          {cell}
        </span>
        <div className="flex items-center gap-1 text-slate-500 font-serif italic font-bold px-2 py-0.5 text-sm select-none">
          <span>ƒx</span>
        </div>
      </div>

      <div className="flex-1 flex items-center gap-2 overflow-hidden bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded px-3 py-1 shadow-2xs">
        <span className="font-mono text-emerald-700 dark:text-emerald-400 font-semibold shrink-0 select-all">
          {formula}
        </span>
        <span className="text-slate-400">|</span>
        <span className="text-slate-600 dark:text-slate-300 truncate" title={desc}>
          {desc}
        </span>
      </div>

      <button
        onClick={onOpenAudit}
        className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-200/50 dark:hover:bg-slate-800 rounded transition-colors text-[11px] font-medium"
        title="View All Automated Formulas in this Workbook"
      >
        <Calculator className="w-3.5 h-3.5 text-emerald-600" />
        <span>Formula Audit</span>
      </button>
    </div>
  );
};
