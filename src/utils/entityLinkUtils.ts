import type {
  DayBookEntry,
  SalesEntry,
  PurchaseEntry,
  StaffMember,
  StaffSalaryEntry,
  StaffLoanEntry,
  LoanEntry,
  ChequeEntry,
  DailyExpenseEntry,
  HistoryLogEntry,
  PaymentMode,
  CustomerMaster,
  SupplierMaster,
} from '../types';

export type EntityType = 'staff' | 'customer' | 'supplier' | 'lender' | 'party';

export interface LinkedEntityProfile {
  key: string; // e.g. "staff:EMP-01" or "customer:city supermarket"
  type: EntityType;
  displayName: string;
  codeOrId?: string; // Staff ID (EMP-01) or Contact/Category
  subtitle: string; // Designation, Contact, Category, or Loan Type
  contactNo?: string;
  category?: string;
  dailyRate?: number;
  defaultPaymentMode?: PaymentMode;
  profileImageUrl?: string;

  // Aggregated Financial Totals (auto-linked across all ledgers)
  totalBilledOrEarned: number; // Staff: total salary earned; Customer: total sales; Supplier: total purchases; Lender: principal
  totalPaid: number; // Staff: salary paid; Customer: collected; Supplier: paid to supplier; Lender: total EMI paid
  outstandingBalance: number; // Staff: pending salary; Customer: receivable due; Supplier: payable due; Lender: remaining principal
  loanIssued: number; // Staff Loans issued
  loanRepaid: number; // Staff Loans repaid (manual + salary deductions)
  loanBalance: number; // Staff Loans remaining balance
  totalDaysWorked: number; // Staff total attendance days
  totalBonus: number;
  totalAdvanceDeductions: number;
  totalLoanDeductions: number;
  dayBookInflow: number;
  dayBookOutflow: number;
  pendingChequesCount: number;
  pendingChequesAmount: number;
  totalExpensePaidTo: number;

  // Linked Raw Records
  salaryRecords: StaffSalaryEntry[];
  staffLoanRecords: StaffLoanEntry[];
  salesRecords: SalesEntry[];
  purchaseRecords: PurchaseEntry[];
  loanRecords: LoanEntry[];
  chequeRecords: ChequeEntry[];
  expenseRecords: DailyExpenseEntry[];
  dayBookRecords: DayBookEntry[];
  historyRecords: HistoryLogEntry[];
  totalTransactionsCount: number;

  // Unified convenience aliases for forms, statements & quick cards
  name: string;
  code?: string;
  contact?: string;
  totalRecords: number;
  salaryTotalPaid: number;
  salaryTotalPending: number;
  staffLoanBalance: number;
  staffLoanTotalRepaid: number;
  salesTotalBilled: number;
  salesTotalPaid: number;
  salesBalanceDue: number;
  purchasesTotalBilled: number;
  purchasesTotalPaid: number;
  purchasesBalanceDue: number;
  dayBookTotalIn: number;
  dayBookTotalOut: number;
  loansRemaining: number;
  expensesTotal: number;
  staffLoans: StaffLoanEntry[];
  salesInvoices: SalesEntry[];
  purchaseBills: PurchaseEntry[];
  dayBookEntries: DayBookEntry[];
  staffMetrics?: {
    dailyRate: number;
    loanIssued: number;
    loanRepaid: number;
    loanBalance: number;
    salaryPaid: number;
    salaryPending: number;
  };
}

type BaseLinkedEntityProfile = Omit<
  LinkedEntityProfile,
  | 'name'
  | 'code'
  | 'contact'
  | 'totalRecords'
  | 'salaryTotalPaid'
  | 'salaryTotalPending'
  | 'staffLoanBalance'
  | 'staffLoanTotalRepaid'
  | 'salesTotalBilled'
  | 'salesTotalPaid'
  | 'salesBalanceDue'
  | 'purchasesTotalBilled'
  | 'purchasesTotalPaid'
  | 'purchasesBalanceDue'
  | 'dayBookTotalIn'
  | 'dayBookTotalOut'
  | 'loansRemaining'
  | 'expensesTotal'
  | 'staffLoans'
  | 'salesInvoices'
  | 'purchaseBills'
  | 'dayBookEntries'
  | 'staffMetrics'
>;

