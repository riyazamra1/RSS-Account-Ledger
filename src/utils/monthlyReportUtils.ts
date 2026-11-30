import type {
  DayBookEntry,
  SalesEntry,
  DailyExpenseEntry,
  PurchaseEntry,
  StaffSalaryEntry,
} from '../types/index.ts';

export type ReportGranularity = 'daily' | 'monthly' | 'yearly';

export interface MonthlyFinancialPoint {
  monthKey: string; // YYYY-MM-DD (daily), YYYY-MM (monthly), or YYYY (yearly)
  monthLabel: string; // e.g. "27-Nov-2026", "Nov 2026", or "2026"
  shortLabel: string; // e.g. "27 Nov", "Nov '26", or "2026"
  // Sales
  salesRevenue: number;
  salesCollected: number;
  salesReceivables: number;
  salesCount: number;
  // Purchases (COGS)
  purchasesTotal: number;
  purchasesPaid: number;
  purchasesCount: number;
  // Staff Salary
  salaryTotal: number;
  salaryPaid: number;
  salaryCount: number;
  // Day Book
  dayBookCashIn: number;
  dayBookCashOut: number;
  dayBookBankIn: number;
  dayBookBankOut: number;
  dayBookInflow: number;
  dayBookOutflow: number;
  netCashFlow: number;
  dayBookCount: number;
  // Daily Expenses
  expensesTotal: number;
  expensesCount: number;
  // Derived Performance
  netSurplus: number; // salesRevenue - expensesTotal
  expenseRatio: number | null; // expensesTotal / salesRevenue * 100
  // Period-over-period % changes vs previous period (DoD / MoM / YoY)
  salesMoM: number | null;
  expensesMoM: number | null;
  cashFlowMoM: number | null;
  surplusMoM: number | null;
}

export type PeriodFinancialPoint = MonthlyFinancialPoint;

export interface ExpenseCategoryAggregate {
  category: string;
  amount: number;
  count: number;
  sharePercent: number;
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function extractDateKey(dateStr?: string): string | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return null;
}

export function extractMonthKey(dateStr?: string): string | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}`;
  }
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
  return null;
}

export function extractYearKey(dateStr?: string): string | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const isoMatch = trimmed.match(/^(\d{4})/);
  if (isoMatch) {
    return isoMatch[1];
  }
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return String(parsed.getFullYear());
  }
  return null;
}

export function extractPeriodKey(
  dateStr: string | undefined,
  granularity: ReportGranularity
): string | null {
  if (granularity === 'daily') return extractDateKey(dateStr);
  if (granularity === 'yearly') return extractYearKey(dateStr);
  return extractMonthKey(dateStr);
}

export function formatDayLabel(dayKey: string): { full: string; short: string } {
  const [yearStr, monthStr, dayStr] = dayKey.split('-');
  const monthIdx = parseInt(monthStr, 10) - 1;
  const monthName = MONTH_NAMES[monthIdx] || monthStr;
  return {
    full: `${dayStr}-${monthName}-${yearStr}`,
    short: `${dayStr} ${monthName}`,
  };
}

export function formatMonthLabel(monthKey: string): { full: string; short: string } {
  const [yearStr, monthStr] = monthKey.split('-');
  const monthIdx = parseInt(monthStr, 10) - 1;
  const monthName = MONTH_NAMES[monthIdx] || monthStr;
  return {
    full: `${monthName} ${yearStr}`,
    short: `${monthName} '${yearStr.slice(-2)}`,
  };
}

export function formatPeriodLabel(
  periodKey: string,
  granularity: ReportGranularity
): { full: string; short: string } {
  if (granularity === 'daily') return formatDayLabel(periodKey);
  if (granularity === 'yearly') return { full: `Year ${periodKey}`, short: periodKey };
  return formatMonthLabel(periodKey);
}

