import {
  DayBookEntry,
  SalesEntry,
  PurchaseEntry,
  StaffSalaryEntry,
  StaffLoanEntry,
  LoanEntry,
  ChequeEntry,
  DailyExpenseEntry,
  HistoryLogEntry,
  SheetTab,
} from '../types';

export interface GlobalSearchResult {
  id: string;
  tab: SheetTab;
  tabLabel: string;
  referenceNo: string;
  party: string;
  description: string;
  amount?: number;
  date?: string;
}

const normalize = (value?: string | number | null): string =>
  value === undefined || value === null ? '' : String(value).toLowerCase();

export function matchesDayBook(entry: DayBookEntry, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  return (
    normalize(entry.partyName).includes(q) ||
    normalize(entry.voucherNo).includes(q) ||
    normalize(entry.particulars).includes(q) ||
    normalize(entry.transactionDetails).includes(q) ||
    normalize(entry.remarks).includes(q) ||
    normalize(entry.accountType).includes(q) ||
    normalize(entry.date).includes(q)
  );
}

export function matchesSales(entry: SalesEntry, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  return (
    normalize(entry.customerName).includes(q) ||
    normalize(entry.invoiceNo).includes(q) ||
    normalize(entry.itemsDescription).includes(q) ||
    normalize(entry.contactNo).includes(q) ||
    normalize(entry.paymentStatus).includes(q) ||
    normalize(entry.date).includes(q)
  );
}

export function matchesPurchase(entry: PurchaseEntry, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  return (
    normalize(entry.supplierName).includes(q) ||
    normalize(entry.billNo).includes(q) ||
    normalize(entry.itemsDescription).includes(q) ||
    normalize(entry.category).includes(q) ||
    normalize(entry.paymentMode).includes(q) ||
    normalize(entry.date).includes(q)
  );
}

export function matchesSalary(entry: StaffSalaryEntry, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  return (
    normalize(entry.employeeName).includes(q) ||
    normalize(entry.employeeId).includes(q) ||
    normalize(entry.designation).includes(q) ||
    normalize(entry.monthYear).includes(q) ||
    normalize(entry.paymentMode).includes(q)
  );
}

export function matchesLoan(entry: LoanEntry, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  return (
    normalize(entry.lenderName).includes(q) ||
    normalize(entry.loanNo).includes(q) ||
    normalize(entry.loanType).includes(q) ||
    normalize(entry.status).includes(q)
  );
}

export function matchesCheque(entry: ChequeEntry, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  return (
    normalize(entry.partyName).includes(q) ||
    normalize(entry.chequeNo).includes(q) ||
    normalize(entry.bankName).includes(q) ||
    normalize(entry.notes).includes(q) ||
    normalize(entry.type).includes(q) ||
    normalize(entry.status).includes(q)
  );
}

export function matchesExpense(entry: DailyExpenseEntry, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  return (
    normalize(entry.paidTo).includes(q) ||
    normalize(entry.voucherNo).includes(q) ||
    normalize(entry.description).includes(q) ||
    normalize(entry.category).includes(q) ||
    normalize(entry.approvedBy).includes(q) ||
    normalize(entry.date).includes(q)
  );
}

export function matchesHistory(entry: HistoryLogEntry, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  return (
    normalize(entry.partyOrSubject).includes(q) ||
    normalize(entry.referenceNo).includes(q) ||
    normalize(entry.details).includes(q) ||
    normalize(entry.module).includes(q) ||
    normalize(entry.user).includes(q) ||
    normalize(entry.action).includes(q)
  );
}

export function buildGlobalSearchResults(
  data: {
    dayBook: DayBookEntry[];
    sales: SalesEntry[];
    purchases: PurchaseEntry[];
    salary: StaffSalaryEntry[];
    staff_loans?: StaffLoanEntry[];
    loans: LoanEntry[];
    cheques: ChequeEntry[];
    expenses: DailyExpenseEntry[];
    history: HistoryLogEntry[];
  },
  query: string
): GlobalSearchResult[] {
  const q = query.trim();
  if (!q) return [];

  const results: GlobalSearchResult[] = [];

  data.dayBook.forEach((d) => {
    if (matchesDayBook(d, q)) {
      results.push({
        id: d.id,
        tab: 'daybook',
        tabLabel: 'Day Book',
        referenceNo: d.voucherNo,
        party: d.partyName,
        description: [d.transactionDetails, d.particulars].filter(Boolean).join(' · '),
        amount: d.cashIn || d.cashOut || d.bankIn || d.bankOut,
        date: d.date,
      });
    }
  });

  data.sales.forEach((s) => {
    if (matchesSales(s, q)) {
      results.push({
        id: s.id,
        tab: 'sales',
        tabLabel: 'Sales',
        referenceNo: s.invoiceNo,
        party: s.customerName,
        description: s.itemsDescription,
        amount: s.totalAmount,
        date: s.date,
      });
    }
  });

  data.purchases.forEach((p) => {
    if (matchesPurchase(p, q)) {
      results.push({
        id: p.id,
        tab: 'purchases',
        tabLabel: 'Purchases',
        referenceNo: p.billNo,
        party: p.supplierName,
        description: p.itemsDescription,
        amount: p.totalAmount,
        date: p.date,
      });
    }
  });

  data.salary.forEach((s) => {
    if (matchesSalary(s, q)) {
      results.push({
        id: s.id,
        tab: 'salary',
        tabLabel: 'Staff Salary',
        referenceNo: s.employeeId,
        party: s.employeeName,
        description: `${s.designation} · ${s.monthYear}`,
        amount: s.netPayable,
        date: s.paymentDate,
      });
    }
  });

  data.loans.forEach((l) => {
    if (matchesLoan(l, q)) {
      results.push({
        id: l.id,
        tab: 'loans',
        tabLabel: 'Loans & EMI',
        referenceNo: l.loanNo,
        party: l.lenderName,
        description: l.loanType,
        amount: l.remainingPrincipal,
        date: l.nextDueDate,
      });
    }
  });

  data.cheques.forEach((c) => {
    if (matchesCheque(c, q)) {
      results.push({
        id: c.id,
        tab: 'cheques',
        tabLabel: 'Cheques',
        referenceNo: c.chequeNo,
        party: c.partyName,
        description: `${c.bankName} · ${c.type} (${c.status})`,
        amount: c.amount,
        date: c.dueDate,
      });
    }
  });

  data.expenses.forEach((e) => {
    if (matchesExpense(e, q)) {
      results.push({
        id: e.id,
        tab: 'expenses',
        tabLabel: 'Daily Expenses',
        referenceNo: e.voucherNo,
        party: e.paidTo,
        description: `${e.category} · ${e.description}`,
        amount: e.amount,
        date: e.date,
      });
    }
  });

  data.history.forEach((h) => {
    if (matchesHistory(h, q)) {
      results.push({
        id: h.id,
        tab: 'history',
        tabLabel: 'History',
        referenceNo: h.referenceNo || h.action,
        party: h.partyOrSubject,
        description: h.details,
        amount: h.amount,
        date: h.timestamp.slice(0, 10),
      });
    }
  });

  return results;
}