function enrichProfileAliases(base: BaseLinkedEntityProfile): LinkedEntityProfile {
  const salesTotalBilled = base.salesRecords.reduce((s, r) => s + r.totalAmount, 0);
  const salesTotalPaid = base.salesRecords.reduce((s, r) => s + r.amountPaid, 0);
  const salesBalanceDue = base.salesRecords.reduce((s, r) => s + r.balanceDue, 0);
  const purchasesTotalBilled = base.purchaseRecords.reduce((s, r) => s + r.totalAmount, 0);
  const purchasesTotalPaid = base.purchaseRecords.reduce((s, r) => s + r.amountPaid, 0);
  const purchasesBalanceDue = base.purchaseRecords.reduce((s, r) => s + r.balanceDue, 0);
  const salaryTotalPaid = base.salaryRecords
    .filter((r) => r.paymentStatus === 'Paid')
    .reduce((s, r) => s + r.netPayable, 0);
  const salaryTotalPending = base.salaryRecords
    .filter((r) => r.paymentStatus !== 'Paid')
    .reduce((s, r) => s + r.netPayable, 0);
  const loansRemaining = base.loanRecords.reduce((s, l) => s + l.remainingPrincipal, 0);

  return {
    ...base,
    name: base.displayName,
    code: base.codeOrId,
    contact: base.contactNo,
    totalRecords: base.totalTransactionsCount,
    salaryTotalPaid,
    salaryTotalPending,
    staffLoanBalance: base.loanBalance,
    staffLoanTotalRepaid: base.loanRepaid,
    salesTotalBilled,
    salesTotalPaid,
    salesBalanceDue,
    purchasesTotalBilled,
    purchasesTotalPaid,
    purchasesBalanceDue,
    dayBookTotalIn: base.dayBookInflow,
    dayBookTotalOut: base.dayBookOutflow,
    loansRemaining,
    expensesTotal: base.totalExpensePaidTo,
    staffLoans: base.staffLoanRecords,
    salesInvoices: base.salesRecords,
    purchaseBills: base.purchaseRecords,
    dayBookEntries: base.dayBookRecords,
    staffMetrics:
      base.type === 'staff'
        ? {
            dailyRate: base.dailyRate || 0,
            loanIssued: base.loanIssued,
            loanRepaid: base.loanRepaid,
            loanBalance: base.loanBalance,
            salaryPaid: salaryTotalPaid,
            salaryPending: salaryTotalPending,
          }
        : undefined,
  };
}

export interface LedgerDataset {
  dayBook: DayBookEntry[];
  sales: SalesEntry[];
  purchases: PurchaseEntry[];
  customers?: CustomerMaster[];
  suppliers?: SupplierMaster[];
  staffList: StaffMember[];
  salary: StaffSalaryEntry[];
  staffLoans: StaffLoanEntry[];
  loans: LoanEntry[];
  cheques: ChequeEntry[];
  expenses: DailyExpenseEntry[];
  history: HistoryLogEntry[];
}

function norm(s?: string): string {
  return (s || '').trim().toLowerCase();
}

function matchesEntityName(candidate: string | undefined, targetName: string, targetId?: string): boolean {
  const c = norm(candidate);
  const t = norm(targetName);
  if (!c) return false;
  if (t && (c === t || c.includes(t))) return true;
  if (targetId && norm(targetId) && c.includes(norm(targetId))) return true;
  return false;
}