function calcPeriodPercent(current: number, previous: number | undefined): number | null {
  if (previous === undefined || previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function aggregatePeriodFinancials(
  granularity: ReportGranularity,
  dayBook: DayBookEntry[],
  sales: SalesEntry[],
  expenses: DailyExpenseEntry[],
  purchases: PurchaseEntry[] = [],
  salary: StaffSalaryEntry[] = []
): MonthlyFinancialPoint[] {
  const buckets = new Map<string, MonthlyFinancialPoint>();

  const ensureBucket = (periodKey: string): MonthlyFinancialPoint => {
    let existing = buckets.get(periodKey);
    if (!existing) {
      const labels = formatPeriodLabel(periodKey, granularity);
      existing = {
        monthKey: periodKey,
        monthLabel: labels.full,
        shortLabel: labels.short,
        salesRevenue: 0,
        salesCollected: 0,
        salesReceivables: 0,
        salesCount: 0,
        purchasesTotal: 0,
        purchasesPaid: 0,
        purchasesCount: 0,
        salaryTotal: 0,
        salaryPaid: 0,
        salaryCount: 0,
        dayBookCashIn: 0,
        dayBookCashOut: 0,
        dayBookBankIn: 0,
        dayBookBankOut: 0,
        dayBookInflow: 0,
        dayBookOutflow: 0,
        netCashFlow: 0,
        dayBookCount: 0,
        expensesTotal: 0,
        expensesCount: 0,
        netSurplus: 0,
        expenseRatio: null,
        salesMoM: null,
        expensesMoM: null,
        cashFlowMoM: null,
        surplusMoM: null,
      };
      buckets.set(periodKey, existing);
    }
    return existing;
  };

  dayBook.forEach((entry) => {
    const key = extractPeriodKey(entry.date, granularity);
    if (!key) return;
    const b = ensureBucket(key);
    const cashIn = Number(entry.cashIn) || 0;
    const cashOut = Number(entry.cashOut) || 0;
    const bankIn = Number(entry.bankIn) || 0;
    const bankOut = Number(entry.bankOut) || 0;
    b.dayBookCashIn += cashIn;
    b.dayBookCashOut += cashOut;
    b.dayBookBankIn += bankIn;
    b.dayBookBankOut += bankOut;
    b.dayBookInflow += cashIn + bankIn;
    b.dayBookOutflow += cashOut + bankOut;
    b.dayBookCount += 1;
  });

  sales.forEach((entry) => {
    const key = extractPeriodKey(entry.date, granularity);
    if (!key) return;
    const b = ensureBucket(key);
    b.salesRevenue += Number(entry.totalAmount) || 0;
    b.salesCollected += Number(entry.amountPaid) || 0;
    b.salesReceivables += Number(entry.balanceDue) || 0;
    b.salesCount += 1;
  });

  purchases.forEach((entry) => {
    const key = extractPeriodKey(entry.date, granularity);
    if (!key) return;
    const b = ensureBucket(key);
    b.purchasesTotal += Number(entry.totalAmount) || 0;
    b.purchasesPaid += Number(entry.amountPaid) || 0;
    b.purchasesCount += 1;
  });

  salary.forEach((entry) => {
    const dateSource = entry.paymentDate || entry.monthYear;
    const key = extractPeriodKey(dateSource, granularity);
    if (!key) return;
    const b = ensureBucket(key);
    const net = Number(entry.netPayable) || 0;
    b.salaryTotal += net;
    if (entry.paymentStatus === 'Paid') {
      b.salaryPaid += net;
    }
    b.salaryCount += 1;
  });

  expenses.forEach((entry) => {
    const key = extractPeriodKey(entry.date, granularity);
    if (!key) return;
    const b = ensureBucket(key);
    b.expensesTotal += Number(entry.amount) || 0;
    b.expensesCount += 1;
  });

  const sorted = Array.from(buckets.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );

  return sorted.map((item, idx) => {
    const netCashFlow = item.dayBookInflow - item.dayBookOutflow;
    const netSurplus = item.salesRevenue - item.expensesTotal;
    const expenseRatio =
      item.salesRevenue > 0 ? (item.expensesTotal / item.salesRevenue) * 100 : null;
    const prev = idx > 0 ? sorted[idx - 1] : undefined;
    const prevNetCashFlow = prev ? prev.dayBookInflow - prev.dayBookOutflow : undefined;
    const prevNetSurplus = prev ? prev.salesRevenue - prev.expensesTotal : undefined;

    return {
      ...item,
      netCashFlow,
      netSurplus,
      expenseRatio,
      salesMoM: calcPeriodPercent(item.salesRevenue, prev?.salesRevenue),
      expensesMoM: calcPeriodPercent(item.expensesTotal, prev?.expensesTotal),
      cashFlowMoM: calcPeriodPercent(netCashFlow, prevNetCashFlow),
      surplusMoM: calcPeriodPercent(netSurplus, prevNetSurplus),
    };
  });
}

export function aggregateDailyFinancials(
  dayBook: DayBookEntry[],
  sales: SalesEntry[],
  expenses: DailyExpenseEntry[],
  purchases: PurchaseEntry[] = [],
  salary: StaffSalaryEntry[] = []
): MonthlyFinancialPoint[] {
  return aggregatePeriodFinancials('daily', dayBook, sales, expenses, purchases, salary);
}

export function aggregateMonthlyFinancials(
  dayBook: DayBookEntry[],
  sales: SalesEntry[],
  expenses: DailyExpenseEntry[],
  purchases: PurchaseEntry[] = [],
  salary: StaffSalaryEntry[] = []
): MonthlyFinancialPoint[] {
  return aggregatePeriodFinancials('monthly', dayBook, sales, expenses, purchases, salary);
}

export function aggregateYearlyFinancials(
  dayBook: DayBookEntry[],
  sales: SalesEntry[],
  expenses: DailyExpenseEntry[],
  purchases: PurchaseEntry[] = [],
  salary: StaffSalaryEntry[] = []
): MonthlyFinancialPoint[] {
  return aggregatePeriodFinancials('yearly', dayBook, sales, expenses, purchases, salary);
}

export function aggregateExpenseCategories(
  expenses: DailyExpenseEntry[],
  periodKey?: string | null,
  granularity: ReportGranularity = 'monthly'
): ExpenseCategoryAggregate[] {
  const filtered = periodKey
    ? expenses.filter((e) => extractPeriodKey(e.date, granularity) === periodKey)
    : expenses;

  const map = new Map<string, { amount: number; count: number }>();
  let grandTotal = 0;

  filtered.forEach((e) => {
    const amt = Number(e.amount) || 0;
    grandTotal += amt;
    const prev = map.get(e.category) || { amount: 0, count: 0 };
    map.set(e.category, { amount: prev.amount + amt, count: prev.count + 1 });
  });

  return Array.from(map.entries())
    .map(([category, info]) => ({
      category,
      amount: info.amount,
      count: info.count,
      sharePercent: grandTotal > 0 ? (info.amount / grandTotal) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}
