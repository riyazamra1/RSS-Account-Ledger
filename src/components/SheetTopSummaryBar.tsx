import React from 'react';
import { Calendar, X } from 'lucide-react';
import { GlobalDateRange, formatDateRangeLabel, isDateRangeActive } from '../utils/dateRangeUtils';

interface SheetTopSummaryBarProps {
  cashBalance: number;
  bankBalance: number;
  totalExpenses: number;
  expenseCount: number;
  currency: string;
  dateRange: GlobalDateRange;
  onClearDateRange: () => void;
  onNavigateTab: (tab: import('../types').SheetTab) => void;
}

export const SheetTopSummaryBar: React.FC<SheetTopSummaryBarProps> = ({
  dateRange,
  onClearDateRange,
}) => {
  const hasDateRange = isDateRangeActive(dateRange);
  if (!hasDateRange) return null;

  return (
    <div className="mb-4 no-print">
      <div className="bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 rounded-lg px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 min-w-0">
          <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="font-semibold whitespace-nowrap">Date Range Filter:</span>
          <span className="font-mono tabular-nums truncate">{formatDateRangeLabel(dateRange)}</span>
        </div>
        <button type="button" onClick={onClearDateRange} className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-emerald-100 whitespace-nowrap shrink-0 transition-colors">
          <X className="w-3.5 h-3.5" />
          <span>Clear filter</span>
        </button>
      </div>
    </div>
  );
};
