import React, { useEffect, useMemo, useState } from 'react';
import {
  DailyExpenseEntry,
  EXPENSE_CATEGORIES,
  ExpenseBudgets,
  ExpenseCategory,
} from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';
import { matchesExpense } from '../utils/searchUtils';
import { GlobalDateRange, isDateRangeActive } from '../utils/dateRangeUtils';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  Calendar,
  Pencil,
  Check,
  X,
  Printer,
} from 'lucide-react';
import { BudgetReportPdfPayload } from '../utils/pdfExporter';

interface BudgetingViewProps {
  expenses: DailyExpenseEntry[];
  budgets: ExpenseBudgets;
  onUpdateBudget: (category: ExpenseCategory, limit: number) => void;
  onResetBudgets: () => void;
  onAddExpense: (category?: ExpenseCategory) => void;
  onPrintReport?: (report: BudgetReportPdfPayload) => void;
  currency: string;
  globalSearch?: string;
  globalDateRange?: GlobalDateRange;
}

type StatusFilter = 'all' | 'over' | 'near' | 'on_track';
type BudgetStatus = 'over' | 'near' | 'on_track' | 'no_limit';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function getMonthKey(dateStr: string): string | null {
  if (!dateStr || dateStr.length < 7) return null;
  const match = /^(\d{4})-(\d{2})/.exec(dateStr.trim());
  return match ? `${match[1]}-${match[2]}` : null;
}

