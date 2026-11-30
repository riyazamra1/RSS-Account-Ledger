import React from 'react';
import { Wallet, Building2, Scale, Receipt, Calendar, X } from 'lucide-react';
import { SheetTab } from '../types';
import { formatCurrency } from '../utils/formatters';
import { GlobalDateRange, formatDateRangeLabel, isDateRangeActive } from '../utils/dateRangeUtils';

interface SheetTopSummaryBarProps {
  cashBalance: number;
  bankBalance: number;
  totalExpenses: number;
  expenseCount: number;
  currency: string;
  dateRange: GlobalDateRange;
  onClearDateRange: () => void;
  onNavigateTab: (tab: SheetTab) => void;
}

export const SheetTopSummaryBar: React.FC<SheetTopSummaryBarProps> = ({
  cashBalance,
  bankBalance,
  totalExpenses,
  expenseCount,
  currency,
  dateRange,
  onClearDateRange,
  onNavigateTab,
}) => {
  const totalBalance = cashBalance + bankBalance;
  const hasDateRange = isDateRangeActive(dateRange);

  return (
    <div className="mb-4 space-y-2 no-print">
      {hasDateRange && (
        <div className="bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 rounded-lg px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 min-w-0">
            <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-semibold whitespace-nowrap">Date Range Filter:</span>
            <span className="font-mono tabular-nums truncate">
              {formatDateRangeLabel(dateRange)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClearDateRange}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-emerald-100 whitespace-nowrap shrink-0 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear filter</span>
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xs overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
          {/* Cash Balance */}
          <button
            type="button"
            onClick={() => onNavigateTab('daybook')}
            className="px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-3 group"
            title="View Cash Balance in Day Book"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate">Cash Balance</span>
              </div>
              <div
                className={`font-mono tabular-nums text-sm sm:text-base font-bold mt-0.5 truncate ${
                  cashBalance < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatCurrency(cashBalance, currency)}
              </div>
            </div>
          </button>

          {/* Bank Balance */}
          <button
            type="button"
            onClick={() => onNavigateTab('daybook')}
            className="px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-3 group"
            title="View Bank Balance in Day Book"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="truncate">Bank Balance</span>
              </div>
              <div
                className={`font-mono tabular-nums text-sm sm:text-base font-bold mt-0.5 truncate ${
                  bankBalance < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatCurrency(bankBalance, currency)}
              </div>
            </div>
          </button>

          {/* Total Balance (Cash + Bank) */}
          <button
            type="button"
            onClick={() => onNavigateTab('daybook')}
            className="px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-3 group"
            title="Combined Cash + Bank Balance"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="truncate">Total Balance</span>
              </div>
              <div
                className={`font-mono tabular-nums text-sm sm:text-base font-bold mt-0.5 truncate ${
                  totalBalance < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatCurrency(totalBalance, currency)}
              </div>
            </div>
          </button>

          {/* Total Expenses */}
          <button
            type="button"
            onClick={() => onNavigateTab('expenses')}
            className="px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-3 group"
            title="View Recorded Daily Expenses"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                <span className="truncate">
                  Total Expenses ({expenseCount})
                </span>
              </div>
              <div className="font-mono tabular-nums text-sm sm:text-base font-bold text-rose-600 dark:text-rose-400 mt-0.5 truncate">
                {formatCurrency(totalExpenses, currency)}
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
