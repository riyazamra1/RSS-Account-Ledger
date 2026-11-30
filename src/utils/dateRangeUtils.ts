import {
  DayBookEntry,
  SalesEntry,
  PurchaseEntry,
  StaffSalaryEntry,
  LoanEntry,
  ChequeEntry,
  DailyExpenseEntry,
  HistoryLogEntry,
} from '../types';
import { formatDate } from './formatters';

export interface GlobalDateRange {
  from: string; // 'YYYY-MM-DD' or ''
  to: string; // 'YYYY-MM-DD' or ''
}

export const EMPTY_DATE_RANGE: GlobalDateRange = { from: '', to: '' };

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

export function isDateRangeActive(range?: GlobalDateRange | null): boolean {
  if (!range) return false;
  return Boolean(range.from.trim() || range.to.trim());
}

/**
 * Returns normalized [start, end] ISO bounds (swapping automatically if from > to).
 */
export function getNormalizedBounds(range?: GlobalDateRange | null): {
  start: string;
  end: string;
} {
  if (!range) return { start: '', end: '' };
  const from = range.from.trim();
  const to = range.to.trim();
  if (from && to && from > to) {
    return { start: to, end: from };
  }
  return { start: from, end: to };
}

/**
 * Extracts a YYYY-MM-DD date string from ISO dates or timestamps (e.g. '2026-11-28 14:20:00').
 */
export function extractIsoDate(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  return match ? match[1] : null;
}

/**
 * Extracts a month span [YYYY-MM-01, YYYY-MM-31] from strings like 'Nov 2026' or 'November 2026'.
 */
function extractMonthSpan(raw?: string | null): { start: string; end: string } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const ym = /^(\d{4})-(\d{2})$/.exec(trimmed);
  if (ym) {
    return { start: `${ym[1]}-${ym[2]}-01`, end: `${ym[1]}-${ym[2]}-31` };
  }
  const named = /^([a-zA-Z]+)\s+(\d{4})$/.exec(trimmed);
  if (named) {
    const m = MONTH_MAP[named[1].toLowerCase()];
    if (m) {
      return { start: `${named[2]}-${m}-01`, end: `${named[2]}-${m}-31` };
    }
  }
  return null;
}

export function isIsoDateInRange(
  rawDate: string | undefined | null,
  range?: GlobalDateRange | null
): boolean {
  if (!isDateRangeActive(range)) return true;
  const iso = extractIsoDate(rawDate);
  if (!iso) return false;
  const { start, end } = getNormalizedBounds(range);
  if (start && iso < start) return false;
  if (end && iso > end) return false;
  return true;
}

export const matchesDateString = isIsoDateInRange;

export function matchesDayBookDate(
  entry: DayBookEntry,
  range?: GlobalDateRange | null
): boolean {
  return isIsoDateInRange(entry.date, range);
}

export function matchesSalesDate(
  entry: SalesEntry,
  range?: GlobalDateRange | null
): boolean {
  return isIsoDateInRange(entry.date, range);
}

export function matchesPurchaseDate(
  entry: PurchaseEntry,
  range?: GlobalDateRange | null
): boolean {
  return isIsoDateInRange(entry.date, range);
}

export function matchesSalaryDate(
  entry: StaffSalaryEntry,
  range?: GlobalDateRange | null
): boolean {
  if (!isDateRangeActive(range)) return true;
  if (extractIsoDate(entry.paymentDate)) {
    return isIsoDateInRange(entry.paymentDate, range);
  }
  if (extractIsoDate(entry.monthYear)) {
    return isIsoDateInRange(entry.monthYear, range);
  }
  const span = extractMonthSpan(entry.monthYear);
  if (span) {
    const { start, end } = getNormalizedBounds(range);
    if (start && span.end < start) return false;
    if (end && span.start > end) return false;
    return true;
  }
  return false;
}

export function matchesLoanDate(
  entry: LoanEntry,
  range?: GlobalDateRange | null
): boolean {
  if (!isDateRangeActive(range)) return true;
  return (
    isIsoDateInRange(entry.startDate, range) ||
    isIsoDateInRange(entry.nextDueDate, range)
  );
}

export function matchesChequeDate(
  entry: ChequeEntry,
  range?: GlobalDateRange | null
): boolean {
  if (!isDateRangeActive(range)) return true;
  return (
    isIsoDateInRange(entry.issueDate, range) ||
    isIsoDateInRange(entry.dueDate, range) ||
    (entry.clearingDate ? isIsoDateInRange(entry.clearingDate, range) : false)
  );
}

export function matchesExpenseDate(
  entry: DailyExpenseEntry,
  range?: GlobalDateRange | null
): boolean {
  return isIsoDateInRange(entry.date, range);
}

export function matchesHistoryDate(
  entry: HistoryLogEntry,
  range?: GlobalDateRange | null
): boolean {
  return isIsoDateInRange(entry.timestamp, range);
}

export function formatDateRangeLabel(range?: GlobalDateRange | null): string {
  if (!isDateRangeActive(range)) return 'All Dates';
  const { start, end } = getNormalizedBounds(range);
  if (start && end) {
    if (start === end) return formatDate(start);
    const sameYear = start.slice(0, 4) === end.slice(0, 4);
    const startLabel = sameYear ? formatDate(start).replace(/\s\d{4}$/, '') : formatDate(start);
    return `${startLabel} – ${formatDate(end)}`;
  }
  if (start) return `From ${formatDate(start)}`;
  return `Until ${formatDate(end)}`;
}

export function buildDatePresets(): Array<{
  id: string;
  label: string;
  range: GlobalDateRange;
}> {
  const now = new Date();
  const toIso = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const today = toIso(now);

  const weekAgo = new Date(now);
  weekAgo.setDate(now.getDate() - 6);

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);

  const ninetyAgo = new Date(now);
  ninetyAgo.setDate(now.getDate() - 89);

  const yearStart = new Date(now.getFullYear(), 0, 1);

  return [
    { id: 'today', label: 'Today', range: { from: today, to: today } },
    { id: '7d', label: 'Last 7 Days', range: { from: toIso(weekAgo), to: today } },
    { id: 'this_month', label: 'This Month', range: { from: toIso(monthStart), to: toIso(monthEnd) } },
    { id: 'last_month', label: 'Last Month', range: { from: toIso(prevMonthStart), to: toIso(prevMonthEnd) } },
    { id: '90d', label: 'Last 90 Days', range: { from: toIso(ninetyAgo), to: today } },
    { id: 'ytd', label: 'This Year', range: { from: toIso(yearStart), to: today } },
  ];
}