export function buildStaffLinkedProfile(
  staff: StaffMember,
  data: LedgerDataset
): LinkedEntityProfile {
  const idLower = norm(staff.employeeId);
  const nameLower = norm(staff.employeeName);

  const salaryRecords = data.salary.filter(
    (s) => norm(s.employeeId) === idLower || norm(s.employeeName) === nameLower
  );
  const staffLoanRecords = data.staffLoans.filter(
    (l) => norm(l.employeeId) === idLower || norm(l.employeeName) === nameLower
  );
  const dayBookRecords = data.dayBook.filter(
    (d) =>
      matchesEntityName(d.partyName, staff.employeeName, staff.employeeId) ||
      matchesEntityName(d.particulars, staff.employeeName, staff.employeeId)
  );
  const chequeRecords = data.cheques.filter((c) =>
    matchesEntityName(c.partyName, staff.employeeName, staff.employeeId)
  );
  const expenseRecords = data.expenses.filter((e) =>
    matchesEntityName(e.paidTo, staff.employeeName, staff.employeeId)
  );
  const historyRecords = data.history.filter(
    (h) =>
      matchesEntityName(h.partyOrSubject, staff.employeeName, staff.employeeId) ||
      matchesEntityName(h.referenceNo, staff.employeeName, staff.employeeId)
  );

  const totalDaysWorked = salaryRecords.reduce((s, r) => s + (Number(r.attendanceDays) || 0), 0);
  const totalBilledOrEarned = salaryRecords.reduce((s, r) => s + (Number(r.netPayable) || 0), 0);
  const totalPaid = salaryRecords
    .filter((r) => r.paymentStatus === 'Paid')
    .reduce((s, r) => s + (Number(r.netPayable) || 0), 0);
  const outstandingBalance = salaryRecords
    .filter((r) => r.paymentStatus !== 'Paid')
    .reduce((s, r) => s + (Number(r.netPayable) || 0), 0);
  const totalBonus = salaryRecords.reduce((s, r) => s + (Number(r.overtimeBonus) || 0), 0);
  const totalAdvanceDeductions = salaryRecords.reduce(
    (s, r) => s + (Number(r.advanceDeductions) || 0),
    0
  );
  const totalLoanDeductions = salaryRecords.reduce(
    (s, r) => s + (Number(r.loanDeductions) || 0),
    0
  );

  const loanIssued = staffLoanRecords.reduce((s, l) => s + (Number(l.loanAmount) || 0), 0);
  const loanRepaid = staffLoanRecords.reduce((s, l) => s + (Number(l.totalRepaid) || 0), 0);
  const loanBalance = staffLoanRecords.reduce((s, l) => s + (Number(l.balanceRemaining) || 0), 0);

  const dayBookInflow = dayBookRecords.reduce((s, d) => s + d.cashIn + d.bankIn, 0);
  const dayBookOutflow = dayBookRecords.reduce((s, d) => s + d.cashOut + d.bankOut, 0);
  const pendingCheques = chequeRecords.filter((c) => c.status === 'Pending');
  const totalExpensePaidTo = expenseRecords.reduce((s, e) => s + e.amount, 0);

  return enrichProfileAliases({
    key: `staff:${staff.employeeId}`,
    type: 'staff',
    displayName: staff.employeeName,
    codeOrId: staff.employeeId,
    subtitle: staff.designation || 'Staff Member',
    dailyRate: staff.dailyRate,
    defaultPaymentMode: staff.defaultPaymentMode,
    totalBilledOrEarned,
    totalPaid,
    outstandingBalance,
    loanIssued,
    loanRepaid,
    loanBalance,
    totalDaysWorked,
    totalBonus,
    totalAdvanceDeductions,
    totalLoanDeductions,
    dayBookInflow,
    dayBookOutflow,
    pendingChequesCount: pendingCheques.length,
    pendingChequesAmount: pendingCheques.reduce((s, c) => s + c.amount, 0),
    totalExpensePaidTo,
    salaryRecords,
    staffLoanRecords,
    salesRecords: [],
    purchaseRecords: [],
    loanRecords: [],
    chequeRecords,
    expenseRecords,
    dayBookRecords,
    historyRecords,
    totalTransactionsCount:
      salaryRecords.length +
      staffLoanRecords.length +
      dayBookRecords.length +
      chequeRecords.length +
      expenseRecords.length,
  });
}