function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const mIdx = Number(mStr) - 1;
  if (mIdx >= 0 && mIdx < 12) {
    return `${MONTH_NAMES[mIdx]} ${yStr}`;
  }
  return monthKey;
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const date = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + delta, 1));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export const BudgetingView: React.FC<BudgetingViewProps> = ({
  expenses,
  budgets,
  onUpdateBudget,
  onResetBudgets,
  onAddExpense,
  onPrintReport,
  currency,
  globalSearch = '',
  globalDateRange,
}) => {
  // Determine default month: current month if present or latest month with expenses
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    const todayMonth = new Date().toISOString().slice(0, 7);
    set.add(todayMonth);
    expenses.forEach((e) => {
      const mk = getMonthKey(e.date);
      if (mk) set.add(mk);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [expenses]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => availableMonths[0] || new Date().toISOString().slice(0, 7));

  useEffect(() => {
    if (globalDateRange && isDateRangeActive(globalDateRange)) {
      const anchor = globalDateRange.from || globalDateRange.to;
      const mk = getMonthKey(anchor);
      if (mk) setSelectedMonth(mk);
    }
  }, [globalDateRange]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [expandedCategory, setExpandedCategory] = useState<ExpenseCategory | null>(null);
  const [editingCategory, setEditingCategory] = useState<ExpenseCategory | null>(null);
  const [draftLimit, setDraftLimit] = useState<string>('');
  const [isBatchEditing, setIsBatchEditing] = useState(false);
  const [batchDrafts, setBatchDrafts] = useState<Record<string, string>>({});

  // Expenses recorded in the selected month
  const monthExpenses = useMemo(() => {
    return expenses.filter((e) => getMonthKey(e.date) === selectedMonth);
  }, [expenses, selectedMonth]);

  // Build per-category metrics comparing limit vs actual recorded spend
  const categoryRows = useMemo(() => {
    const query = globalSearch.trim().toLowerCase();

    return EXPENSE_CATEGORIES.map((category) => {
      const entries = monthExpenses.filter((e) => e.category === category);
      const actual = entries.reduce((sum, e) => sum + e.amount, 0);
      const limit = Number(budgets[category]) || 0;
      const remaining = limit - actual;

      let percent = 0;
      let status: BudgetStatus = 'on_track';

      if (limit <= 0) {
        if (actual > 0) {
          percent = 100;
          status = 'over';
        } else {
          percent = 0;
          status = 'no_limit';
        }
      } else {
        percent = (actual / limit) * 100;
        if (actual > limit) {
          status = 'over';
        } else if (percent >= 80) {
          status = 'near';
        } else {
          status = 'on_track';
        }
      }

      const matchesQuery =
        !query ||
        category.toLowerCase().includes(query) ||
        entries.some((e) => matchesExpense(e, query));

      return {
        category,
        limit,
        actual,
        remaining,
        percent,
        barPercent: Math.min(100, Math.max(0, percent)),
        status,
        entries,
        matchesQuery,
      };
    });
  }, [monthExpenses, budgets, globalSearch]);

  // Overall totals across all 8 categories for the selected month
  const summary = useMemo(() => {
    const totalBudget = categoryRows.reduce((s, r) => s + r.limit, 0);
    const totalActual = categoryRows.reduce((s, r) => s + r.actual, 0);
    const totalRemaining = totalBudget - totalActual;
    const overallPercent =
      totalBudget > 0 ? (totalActual / totalBudget) * 100 : totalActual > 0 ? 100 : 0;

    const overCount = categoryRows.filter((r) => r.status === 'over').length;
    const nearCount = categoryRows.filter((r) => r.status === 'near').length;
    const onTrackCount = categoryRows.filter(
      (r) => r.status === 'on_track' || r.status === 'no_limit'
    ).length;

    return {
      totalBudget,
      totalActual,
      totalRemaining,
      overallPercent,
      overallBarPercent: Math.min(100, Math.max(0, overallPercent)),
      overCount,
      nearCount,
      onTrackCount,
    };
  }, [categoryRows]);

  // Filtered rows for display
  const visibleRows = useMemo(() => {
    return categoryRows.filter((row) => {
      if (!row.matchesQuery) return false;
      if (statusFilter === 'all') return true;
      if (statusFilter === 'over') return row.status === 'over';
      if (statusFilter === 'near') return row.status === 'near';
      if (statusFilter === 'on_track') {
        return row.status === 'on_track' || row.status === 'no_limit';
      }
      return true;
    });
  }, [categoryRows, statusFilter]);

  const startSingleEdit = (category: ExpenseCategory, currentLimit: number) => {
    setEditingCategory(category);
    setDraftLimit(String(currentLimit));
  };

  const commitSingleEdit = (category: ExpenseCategory) => {
    const parsed = Math.max(0, Math.round((parseFloat(draftLimit) || 0) * 100) / 100);
    if (parsed !== (budgets[category] || 0)) {
      onUpdateBudget(category, parsed);
    }
    setEditingCategory(null);
  };

  const startBatchEdit = () => {
    const nextDrafts: Record<string, string> = {};
    EXPENSE_CATEGORIES.forEach((cat) => {
      nextDrafts[cat] = String(budgets[cat] ?? 0);
    });
    setBatchDrafts(nextDrafts);
    setEditingCategory(null);
    setIsBatchEditing(true);
  };

  const saveBatchEdit = () => {
    EXPENSE_CATEGORIES.forEach((cat) => {
      const parsed = Math.max(0, Math.round((parseFloat(batchDrafts[cat]) || 0) * 100) / 100);
      if (parsed !== (budgets[cat] || 0)) {
        onUpdateBudget(cat, parsed);
      }
    });
    setIsBatchEditing(false);
  };

  const monthOptions = useMemo(() => {
    const set = new Set(availableMonths);
    set.add(selectedMonth);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [availableMonths, selectedMonth]);

  const overallBarColor =
    summary.overallPercent > 100
      ? 'bg-rose-600'
      : summary.overallPercent >= 80
      ? 'bg-amber-500'
      : 'bg-emerald-600';

  const getStatusPresentation = (status: BudgetStatus, limit: number) => {
    switch (status) {
      case 'over':
        return {
          label: limit <= 0 ? 'Unbudgeted Spend' : 'Over Budget',
          textClass: 'text-rose-700 dark:text-rose-400',
          barClass: 'bg-rose-600',
          Icon: AlertTriangle,
        };
      case 'near':
        return {
          label: 'Near Limit',
          textClass: 'text-amber-700 dark:text-amber-400',
          barClass: 'bg-amber-500',
          Icon: AlertCircle,
        };
      case 'no_limit':
        return {
          label: 'No Limit Set',
          textClass: 'text-slate-500 dark:text-slate-400',
          barClass: 'bg-slate-400',
          Icon: CheckCircle2,
        };
      default:
        return {
          label: 'On Track',
          textClass: 'text-emerald-700 dark:text-emerald-400',
          barClass: 'bg-emerald-600',
          Icon: CheckCircle2,
        };
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Monthly Expense Budgeting
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            <span>{formatMonthLabel(selectedMonth)}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{EXPENSE_CATEGORIES.length} Expense Categories</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {monthExpenses.length} Recorded {monthExpenses.length === 1 ? 'Expense' : 'Expenses'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Month Switcher */}
          <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-md bg-slate-50 dark:bg-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors"
              title="Previous month"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="relative flex items-center">
              <Calendar className="w-3.5 h-3.5 text-slate-400 ml-2 pointer-events-none" />
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="Select budget month"
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-100 pl-1.5 pr-2.5 py-1.5 focus:outline-none cursor-pointer"
              >
                {monthOptions.map((mk) => (
                  <option key={mk} value={mk} className="bg-white dark:bg-slate-900">
                    {formatMonthLabel(mk)}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors"
              title="Next month"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Batch Edit Toggle */}
          {isBatchEditing ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={saveBatchEdit}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Save All Limits</span>
              </button>
              <button
                type="button"
                onClick={() => setIsBatchEditing(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={startBatchEdit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5 text-slate-500" />
              <span>Edit All Limits</span>
            </button>
          )}

          <button
            type="button"
            onClick={onResetBudgets}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            title="Reset all monthly spending limits to defaults"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          {onPrintReport && (
            <button
              type="button"
              onClick={() =>
                onPrintReport({
                  monthLabel: formatMonthLabel(selectedMonth),
                  totalBudget: summary.totalBudget,
                  totalActual: summary.totalActual,
                  totalRemaining: summary.totalRemaining,
                  overallPercent: summary.overallPercent,
                  overCount: summary.overCount,
                  nearCount: summary.nearCount,
                  onTrackCount: summary.onTrackCount,
                  rows: categoryRows.map((r) => ({
                    category: r.category,
                    limit: r.limit,
                    actual: r.actual,
                    remaining: r.remaining,
                    percent: r.percent,
                    statusLabel: getStatusPresentation(r.status, r.limit).label,
                    voucherCount: r.entries.length,
                  })),
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
              title="Preview, Print, or Save Monthly Budget Report as PDF"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Print / PDF</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onAddExpense()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors shadow-2xs whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record Expense</span>
          </button>
        </div>
      </div>

      {/* Overall Monthly Budget Summary Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800">
          <div className="pt-0 sm:pr-4">
            <span className="text-xs text-slate-500 dark:text-slate-400 block">
              Total Monthly Budget
            </span>
            <span className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-1 block">
              {formatCurrency(summary.totalBudget, currency)}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Combined limit across {EXPENSE_CATEGORIES.length} categories
            </span>
          </div>

          <div className="pt-3 sm:pt-0 sm:px-4">
            <span className="text-xs text-slate-500 dark:text-slate-400 block">
              Actual Recorded Spend
            </span>
            <span className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-1 block">
              {formatCurrency(summary.totalActual, currency)}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {summary.overallPercent.toFixed(1)}% of total monthly limit
            </span>
          </div>

          <div className="pt-3 sm:pt-0 sm:px-4">
            <span className="text-xs text-slate-500 dark:text-slate-400 block">
              {summary.totalRemaining >= 0 ? 'Remaining Allowance' : 'Over Monthly Budget'}
            </span>
            <span
              className={`font-mono tabular-nums text-xl font-bold mt-1 block ${
                summary.totalRemaining >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {summary.totalRemaining >= 0
                ? formatCurrency(summary.totalRemaining, currency)
                : `-${formatCurrency(Math.abs(summary.totalRemaining), currency)}`}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {summary.totalRemaining >= 0
                ? 'Available for rest of month'
                : 'Exceeded combined monthly cap'}
            </span>
          </div>

          <div className="pt-3 sm:pt-0 sm:pl-4">
            <span className="text-xs text-slate-500 dark:text-slate-400 block">
              Category Health
            </span>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold tabular-nums">
              <span className="text-rose-600 dark:text-rose-400">
                {summary.overCount} Over
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-amber-600 dark:text-amber-400">
                {summary.nearCount} Near
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-emerald-700 dark:text-emerald-400">
                {summary.onTrackCount} On Track
              </span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1">
              Near Limit triggers at 80%+ spend
            </span>
          </div>
        </div>

        {/* Overall Month Progress Bar */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Overall {formatMonthLabel(selectedMonth)} Budget Utilization
            </span>
            <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
              {formatCurrency(summary.totalActual, currency)} /{' '}
              {formatCurrency(summary.totalBudget, currency)} ({summary.overallPercent.toFixed(1)}%)
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Overall monthly budget utilization"
            aria-valuenow={Math.round(summary.overallPercent)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden border border-slate-200/70 dark:border-slate-700"
          >
            <div
              className={`h-full transition-all duration-200 ${overallBarColor}`}
              style={{ width: `${summary.overallBarPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg self-start">
          {(
            [
              { id: 'all', label: `All Categories (${categoryRows.length})` },
              { id: 'over', label: `Over Budget (${summary.overCount})` },
              { id: 'near', label: `Near Limit (${summary.nearCount})` },
              { id: 'on_track', label: `On Track (${summary.onTrackCount})` },
            ] as { id: StatusFilter; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStatusFilter(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                statusFilter === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Click any Monthly Limit amount to edit inline, or expand a category to inspect recorded expenses.
        </p>
      </div>

      {/* Category Budget vs Actual Spreadsheet Grid */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400 font-mono text-[10px] border-b border-slate-200 dark:border-slate-700 select-none">
                <th className="w-10 py-2 text-center border-r border-slate-200 dark:border-slate-700">
                  #
                </th>
                <th className="py-2 px-3 border-r border-slate-200 dark:border-slate-700 min-w-[200px]">
                  A: Expense Category
                </th>
                <th className="py-2 px-3 border-r border-slate-200 dark:border-slate-700 text-right min-w-[155px] bg-amber-50/50 dark:bg-amber-950/20 text-slate-700 dark:text-slate-200 font-bold">
                  B: Monthly Limit
                </th>
                <th className="py-2 px-3 border-r border-slate-200 dark:border-slate-700 text-right min-w-[130px]">
                  C: Actual Spent
                </th>
                <th className="py-2 px-3 border-r border-slate-200 dark:border-slate-700 text-right min-w-[135px]">
                  D: Remaining
                </th>
                <th className="py-2 px-4 border-r border-slate-200 dark:border-slate-700 min-w-[260px]">
                  E: Budget Progress (=C/B)
                </th>
                <th className="py-2 px-3 border-r border-slate-200 dark:border-slate-700 min-w-[135px]">
                  F: Status
                </th>
                <th className="py-2 px-2 text-center w-24">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 px-4 text-center text-slate-500 dark:text-slate-400">
                    No expense categories match the selected filter.
                    {statusFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setStatusFilter('all')}
                        className="ml-2 text-emerald-600 dark:text-emerald-400 font-semibold hover:underline"
                      >
                        Show all categories
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                visibleRows.map((row, idx) => {
                  const isExpanded = expandedCategory === row.category;
                  const isEditingThis = editingCategory === row.category;
                  const statusMeta = getStatusPresentation(row.status, row.limit);
                  const StatusIcon = statusMeta.Icon;

                  return (
                    <React.Fragment key={row.category}>
                      <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="py-3 text-center font-mono text-[11px] text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 border-r border-slate-200 dark:border-slate-700">
                          {idx + 3}
                        </td>

                        {/* Category Name + Expand Toggle */}
                        <td className="py-3 px-3 border-r border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCategory(isExpanded ? null : row.category)
                            }
                            className="flex items-center gap-2 text-left w-full group focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-900 dark:text-slate-100 block truncate">
                                {row.category}
                              </span>
                              <span className="text-[11px] text-slate-400 tabular-nums">
                                {row.entries.length}{' '}
                                {row.entries.length === 1 ? 'voucher' : 'vouchers'} in{' '}
                                {formatMonthLabel(selectedMonth)}
                              </span>
                            </div>
                          </button>
                        </td>

                        {/* Editable Monthly Limit */}
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums border-r border-slate-100 dark:border-slate-800 bg-amber-50/20 dark:bg-amber-950/10">
                          {isBatchEditing ? (
                            <div className="flex items-center justify-end gap-1">
                              <span className="text-slate-400 text-xs">{currency}</span>
                              <input
                                type="number"
                                min="0"
                                step="50"
                                value={batchDrafts[row.category] ?? ''}
                                onChange={(e) =>
                                  setBatchDrafts((prev) => ({
                                    ...prev,
                                    [row.category]: e.target.value,
                                  }))
                                }
                                aria-label={`Monthly limit for ${row.category}`}
                                className="w-24 text-right font-mono tabular-nums text-xs px-2 py-1 bg-white dark:bg-slate-800 border border-emerald-500 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-900 dark:text-slate-100"
                              />
                            </div>
                          ) : isEditingThis ? (
                            <div className="flex items-center justify-end gap-1">
                              <span className="text-slate-400 text-xs">{currency}</span>
                              <input
                                type="number"
                                min="0"
                                step="50"
                                autoFocus
                                value={draftLimit}
                                onChange={(e) => setDraftLimit(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitSingleEdit(row.category);
                                  if (e.key === 'Escape') setEditingCategory(null);
                                }}
                                onBlur={() => commitSingleEdit(row.category)}
                                aria-label={`Monthly limit for ${row.category}`}
                                className="w-24 text-right font-mono tabular-nums text-xs px-2 py-1 bg-white dark:bg-slate-800 border border-emerald-500 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-900 dark:text-slate-100"
                              />
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startSingleEdit(row.category, row.limit)}
                              className="inline-flex items-center justify-end gap-1.5 px-2 py-1 rounded hover:bg-amber-100/70 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold transition-colors group"
                              title="Click to edit monthly spending limit"
                            >
                              <span>{formatCurrency(row.limit, currency)}</span>
                              <Pencil className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                            </button>
                          )}
                        </td>

                        {/* Actual Spent */}
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 border-r border-slate-100 dark:border-slate-800 whitespace-nowrap">
                          {formatCurrency(row.actual, currency)}
                        </td>

                        {/* Remaining / Overrun */}
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-semibold border-r border-slate-100 dark:border-slate-800 whitespace-nowrap ${
                            row.remaining < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {row.remaining < 0
                            ? `-${formatCurrency(Math.abs(row.remaining), currency)}`
                            : formatCurrency(row.remaining, currency)}
                        </td>

                        {/* Progress Bar Column */}
                        <td className="py-3 px-4 border-r border-slate-100 dark:border-slate-800">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                              <span className={`font-semibold ${statusMeta.textClass}`}>
                                {row.limit <= 0 && row.actual > 0
                                  ? 'No Limit'
                                  : `${row.percent.toFixed(1)}%`}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400">
                                {formatCurrency(row.actual, currency)} /{' '}
                                {formatCurrency(row.limit, currency)}
                              </span>
                            </div>
                            <div
                              role="progressbar"
                              aria-label={`${row.category} budget utilization`}
                              aria-valuenow={Math.round(row.percent)}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden border border-slate-200/80 dark:border-slate-700"
                            >
                              <div
                                className={`h-full transition-all duration-200 ${statusMeta.barClass}`}
                                style={{ width: `${row.barPercent}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        {/* Explicit Status Label (No Hue-Only Signaling) */}
                        <td className="py-3 px-3 border-r border-slate-100 dark:border-slate-800 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${statusMeta.textClass}`}
                          >
                            <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>{statusMeta.label}</span>
                          </span>
                        </td>

                        {/* Quick Log Expense for Category */}
                        <td className="py-3 px-2 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onAddExpense(row.category)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded transition-colors"
                            title={`Record new expense under ${row.category}`}
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add</span>
                          </button>
                        </td>
                      </tr>

                      {/* Expandable Drill-Down of Recorded Expenses for this Category */}
                      {isExpanded && (
                        <tr className="bg-slate-50/80 dark:bg-slate-800/40">
                          <td colSpan={8} className="px-6 py-3">
                            {row.entries.length === 0 ? (
                              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 py-1">
                                <span>
                                  No expenses recorded under{' '}
                                  <strong className="text-slate-700 dark:text-slate-200">
                                    {row.category}
                                  </strong>{' '}
                                  for {formatMonthLabel(selectedMonth)}.
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onAddExpense(row.category)}
                                  className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline"
                                >
                                  Record first expense
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                  Recorded {row.category} Vouchers · {formatMonthLabel(selectedMonth)}
                                </div>
                                <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70 border-t border-slate-200/70 dark:border-slate-700/70">
                                  {row.entries.map((entry) => (
                                    <div
                                      key={entry.id}
                                      className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className="font-mono font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                                          {entry.voucherNo}
                                        </span>
                                        <span className="text-slate-300 dark:text-slate-600">·</span>
                                        <span className="font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                          {formatDate(entry.date)}
                                        </span>
                                        <span className="text-slate-300 dark:text-slate-600">·</span>
                                        <span className="text-slate-800 dark:text-slate-200 truncate">
                                          {entry.description}
                                        </span>
                                        <span className="text-slate-400 hidden sm:inline">
                                          ({entry.paidTo})
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                          {entry.paymentMode}
                                        </span>
                                        <span className="font-bold text-slate-900 dark:text-slate-100">
                                          {formatCurrency(entry.amount, currency)}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>

            <tfoot>
              <tr className="bg-slate-100 dark:bg-slate-800 font-bold border-t-2 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100">
                <td className="py-3 text-center font-mono text-[11px] text-slate-400">∑</td>
                <td className="py-3 px-3">
                  TOTAL MONTHLY BUDGET (=SUM(B3:B{EXPENSE_CATEGORIES.length + 2}))
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {formatCurrency(summary.totalBudget, currency)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {formatCurrency(summary.totalActual, currency)}
                </td>
                <td
                  className={`py-3 px-3 text-right font-mono tabular-nums ${
                    summary.totalRemaining < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {summary.totalRemaining < 0
                    ? `-${formatCurrency(Math.abs(summary.totalRemaining), currency)}`
                    : formatCurrency(summary.totalRemaining, currency)}
                </td>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex-1 h-2.5 bg-slate-200 dark:bg-slate-700 rounded-sm overflow-hidden">
                      <div
                        className={`h-full transition-all duration-200 ${overallBarColor}`}
                        style={{ width: `${summary.overallBarPercent}%` }}
                      />
                    </div>
                    <span className="font-mono tabular-nums text-[11px] shrink-0">
                      {summary.overallPercent.toFixed(1)}%
                    </span>
                  </div>
                </td>
                <td colSpan={2} className="py-3 px-3 text-slate-500 dark:text-slate-400 font-normal">
                  {summary.overCount > 0
                    ? `${summary.overCount} ${summary.overCount === 1 ? 'category' : 'categories'} over limit`
                    : 'All categories within limit'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
