import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import {
  CompanyProfile,
  DayBookEntry,
  SalesEntry,
  PurchaseEntry,
  CustomerMaster,
  StaffMember,
  ChequeEntry,
  StaffSalaryEntry,
  DailyExpenseEntry,
  SheetTab,
} from '../types';
import {
  aggregatePeriodFinancials,
  aggregateExpenseCategories,
  MonthlyFinancialPoint,
  ReportGranularity,
} from '../utils/monthlyReportUtils';
import {
  matchesDayBook,
  matchesSales,
  matchesPurchase,
  matchesSalary,
  matchesExpense,
} from '../utils/searchUtils';
import {
  GlobalDateRange,
  isDateRangeActive,
  matchesDayBookDate,
  matchesDateString,
  formatDateRangeLabel,
} from '../utils/dateRangeUtils';
import { formatCurrency } from '../utils/formatters';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Download,
  BarChart3,
  ArrowUpRight,
  Calendar,
  Printer,
} from 'lucide-react';
import { MonthlyReportPdfPayload } from '../utils/pdfExporter';

interface ReportsViewProps {
  company: CompanyProfile;
  dayBook: DayBookEntry[];
  sales: SalesEntry[];
  customers: CustomerMaster[];
  staffList: StaffMember[];
  cheques: ChequeEntry[];
  purchases?: PurchaseEntry[];
  salary?: StaffSalaryEntry[];
  expenses: DailyExpenseEntry[];
  currency: string;
  globalSearch?: string;
  globalDateRange?: GlobalDateRange;
  onSetDateRange?: (range: GlobalDateRange) => void;
  onNavigateTab: (tab: SheetTab) => void;
  onExportExcel: () => void;
  onPrintReport?: (report: MonthlyReportPdfPayload) => void;
}

type RangeFilter = 'all' | '7' | '30' | '3m' | '6m' | '12m';
type ChartViewMode = 'combined' | 'salesVsExpenses' | 'cashflow';

function formatCompactAxis(value: number, currency: string): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  const prefix = currency.length > 1 && !currency.endsWith(' ') ? `${currency} ` : currency;
  if (abs >= 1_000_000) {
    return `${sign}${prefix}${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${prefix}${(abs / 1_000).toFixed(0)}k`;
  }
  return `${sign}${prefix}${abs}`;
}

interface DeltaProps {
  value: number | null;
  invertGood?: boolean;
  suffix?: string;
}

const PeriodDeltaLabel: React.FC<DeltaProps> = ({
  value,
  invertGood = false,
  suffix = 'vs prior',
}) => {
  if (value === null || !Number.isFinite(value)) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-slate-400 tabular-nums">
        <Minus className="w-3 h-3" />
        <span>First period</span>
      </span>
    );
  }

  const isPositive = value > 0;
  const isNeutral = Math.abs(value) < 0.05;
  const isFavorable = invertGood ? !isPositive : isPositive;

  const toneClass = isNeutral
    ? 'text-slate-500 dark:text-slate-400'
    : isFavorable
    ? 'text-emerald-700 dark:text-emerald-400'
    : 'text-rose-700 dark:text-rose-400';

  const Icon = isNeutral ? Minus : isPositive ? TrendingUp : TrendingDown;
  const formatted = `${isPositive ? '+' : ''}${value.toFixed(1)}%`;

  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium tabular-nums ${toneClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{formatted}</span>
      {suffix && <span className="text-slate-400 font-normal">{suffix}</span>}
    </span>
  );
};

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    payload?: MonthlyFinancialPoint;
  }>;
  currency: string;
}

const PerformanceTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  currency,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg p-3.5 text-xs min-w-[245px]">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-slate-800 gap-3">
        <span className="font-bold text-slate-900 dark:text-slate-100">
          {row.monthLabel}
        </span>
        <span className="text-[11px] text-slate-500 tabular-nums">
          {row.salesCount} inv · {row.dayBookCount} vch · {row.expensesCount} exp
        </span>
      </div>

      <div className="space-y-1.5 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400 font-sans">Sales Revenue</span>
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(row.salesRevenue, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400 font-sans">Purchases</span>
          <span className="text-slate-800 dark:text-slate-200">
            {formatCurrency(row.purchasesTotal, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400 font-sans">Staff Salary</span>
          <span className="text-slate-800 dark:text-slate-200">
            {formatCurrency(row.salaryTotal, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400 font-sans">Daily Expenses</span>
          <span className="font-semibold text-rose-700 dark:text-rose-400">
            {formatCurrency(row.expensesTotal, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400 font-sans">Day Book In / Out</span>
          <span className="text-slate-800 dark:text-slate-200">
            {formatCurrency(row.dayBookInflow, currency)} / {formatCurrency(row.dayBookOutflow, currency)}
          </span>
        </div>
        <div className="pt-1.5 mt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <span className="text-slate-700 dark:text-slate-300 font-sans font-semibold">
            Net Cash Flow
          </span>
          <span
            className={`font-bold ${
              row.netCashFlow >= 0
                ? 'text-blue-700 dark:text-blue-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {row.netCashFlow >= 0 ? '+' : ''}
            {formatCurrency(row.netCashFlow, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-700 dark:text-slate-300 font-sans font-semibold">
            Net Surplus
          </span>
          <span
            className={`font-bold ${
              row.netSurplus >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {formatCurrency(row.netSurplus, currency)}
          </span>
        </div>
      </div>
    </div>
  );
};

export const ReportsView: React.FC<ReportsViewProps> = ({
  company,
  dayBook,
  sales,
  customers,
  staffList,
  cheques,
  purchases = [],
  salary = [],
  expenses,
  currency,
  globalSearch = '',
  globalDateRange,
  onSetDateRange,
  onNavigateTab,
  onExportExcel,
  onPrintReport,
}) => {
  const [granularity, setGranularity] = useState<ReportGranularity>('monthly');
  const [range, setRange] = useState<RangeFilter>('all');
  const [chartMode, setChartMode] = useState<ChartViewMode>('combined');
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string | null>(null);
  const [selectedSalesRep, setSelectedSalesRep] = useState('all');

  const [localFrom, setLocalFrom] = useState(globalDateRange?.from || '');
  const [localTo, setLocalTo] = useState(globalDateRange?.to || '');

  React.useEffect(() => {
    setLocalFrom(globalDateRange?.from || '');
    setLocalTo(globalDateRange?.to || '');
  }, [globalDateRange]);

  const handleApplyCustomDates = (e: React.FormEvent) => {
    e.preventDefault();
    onSetDateRange?.({ from: localFrom, to: localTo });
  };

  const hasGlobalDate = isDateRangeActive(globalDateRange);

  const handleGranularityChange = (next: ReportGranularity) => {
    setGranularity(next);
    setSelectedPeriodKey(null);
    setRange('all');
  };

  const filteredDayBook = useMemo(() => {
    return dayBook.filter((item) => {
      const okSearch = !globalSearch.trim() || matchesDayBook(item, globalSearch);
      const okDate = matchesDayBookDate(item, globalDateRange);
      return okSearch && okDate;
    });
  }, [dayBook, globalSearch, globalDateRange]);

  const filteredSales = useMemo(() => {
    return sales.filter((item) => {
      const okSearch = !globalSearch.trim() || matchesSales(item, globalSearch);
      const okDate = matchesDateString(item.date, globalDateRange);
      return okSearch && okDate;
    });
  }, [sales, globalSearch, globalDateRange]);

  const filteredPurchases = useMemo(() => {
    return purchases.filter((item) => {
      const okSearch = !globalSearch.trim() || matchesPurchase(item, globalSearch);
      const okDate = matchesDateString(item.date, globalDateRange);
      return okSearch && okDate;
    });
  }, [purchases, globalSearch, globalDateRange]);

  const filteredSalary = useMemo(() => {
    return salary.filter((item) => {
      const okSearch = !globalSearch.trim() || matchesSalary(item, globalSearch);
      const okDate = matchesDateString(item.paymentDate || item.monthYear, globalDateRange);
      return okSearch && okDate;
    });
  }, [salary, globalSearch, globalDateRange]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((item) => {
      const okSearch = !globalSearch.trim() || matchesExpense(item, globalSearch);
      const okDate = matchesDateString(item.date, globalDateRange);
      return okSearch && okDate;
    });
  }, [expenses, globalSearch, globalDateRange]);

  const allPeriodData = useMemo(
    () =>
      aggregatePeriodFinancials(
        granularity,
        filteredDayBook,
        filteredSales,
        filteredExpenses,
        filteredPurchases,
        filteredSalary
      ),
    [granularity, filteredDayBook, filteredSales, filteredExpenses, filteredPurchases, filteredSalary]
  );

  const visiblePeriodData = useMemo(() => {
    if (range === 'all') return allPeriodData;
    const limit =
      range === '7'
        ? 7
        : range === '30'
        ? 30
        : range === '3m'
        ? 3
        : range === '6m'
        ? 6
        : 12;
    return allPeriodData.slice(-limit);
  }, [allPeriodData, range]);

  const activeSelectedPeriod = useMemo(() => {
    if (!selectedPeriodKey) return null;
    return visiblePeriodData.find((p) => p.monthKey === selectedPeriodKey) || null;
  }, [visiblePeriodData, selectedPeriodKey]);

  const expenseCategories = useMemo(
    () =>
      aggregateExpenseCategories(
        filteredExpenses,
        activeSelectedPeriod ? activeSelectedPeriod.monthKey : null,
        granularity
      ),
    [filteredExpenses, activeSelectedPeriod, granularity]
  );

  const totals = useMemo(() => {
    return visiblePeriodData.reduce(
      (acc, m) => ({
        salesRevenue: acc.salesRevenue + m.salesRevenue,
        salesCollected: acc.salesCollected + m.salesCollected,
        salesReceivables: acc.salesReceivables + m.salesReceivables,
        purchasesTotal: acc.purchasesTotal + m.purchasesTotal,
        salaryTotal: acc.salaryTotal + m.salaryTotal,
        dayBookInflow: acc.dayBookInflow + m.dayBookInflow,
        dayBookOutflow: acc.dayBookOutflow + m.dayBookOutflow,
        dayBookCashIn: acc.dayBookCashIn + m.dayBookCashIn,
        dayBookCashOut: acc.dayBookCashOut + m.dayBookCashOut,
        dayBookBankIn: acc.dayBookBankIn + m.dayBookBankIn,
        dayBookBankOut: acc.dayBookBankOut + m.dayBookBankOut,
        netCashFlow: acc.netCashFlow + m.netCashFlow,
        expensesTotal: acc.expensesTotal + m.expensesTotal,
        netSurplus: acc.netSurplus + m.netSurplus,
      }),
      {
        salesRevenue: 0,
        salesCollected: 0,
        salesReceivables: 0,
        purchasesTotal: 0,
        salaryTotal: 0,
        dayBookInflow: 0,
        dayBookOutflow: 0,
        dayBookCashIn: 0,
        dayBookCashOut: 0,
        dayBookBankIn: 0,
        dayBookBankOut: 0,
        netCashFlow: 0,
        expensesTotal: 0,
        netSurplus: 0,
      }
    );
  }, [visiblePeriodData]);

  const latestPeriod =
    visiblePeriodData.length > 0
      ? visiblePeriodData[visiblePeriodData.length - 1]
      : null;

  const periodNoun =
    granularity === 'daily'
      ? { singular: 'day', plural: 'days', title: 'Day-by-Day Financial Report', delta: 'vs prior day', col: 'Date', deltaCol: 'DoD' }
      : granularity === 'yearly'
      ? { singular: 'year', plural: 'years', title: 'Yearly Financial Report', delta: 'vs prior yr', col: 'Year', deltaCol: 'YoY' }
      : { singular: 'month', plural: 'months', title: 'Monthly Financial Report', delta: 'vs prior mo', col: 'Month', deltaCol: 'MoM' };

  const periodRangeLabel = useMemo(() => {
    if (visiblePeriodData.length === 0) return `No active ${periodNoun.plural}`;
    if (visiblePeriodData.length === 1) return visiblePeriodData[0].monthLabel;
    return `${visiblePeriodData[0].monthLabel} – ${
      visiblePeriodData[visiblePeriodData.length - 1].monthLabel
    }`;
  }, [visiblePeriodData, periodNoun.plural]);

  const periodExpenseRatio =
    totals.salesRevenue > 0
      ? (totals.expensesTotal / totals.salesRevenue) * 100
      : null;

  const totalCategoryExpenses = expenseCategories.reduce(
    (sum, item) => sum + item.amount,
    0
  );

  const rangeOptions: Array<{ id: RangeFilter; label: string }> =
    granularity === 'daily'
      ? [
          { id: '7', label: '7D' },
          { id: '30', label: '30D' },
          { id: 'all', label: 'All Days' },
        ]
      : granularity === 'yearly'
      ? [
          { id: '3m', label: '3Y' },
          { id: '6m', label: '6Y' },
          { id: 'all', label: 'All Years' },
        ]
      : [
          { id: '3m', label: '3M' },
          { id: '6m', label: '6M' },
          { id: '12m', label: '12M' },
          { id: 'all', label: 'All' },
        ];

  const salesRepOptions = useMemo(() => [
    ...staffList
      .filter((staff) => /sales\s*rep|sales\s*representative/i.test(staff.designation.trim()))
      .map((staff) => staff.employeeName)
      .filter((name, index, list) => list.findIndex((item) => item.toLowerCase() === name.toLowerCase()) === index)
      .sort((a, b) => a.localeCompare(b)),
    'Company',
  ], [staffList]);

  const salesRepReport = useMemo(() => {
    const assignedCustomers = customers.filter((customer) =>
      selectedSalesRep === 'all'
        ? Boolean(customer.salesRep)
        : (customer.salesRep || '').trim().toLowerCase() === selectedSalesRep.trim().toLowerCase()
    );
    const customerNameKeys = new Set(assignedCustomers.map((customer) => customer.name.trim().toLowerCase()));
    const repInvoices = filteredSales.filter((invoice) => customerNameKeys.has(invoice.customerName.trim().toLowerCase()));
    const repPayments = filteredDayBook.filter((entry) =>
      customerNameKeys.has((entry.partyName || '').trim().toLowerCase()) &&
      (entry.accountType === 'Customer Receipt' || entry.accountType === 'Sales')
    );
    const repCheques = cheques.filter((cheque) =>
      customerNameKeys.has((cheque.partyName || '').trim().toLowerCase()) &&
      matchesDateString(cheque.issueDate, globalDateRange)
    );
    return {
      customers: assignedCustomers,
      invoices: repInvoices,
      payments: repPayments,
      cheques: repCheques,
      salesTotal: repInvoices.reduce((sum, invoice) => sum + invoice.totalAmount, 0),
      paidOnInvoices: repInvoices.reduce((sum, invoice) => sum + invoice.amountPaid, 0),
      outstanding: repInvoices.reduce((sum, invoice) => sum + invoice.balanceDue, 0),
      receiptTotal: repPayments.reduce((sum, entry) => sum + entry.cashIn + entry.bankIn, 0),
      chequeTotal: repCheques.reduce((sum, cheque) => sum + cheque.amount, 0),
      bouncedTotal: repCheques.filter((cheque) => cheque.status === 'Bounced' || cheque.bounceResolutionStatus === 'Bounced')
        .reduce((sum, cheque) => sum + cheque.amount, 0),
    };
  }, [selectedSalesRep, staffList, customers, filteredSales, filteredDayBook, cheques, globalDateRange]);

  if (visiblePeriodData.length === 0) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg"
            role="group"
            aria-label="Report period type"
          >
            {(
              [
                { id: 'daily', label: 'Day-by-Day Report' },
                { id: 'monthly', label: 'Monthly Report' },
                { id: 'yearly', label: 'Yearly Report' },
              ] as const
            ).map((g) => (
              <button
                key={g.id}
                onClick={() => handleGranularityChange(g.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  granularity === g.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 mx-auto flex items-center justify-center text-slate-400">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              No financial records to generate {periodNoun.title.toLowerCase()}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {globalSearch.trim() || hasGlobalDate
                ? 'No entries matched the active search or date filter. Clear filters to view all periods.'
                : 'Add entries in Day Book, Sales, Purchases, Staff Salary, or Daily Expenses to generate printable A4 Day-by-Day, Monthly, and Yearly reports.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              onClick={() => onNavigateTab('daybook')}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap"
            >
              Open Day Book
            </button>
            <button
              onClick={() => onNavigateTab('sales')}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
            >
              Open Sales Register
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sales Rep-wise detailed report */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Sales Rep-wise Complete Report</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Invoices, receipts, customer cheques and bounced/returned cheques for customers assigned to the selected Sales Rep.</p>
          </div>
          <select value={selectedSalesRep} onChange={(e) => setSelectedSalesRep(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
            <option value="all">All Sales Reps</option>
            {salesRepOptions.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            ['Customers', String(salesRepReport.customers.length)],
            ['Total Sales', formatCurrency(salesRepReport.salesTotal, currency)],
            ['Invoice Payments', formatCurrency(salesRepReport.paidOnInvoices, currency)],
            ['Customer Receipts', formatCurrency(salesRepReport.receiptTotal, currency)],
            ['Outstanding', formatCurrency(salesRepReport.outstanding, currency)],
          ].map(([label, value]) => <div key={label} className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700 p-3"><div className="text-xs text-slate-500">{label}</div><div className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">{value}</div></div>)}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3"><div className="text-xs font-semibold text-slate-600 dark:text-slate-300">Cheque Summary</div><div className="mt-1 text-sm">Cheque total: <b>{formatCurrency(salesRepReport.chequeTotal, currency)}</b> · Count: <b>{salesRepReport.cheques.length}</b></div><div className="text-sm text-rose-600">Bounced / returned: <b>{formatCurrency(salesRepReport.bouncedTotal, currency)}</b> · Count: <b>{salesRepReport.cheques.filter((ch) => ch.status === 'Bounced' || ch.bounceResolutionStatus === 'Bounced').length}</b></div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3"><div className="text-xs font-semibold text-slate-600 dark:text-slate-300">Customer List</div><div className="mt-1 text-sm">{salesRepReport.customers.map((customer) => customer.name).join(', ') || 'No customers assigned'}</div></div>
        </div>
        <div className="overflow-x-auto">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-2">Sales Invoices</h3>
          <table className="w-full text-xs border-collapse"><thead><tr className="bg-slate-50 dark:bg-slate-800 text-left"><th className="p-2">Date</th><th className="p-2">Invoice</th><th className="p-2">Customer</th><th className="p-2 text-right">Total</th><th className="p-2 text-right">Paid</th><th className="p-2 text-right">Due</th><th className="p-2">Status</th></tr></thead><tbody>{salesRepReport.invoices.map((invoice) => <tr key={invoice.id} className="border-b border-slate-100 dark:border-slate-800"><td className="p-2">{invoice.date}</td><td className="p-2">{invoice.invoiceNo}</td><td className="p-2">{invoice.customerName}</td><td className="p-2 text-right">{formatCurrency(invoice.totalAmount,currency)}</td><td className="p-2 text-right">{formatCurrency(invoice.amountPaid,currency)}</td><td className="p-2 text-right">{formatCurrency(invoice.balanceDue,currency)}</td><td className="p-2">{invoice.paymentStatus}</td></tr>)}</tbody></table>
        </div>
        <div className="overflow-x-auto">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-2">Payments / Receipts</h3>
          <table className="w-full text-xs border-collapse"><thead><tr className="bg-slate-50 dark:bg-slate-800 text-left"><th className="p-2">Date</th><th className="p-2">Voucher</th><th className="p-2">Customer</th><th className="p-2">Mode</th><th className="p-2 text-right">Cash In</th><th className="p-2 text-right">Bank In</th><th className="p-2">Cheque Details</th></tr></thead><tbody>{salesRepReport.payments.map((entry) => <tr key={entry.id} className="border-b border-slate-100 dark:border-slate-800"><td className="p-2">{entry.date}</td><td className="p-2">{entry.voucherNo}</td><td className="p-2">{entry.partyName}</td><td className="p-2">{entry.paymentMode || '-'}</td><td className="p-2 text-right">{formatCurrency(entry.cashIn,currency)}</td><td className="p-2 text-right">{formatCurrency(entry.bankIn,currency)}</td><td className="p-2">{entry.chequeDetails?.chequeNo || '-'}</td></tr>)}</tbody></table>
        </div>
        <div className="overflow-x-auto">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-2">Customer Cheques & Returned Cheques</h3>
          <table className="w-full text-xs border-collapse"><thead><tr className="bg-slate-50 dark:bg-slate-800 text-left"><th className="p-2">Issue Date</th><th className="p-2">Cheque No.</th><th className="p-2">Customer / Party</th><th className="p-2">Type</th><th className="p-2 text-right">Amount</th><th className="p-2">Status</th><th className="p-2">Bounce Reason</th><th className="p-2">Resolution</th></tr></thead><tbody>{salesRepReport.cheques.map((cheque) => <tr key={cheque.id} className="border-b border-slate-100 dark:border-slate-800"><td className="p-2">{cheque.issueDate}</td><td className="p-2">{cheque.chequeNo}</td><td className="p-2">{cheque.partyName}</td><td className="p-2">{cheque.type}</td><td className="p-2 text-right">{formatCurrency(cheque.amount,currency)}</td><td className="p-2">{cheque.status}</td><td className="p-2">{cheque.bounceReasonCategory || cheque.bounceReason || '-'}</td><td className="p-2">{cheque.bounceResolutionStatus || '-'}</td></tr>)}</tbody></table>
        </div>
      </section>

      {/* Custom Date Range Filter Panel */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-lg">
            <Calendar className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">Custom Date Range Report</h3>
            <p className="text-[11px] text-slate-500">Select From Date and To Date to generate custom period reports.</p>
          </div>
        </div>
        <form onSubmit={handleApplyCustomDates} className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">From:</label>
            <input
              type="date"
              value={localFrom}
              onChange={(e) => setLocalFrom(e.target.value)}
              className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">To:</label>
            <input
              type="date"
              value={localTo}
              onChange={(e) => setLocalTo(e.target.value)}
              className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-1 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded shadow-2xs transition"
          >
            Show Report
          </button>
          {hasGlobalDate && (
            <button
              type="button"
              onClick={() => {
                setLocalFrom('');
                setLocalTo('');
                onSetDateRange?.({ from: '', to: '' });
              }}
              className="px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded transition"
            >
              Clear
            </button>
          )}
        </form>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {periodNoun.title}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            <span>{company.name}</span>
            <span aria-hidden="true">·</span>
            <span>{periodRangeLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {visiblePeriodData.length}{' '}
              {visiblePeriodData.length === 1 ? periodNoun.singular : periodNoun.plural} aggregated
            </span>
            {hasGlobalDate && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                  {formatDateRangeLabel(globalDateRange)}
                </span>
              </>
            )}
            {globalSearch.trim() && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                  Filtered by &ldquo;{globalSearch.trim()}&rdquo;
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg"
            role="group"
            aria-label="Report frequency"
          >
            {(
              [
                { id: 'daily', label: 'Day-by-Day' },
                { id: 'monthly', label: 'Monthly' },
                { id: 'yearly', label: 'Yearly' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => handleGranularityChange(opt.id)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  granularity === opt.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg"
            role="group"
            aria-label="Timeframe range"
          >
            {rangeOptions.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setRange(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  range === opt.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {onPrintReport && (
            <button
              type="button"
              onClick={() =>
                onPrintReport({
                  granularity,
                  periodLabel: periodRangeLabel,
                  rangeFilter: range,
                  selectedMonthLabel: activeSelectedPeriod?.monthLabel ?? null,
                  monthlyRows: visiblePeriodData,
                  expenseCategories,
                  totals,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 rounded-md transition-colors whitespace-nowrap shrink-0"
              title={`Print or Save ${periodNoun.title} on A4 Paper`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4 / PDF</span>
            </button>
          )}

          <button
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export (.xlsx)</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Latest Sales Revenue</span>
            <span className="font-mono">{latestPeriod?.shortLabel}</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(latestPeriod?.salesRevenue || 0, currency)}
          </div>
          <PeriodDeltaLabel value={latestPeriod?.salesMoM ?? null} suffix={periodNoun.delta} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Latest Net Cash Flow</span>
            <span className="font-mono">{latestPeriod?.shortLabel}</span>
          </div>
          <div
            className={`text-xl font-bold font-mono tabular-nums ${
              (latestPeriod?.netCashFlow || 0) >= 0
                ? 'text-blue-700 dark:text-blue-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {(latestPeriod?.netCashFlow || 0) >= 0 ? '+' : ''}
            {formatCurrency(latestPeriod?.netCashFlow || 0, currency)}
          </div>
          <PeriodDeltaLabel value={latestPeriod?.cashFlowMoM ?? null} suffix={periodNoun.delta} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Latest Daily Expenses</span>
            <span className="font-mono">{latestPeriod?.shortLabel}</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(latestPeriod?.expensesTotal || 0, currency)}
          </div>
          <PeriodDeltaLabel
            value={latestPeriod?.expensesMoM ?? null}
            invertGood
            suffix={periodNoun.delta}
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Period Net Surplus</span>
            <span className="font-mono">Sales − Exp</span>
          </div>
          <div
            className={`text-xl font-bold font-mono tabular-nums ${
              totals.netSurplus >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {formatCurrency(totals.netSurplus, currency)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Expense ratio:{' '}
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
              {periodExpenseRatio !== null ? `${periodExpenseRatio.toFixed(1)}%` : '—'}
            </span>
          </div>
        </div>
      </div>

      {visiblePeriodData.length === 1 && (
        <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              Only one {periodNoun.singular} ({visiblePeriodData[0].monthLabel}) is recorded. Add entries on additional dates to compare trends across {periodNoun.plural}.
            </span>
          </div>
          <button
            onClick={() => onNavigateTab('sales')}
            className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <span>Log Sales Entry</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {periodNoun.title} — Performance Trend
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aggregated {granularity} Sales revenue, Daily Expenses, and Day Book net cash flow
            </p>
          </div>

          <div
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start sm:self-auto"
            role="group"
            aria-label="Chart series mode"
          >
            {(
              [
                { id: 'combined', label: 'Combined Trend' },
                { id: 'salesVsExpenses', label: 'Sales vs Expenses' },
                { id: 'cashflow', label: 'Day Book Cash Flow' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                onClick={() => setChartMode(mode.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  chartMode === mode.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-[340px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={visiblePeriodData}
              margin={{ top: 12, right: 16, left: 4, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e2e8f0"
                opacity={0.7}
              />
              <XAxis
                dataKey="shortLabel"
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(val) => formatCompactAxis(Number(val), currency)}
                tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'ui-monospace, monospace' }}
                axisLine={false}
                tickLine={false}
                width={68}
              />
              <Tooltip content={<PerformanceTooltip currency={currency} />} />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                iconType="square"
              />
              <ReferenceLine y={0} stroke="#94a3b8" strokeWidth={1} />

              {(chartMode === 'combined' || chartMode === 'salesVsExpenses') && (
                <Bar
                  dataKey="salesRevenue"
                  name="Sales Revenue"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                />
              )}
              {(chartMode === 'combined' || chartMode === 'salesVsExpenses') && (
                <Bar
                  dataKey="expensesTotal"
                  name="Daily Expenses"
                  fill="#e11d48"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                />
              )}
              {chartMode === 'cashflow' && (
                <Bar
                  dataKey="dayBookInflow"
                  name="Day Book Inflow"
                  fill="#0d9488"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                />
              )}
              {chartMode === 'cashflow' && (
                <Bar
                  dataKey="dayBookOutflow"
                  name="Day Book Outflow"
                  fill="#d97706"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                />
              )}
              {chartMode === 'salesVsExpenses' && (
                <Line
                  type="monotone"
                  dataKey="netSurplus"
                  name="Net Surplus (Sales − Exp)"
                  stroke="#0f172a"
                  strokeWidth={2.5}
                  dot={{ r: 4, strokeWidth: 2, fill: '#ffffff' }}
                  activeDot={{ r: 6 }}
                />
              )}
              {(chartMode === 'combined' || chartMode === 'cashflow') && (
                <Line
                  type="monotone"
                  dataKey="netCashFlow"
                  name="Net Cash Flow (Day Book)"
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  dot={{ r: 4, strokeWidth: 2, fill: '#ffffff' }}
                  activeDot={{ r: 6 }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Day Book Inflows vs Outflows
              </h2>
              <button
                onClick={() => onNavigateTab('daybook')}
                className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>Open Day Book</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Combined Cash &amp; Bank movement recorded across {granularity} vouchers
            </p>
          </div>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={visiblePeriodData}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="inflowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="outflowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#d97706" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#d97706" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#e2e8f0"
                  opacity={0.7}
                />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(val) => formatCompactAxis(Number(val), currency)}
                  tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'ui-monospace, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={64}
                />
                <Tooltip content={<PerformanceTooltip currency={currency} />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="dayBookInflow"
                  name="Total Inflows"
                  stroke="#059669"
                  strokeWidth={2}
                  fill="url(#inflowGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="dayBookOutflow"
                  name="Total Outflows"
                  stroke="#d97706"
                  strokeWidth={2}
                  fill="url(#outflowGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="space-y-0.5">
              <span className="text-slate-500 dark:text-slate-400 block">
                Cash Flow (In / Out)
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {formatCurrency(totals.dayBookCashIn, currency)} /{' '}
                {formatCurrency(totals.dayBookCashOut, currency)}
              </span>
            </div>
            <div className="space-y-0.5 text-right">
              <span className="text-slate-500 dark:text-slate-400 block">
                Bank Flow (In / Out)
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {formatCurrency(totals.dayBookBankIn, currency)} /{' '}
                {formatCurrency(totals.dayBookBankOut, currency)}
              </span>
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Expense Distribution by Category
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeSelectedPeriod
                  ? `Showing ${activeSelectedPeriod.monthLabel} expenses`
                  : `All visible ${periodNoun.plural} (${periodRangeLabel})`}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {activeSelectedPeriod && (
                <button
                  onClick={() => setSelectedPeriodKey(null)}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline whitespace-nowrap"
                >
                  Show All
                </button>
              )}
              <button
                onClick={() => onNavigateTab('expenses')}
                className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>Open Expenses</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {expenseCategories.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-10 text-xs text-slate-400">
              No expense vouchers recorded for this period.
            </div>
          ) : (
            <div className="space-y-3 flex-1">
              {expenseCategories.map((cat) => (
                <div key={cat.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {cat.category}
                      <span className="text-slate-400 font-normal ml-1.5 tabular-nums">
                        ({cat.count})
                      </span>
                    </span>
                    <div className="flex items-center gap-2.5 font-mono tabular-nums shrink-0">
                      <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                        {cat.sharePercent.toFixed(1)}%
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 min-w-[76px] text-right">
                        {formatCurrency(cat.amount, currency)}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-xs overflow-hidden">
                    <div
                      className="h-full bg-rose-600 dark:bg-rose-500 rounded-xs transition-all duration-200"
                      style={{ width: `${Math.max(cat.sharePercent, 2)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Total Operating Expenses
              {activeSelectedPeriod ? ` (${activeSelectedPeriod.shortLabel})` : ''}
            </span>
            <span className="font-mono tabular-nums font-bold text-rose-700 dark:text-rose-400">
              {formatCurrency(totalCategoryExpenses, currency)}
            </span>
          </div>
        </section>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {periodNoun.title} Ledger
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any {periodNoun.singular} row to isolate its expense breakdown above · Prints cleanly on A4 paper
            </p>
          </div>
          <span className="text-xs text-slate-400 font-mono">
            Net Surplus = Sales Revenue − Daily Expenses
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                <th className="py-2.5 px-4 whitespace-nowrap">{periodNoun.col}</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Sales Revenue</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Sales {periodNoun.deltaCol}</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Purchases</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Staff Salary</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Day Book In</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Day Book Out</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Net Cash Flow</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Expenses</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Net Surplus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visiblePeriodData.map((row) => {
                const isSelected = activeSelectedPeriod?.monthKey === row.monthKey;
                const totalEntries =
                  row.salesCount +
                  row.purchasesCount +
                  row.salaryCount +
                  row.dayBookCount +
                  row.expensesCount;
                return (
                  <tr
                    key={row.monthKey}
                    onClick={() =>
                      setSelectedPeriodKey(isSelected ? null : row.monthKey)
                    }
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      <span>{row.monthLabel}</span>
                      <span className="ml-2 text-[11px] font-normal text-slate-400 tabular-nums">
                        {totalEntries} entries
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {formatCurrency(row.salesRevenue, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <PeriodDeltaLabel value={row.salesMoM} suffix="" />
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatCurrency(row.purchasesTotal, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatCurrency(row.salaryTotal, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatCurrency(row.dayBookInflow, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatCurrency(row.dayBookOutflow, currency)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        row.netCashFlow >= 0
                          ? 'text-blue-700 dark:text-blue-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {row.netCashFlow >= 0 ? '+' : ''}
                      {formatCurrency(row.netCashFlow, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-700 dark:text-rose-400 whitespace-nowrap">
                      {formatCurrency(row.expensesTotal, currency)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                        row.netSurplus >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {formatCurrency(row.netSurplus, currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-t-2 border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100">
                <td className="py-3 px-4 whitespace-nowrap">
                  Period Totals ({visiblePeriodData.length}{' '}
                  {visiblePeriodData.length === 1 ? periodNoun.singular : periodNoun.plural})
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                  {formatCurrency(totals.salesRevenue, currency)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                  —
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatCurrency(totals.purchasesTotal, currency)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatCurrency(totals.salaryTotal, currency)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatCurrency(totals.dayBookInflow, currency)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatCurrency(totals.dayBookOutflow, currency)}
                </td>
                <td
                  className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                    totals.netCashFlow >= 0
                      ? 'text-blue-700 dark:text-blue-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {totals.netCashFlow >= 0 ? '+' : ''}
                  {formatCurrency(totals.netCashFlow, currency)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-700 dark:text-rose-400 whitespace-nowrap">
                  {formatCurrency(totals.expensesTotal, currency)}
                </td>
                <td
                  className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                    totals.netSurplus >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {formatCurrency(totals.netSurplus, currency)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
};