export function buildAllLinkedProfiles(data: LedgerDataset): LinkedEntityProfile[] {
  const profiles: LinkedEntityProfile[] = [];
  const coveredNames = new Set<string>();

  // 1. Staff Profiles (from staffList + any staff referenced in salary or staffLoans)
  const staffMap = new Map<string, StaffMember>();
  data.staffList.forEach((m) => staffMap.set(norm(m.employeeId), m));
  data.salary.forEach((s) => {
    const key = norm(s.employeeId);
    if (key && !staffMap.has(key)) {
      staffMap.set(key, {
        id: `auto-staff-${s.employeeId}`,
        employeeId: s.employeeId,
        employeeName: s.employeeName,
        designation: s.designation,
        dailyRate: s.dailyRate,
        defaultPaymentMode: s.paymentMode,
      });
    }
  });
  data.staffLoans.forEach((l) => {
    const key = norm(l.employeeId);
    if (key && !staffMap.has(key)) {
      staffMap.set(key, {
        id: `auto-staff-${l.employeeId}`,
        employeeId: l.employeeId,
        employeeName: l.employeeName,
        designation: 'Staff',
        dailyRate: 0,
        defaultPaymentMode: 'Cash',
      });
    }
  });

  staffMap.forEach((staff) => {
    const p = buildStaffLinkedProfile(staff, data);
    profiles.push(p);
    coveredNames.add(norm(staff.employeeName));
  });

  // 2. Customer Profiles (from CustomerMaster + Sales)
  const customerNames = new Map<
    string,
    { displayName: string; contactNo: string; code?: string; profileImageUrl?: string }
  >();
  (data.customers || []).forEach((c) => {
    const k = norm(c.name);
    if (!k) return;
    customerNames.set(k, {
      displayName: c.name.trim(),
      contactNo: c.mobileNumber || '',
      code: c.customerId || undefined,
      profileImageUrl: c.profileImageUrl,
    });
  });
  data.sales.forEach((s) => {
    const k = norm(s.customerName);
    if (!k) return;
    const prev = customerNames.get(k);
    customerNames.set(k, {
      displayName: prev?.displayName || s.customerName.trim(),
      contactNo: s.contactNo && s.contactNo !== 'N/A' ? s.contactNo : prev?.contactNo || '',
      code: prev?.code,
      profileImageUrl: prev?.profileImageUrl,
    });
  });

  customerNames.forEach((info, k) => {
    const salesRecords = data.sales.filter((s) => norm(s.customerName) === k);
    const dayBookRecords = data.dayBook.filter((d) => norm(d.partyName) === k);
    const chequeRecords = data.cheques.filter((c) => norm(c.partyName) === k);
    const historyRecords = data.history.filter((h) => norm(h.partyOrSubject) === k);

    const totalBilledOrEarned = salesRecords.reduce((sum, s) => sum + s.totalAmount, 0);
    const totalPaid = salesRecords.reduce((sum, s) => sum + s.amountPaid, 0);
    const outstandingBalance = salesRecords.reduce((sum, s) => sum + s.balanceDue, 0);
    const dayBookInflow = dayBookRecords.reduce((sum, d) => sum + d.cashIn + d.bankIn, 0);
    const dayBookOutflow = dayBookRecords.reduce((sum, d) => sum + d.cashOut + d.bankOut, 0);
    const pendingCheques = chequeRecords.filter((c) => c.status === 'Pending');

    profiles.push(
      enrichProfileAliases({
        key: `customer:${k}`,
        type: 'customer',
        displayName: info.displayName,
        codeOrId: info.code || info.contactNo || undefined,
        contactNo: info.contactNo || undefined,
        profileImageUrl: info.profileImageUrl,
        subtitle: info.contactNo ? `Customer · ${info.contactNo}` : 'Customer / Buyer',
        totalBilledOrEarned,
        totalPaid,
        outstandingBalance,
        loanIssued: 0,
        loanRepaid: 0,
        loanBalance: 0,
        totalDaysWorked: 0,
        totalBonus: 0,
        totalAdvanceDeductions: 0,
        totalLoanDeductions: 0,
        dayBookInflow,
        dayBookOutflow,
        pendingChequesCount: pendingCheques.length,
        pendingChequesAmount: pendingCheques.reduce((s, c) => s + c.amount, 0),
        totalExpensePaidTo: 0,
        salaryRecords: [],
        staffLoanRecords: [],
        salesRecords,
        purchaseRecords: [],
        loanRecords: [],
        chequeRecords,
        expenseRecords: [],
        dayBookRecords,
        historyRecords,
        totalTransactionsCount: salesRecords.length + dayBookRecords.length + chequeRecords.length,
      })
    );
    coveredNames.add(k);
  });

  // 3. Supplier Profiles (from SupplierMaster + Purchases)
  const supplierNames = new Map<
    string,
    { displayName: string; category: string; paymentMode: PaymentMode; code?: string; contactNo?: string }
  >();
  (data.suppliers || []).forEach((s) => {
    const k = norm(s.name);
    if (!k) return;
    supplierNames.set(k, {
      displayName: s.name.trim(),
      category: s.category || 'General Stock',
      paymentMode: s.defaultPaymentMode || 'Cash',
      code: s.supplierId || undefined,
      contactNo: s.mobileNumber || undefined,
    });
  });
  data.purchases.forEach((p) => {
    const k = norm(p.supplierName);
    if (!k) return;
    const prev = supplierNames.get(k);
    supplierNames.set(k, {
      displayName: prev?.displayName || p.supplierName.trim(),
      category: p.category || prev?.category || 'General Stock',
      paymentMode: p.paymentMode || prev?.paymentMode || 'Cash',
      code: prev?.code,
      contactNo: prev?.contactNo,
    });
  });

  supplierNames.forEach((info, k) => {
    const purchaseRecords = data.purchases.filter((p) => norm(p.supplierName) === k);
    const dayBookRecords = data.dayBook.filter((d) => norm(d.partyName) === k);
    const chequeRecords = data.cheques.filter((c) => norm(c.partyName) === k);
    const expenseRecords = data.expenses.filter((e) => norm(e.paidTo) === k);
    const historyRecords = data.history.filter((h) => norm(h.partyOrSubject) === k);

    const totalBilledOrEarned = purchaseRecords.reduce((sum, p) => sum + p.totalAmount, 0);
    const totalPaid = purchaseRecords.reduce((sum, p) => sum + p.amountPaid, 0);
    const outstandingBalance = purchaseRecords.reduce((sum, p) => sum + p.balanceDue, 0);
    const dayBookInflow = dayBookRecords.reduce((sum, d) => sum + d.cashIn + d.bankIn, 0);
    const dayBookOutflow = dayBookRecords.reduce((sum, d) => sum + d.cashOut + d.bankOut, 0);
    const pendingCheques = chequeRecords.filter((c) => c.status === 'Pending');
    const totalExpensePaidTo = expenseRecords.reduce((sum, e) => sum + e.amount, 0);

    profiles.push(
      enrichProfileAliases({
        key: `supplier:${k}`,
        type: 'supplier',
        displayName: info.displayName,
        category: info.category,
        defaultPaymentMode: info.paymentMode,
        subtitle: `Supplier · ${info.category}`,
        totalBilledOrEarned,
        totalPaid,
        outstandingBalance,
        loanIssued: 0,
        loanRepaid: 0,
        loanBalance: 0,
        totalDaysWorked: 0,
        totalBonus: 0,
        totalAdvanceDeductions: 0,
        totalLoanDeductions: 0,
        dayBookInflow,
        dayBookOutflow,
        pendingChequesCount: pendingCheques.length,
        pendingChequesAmount: pendingCheques.reduce((s, c) => s + c.amount, 0),
        totalExpensePaidTo,
        salaryRecords: [],
        staffLoanRecords: [],
        salesRecords: [],
        purchaseRecords,
        loanRecords: [],
        chequeRecords,
        expenseRecords,
        dayBookRecords,
        historyRecords,
        totalTransactionsCount:
          purchaseRecords.length +
          dayBookRecords.length +
          chequeRecords.length +
          expenseRecords.length,
      })
    );
    coveredNames.add(k);
  });

  // 4. Lender Profiles (from Loans & EMI)
  const lenderNames = new Map<string, { displayName: string; loanType: string }>();
  data.loans.forEach((l) => {
    const k = norm(l.lenderName);
    if (!k) return;
    lenderNames.set(k, { displayName: l.lenderName.trim(), loanType: l.loanType });
  });

  lenderNames.forEach((info, k) => {
    const loanRecords = data.loans.filter((l) => norm(l.lenderName) === k);
    const dayBookRecords = data.dayBook.filter((d) => norm(d.partyName) === k);
    const chequeRecords = data.cheques.filter((c) => norm(c.partyName) === k);
    const historyRecords = data.history.filter((h) => norm(h.partyOrSubject) === k);

    const totalBilledOrEarned = loanRecords.reduce((s, l) => s + l.principalAmount, 0);
    const totalPaid = loanRecords.reduce((s, l) => s + l.totalPaid, 0);
    const outstandingBalance = loanRecords.reduce((s, l) => s + l.remainingPrincipal, 0);
    const dayBookInflow = dayBookRecords.reduce((s, d) => s + d.cashIn + d.bankIn, 0);
    const dayBookOutflow = dayBookRecords.reduce((s, d) => s + d.cashOut + d.bankOut, 0);
    const pendingCheques = chequeRecords.filter((c) => c.status === 'Pending');

    profiles.push(
      enrichProfileAliases({
        key: `lender:${k}`,
        type: 'lender',
        displayName: info.displayName,
        subtitle: `Lender · ${info.loanType}`,
        totalBilledOrEarned,
        totalPaid,
        outstandingBalance,
        loanIssued: 0,
        loanRepaid: 0,
        loanBalance: 0,
        totalDaysWorked: 0,
        totalBonus: 0,
        totalAdvanceDeductions: 0,
        totalLoanDeductions: 0,
        dayBookInflow,
        dayBookOutflow,
        pendingChequesCount: pendingCheques.length,
        pendingChequesAmount: pendingCheques.reduce((s, c) => s + c.amount, 0),
        totalExpensePaidTo: 0,
        salaryRecords: [],
        staffLoanRecords: [],
        salesRecords: [],
        purchaseRecords: [],
        loanRecords,
        chequeRecords,
        expenseRecords: [],
        dayBookRecords,
        historyRecords,
        totalTransactionsCount: loanRecords.length + dayBookRecords.length + chequeRecords.length,
      })
    );
    coveredNames.add(k);
  });

  // 5. Other Parties (from Day Book, Expenses, Cheques not yet in Staff/Customer/Supplier/Lender)
  const otherPartyNames = new Map<string, string>();
  const registerOther = (raw?: string) => {
    const k = norm(raw);
    if (!k || coveredNames.has(k) || k === 'cash party' || k === 'general party') return;
    if (!otherPartyNames.has(k)) {
      otherPartyNames.set(k, (raw || '').trim());
    }
  };
  data.dayBook.forEach((d) => registerOther(d.partyName));
  data.cheques.forEach((c) => registerOther(c.partyName));
  data.expenses.forEach((e) => registerOther(e.paidTo));

  otherPartyNames.forEach((displayName, k) => {
    const dayBookRecords = data.dayBook.filter((d) => norm(d.partyName) === k);
    const chequeRecords = data.cheques.filter((c) => norm(c.partyName) === k);
    const expenseRecords = data.expenses.filter((e) => norm(e.paidTo) === k);
    const historyRecords = data.history.filter((h) => norm(h.partyOrSubject) === k);

    const dayBookInflow = dayBookRecords.reduce((s, d) => s + d.cashIn + d.bankIn, 0);
    const dayBookOutflow = dayBookRecords.reduce((s, d) => s + d.cashOut + d.bankOut, 0);
    const pendingCheques = chequeRecords.filter((c) => c.status === 'Pending');
    const totalExpensePaidTo = expenseRecords.reduce((s, e) => s + e.amount, 0);

    profiles.push(
      enrichProfileAliases({
        key: `party:${k}`,
        type: 'party',
        displayName,
        subtitle: 'General Party / Payee',
        totalBilledOrEarned: dayBookInflow,
        totalPaid: dayBookOutflow,
        outstandingBalance: dayBookInflow - dayBookOutflow,
        loanIssued: 0,
        loanRepaid: 0,
        loanBalance: 0,
        totalDaysWorked: 0,
        totalBonus: 0,
        totalAdvanceDeductions: 0,
        totalLoanDeductions: 0,
        dayBookInflow,
        dayBookOutflow,
        pendingChequesCount: pendingCheques.length,
        pendingChequesAmount: pendingCheques.reduce((s, c) => s + c.amount, 0),
        totalExpensePaidTo,
        salaryRecords: [],
        staffLoanRecords: [],
        salesRecords: [],
        purchaseRecords: [],
        loanRecords: [],
        chequeRecords,
        expenseRecords,
        dayBookRecords,
        historyRecords,
        totalTransactionsCount: dayBookRecords.length + chequeRecords.length + expenseRecords.length,
      })
    );
  });

  return profiles.sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export function findLinkedProfile(
  profiles: LinkedEntityProfile[],
  nameOrId: string,
  preferredType?: EntityType
): LinkedEntityProfile | null {
  const q = norm(nameOrId);
  if (!q) return null;
  if (preferredType) {
    const exact = profiles.find(
      (p) =>
        p.type === preferredType &&
        (norm(p.displayName) === q || norm(p.codeOrId) === q)
    );
    if (exact) return exact;
  }
  return (
    profiles.find((p) => norm(p.displayName) === q || norm(p.codeOrId) === q) || null
  );
}
