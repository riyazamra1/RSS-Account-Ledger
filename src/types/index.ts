export type SheetTab =
  | 'dashboard'
  | 'reports'
  | 'directory'
  | 'daybook'
  | 'sales'
  | 'purchases'
  | 'customers'
  | 'suppliers'
  | 'staff'
  | 'banks'
  | 'salary'
  | 'staff_loans'
  | 'loans'
  | 'cheques'
  | 'expenses'
  | 'budgeting'
  | 'history'
  | 'formulas';

export interface HistoryLogEntry {
  id: string;
  timestamp: string; // Formatted date & time (DD-MMM-YYYY, hh:mm:ss AM/PM)
  action:
    | 'ADD'
    | 'UPDATE'
    | 'DELETE'
    | 'STATUS_CHANGE'
    | 'EXPORT'
    | 'IMPORT'
    | 'PRINT'
    | 'LOGIN'
    | 'LOGOUT'
    | 'USER_CREATED'
    | 'RESET';
  module:
    | 'Day Book'
    | 'Sales'
    | 'Purchases'
    | 'Customers'
    | 'Suppliers'
    | 'Staff'
    | 'Staff Salary'
    | 'Staff Loans'
    | 'Loans'
    | 'Cheques'
    | 'Daily Expenses'
    | 'Budgeting'
    | 'Users'
    | 'Settings';
  referenceNo?: string;
  partyOrSubject: string;
  details: string;
  amount?: number;
  user: string;
}

export type PaymentMode = 'Cash' | 'Bank Transfer' | 'Cheque' | 'UPI / Online';

export const SRI_LANKA_BANKS = [
  'Bank of Ceylon (BOC)',
  "People's Bank",
  'Commercial Bank of Ceylon',
  'Hatton National Bank (HNB)',
  'Sampath Bank',
  'Seylan Bank',
  'National Development Bank (NDB)',
  'Nations Trust Bank (NTB)',
  'DFCC Bank',
  'Pan Asia Banking Corporation (PABC)',
  'Union Bank of Colombo',
  'Cargills Bank',
  'Amana Bank',
  'National Savings Bank (NSB)',
  'Regional Development Bank (RDB)',
  'Sanasa Development Bank (SDB)',
  'HDFC Bank of Sri Lanka',
  'State Mortgage & Investment Bank (SMIB)',
  'Standard Chartered Bank Sri Lanka',
  'HSBC Sri Lanka',
  'Citibank Sri Lanka',
  'Public Bank Berhad',
  'MCB Bank Sri Lanka',
  'Habib Bank Sri Lanka',
  'Indian Bank',
  'Indian Overseas Bank',
  'State Bank of India (SBI)',
  'Bank of China (Colombo)',
] as const;

export interface CustomerMaster {
  id: string;
  customerId: string;
  name: string;
  mobileNumber: string;
  address?: string;
  email?: string;
  notes?: string;
  profileImageUrl?: string;
}

export interface SupplierMaster {
  id: string;
  supplierId: string;
  name: string;
  mobileNumber: string;
  category?: string;
  address?: string;
  defaultPaymentMode?: PaymentMode;
  notes?: string;
}

export interface BankMaster {
  id: string;
  accountName: string;
  bankName: string; // From SRI_LANKA_BANKS
  accountNumber: string;
  branch: string;
  accountType: 'Current' | 'Savings' | 'Fixed Deposit' | 'Overdraft';
  openingBalance: number;
  includeInMainBalance?: boolean;
  logoUrl?: string;
  notes?: string;
}

export interface DayBookEntry {
  id: string;
  date: string;
  voucherNo: string;
  particulars: string;
  partyName: string;
  accountType:
    | 'Sales'
    | 'Purchase'
    | 'Expense'
    | 'Salary'
    | 'Loan'
    | 'Customer Receipt'
    | 'Vendor Payment'
    | 'Contra (Cash/Bank)'
    | 'Capital/Misc';
  cashIn: number;
  cashOut: number;
  bankIn: number;
  bankOut: number;
  /** Selected bank account; optional for compatibility with older entries. */
  bankAccountId?: string;
  bankAccountName?: string;
  paymentMode?: PaymentMode;
  /** Direction of the transaction; used to classify cheque receipts vs issued cheques. */
  paymentDirection?: 'In' | 'Out';
  chequeDetails?: ChequePaymentDetails;
  remarks: string;
  transactionDetails?: string;
}

export interface ChequePaymentDetails { chequeNo: string; bankName: string; branch: string; chequeDate: string; partyName: string; partyType?: 'Party' | 'Own Account'; amount?: number; bankAccountId?: string; sourceChequeId?: string; usedForParty?: string; }

export interface SalesEntry {
  id: string;
  invoiceNo: string;
  date: string;
  customerName: string;
  contactNo: string;
  itemsDescription: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  taxPercent: number; // e.g. 5% or 0%
  taxAmount: number;
  totalAmount: number; // Subtotal + TaxAmount
  amountPaid: number;
  paymentMode?: PaymentMode;
  bankAccountId?: string;
  chequeDetails?: ChequePaymentDetails;
  balanceDue: number; // TotalAmount - AmountPaid
  paymentStatus: 'Paid' | 'Partial' | 'Unpaid';
  dueDate: string;
}

export interface PurchaseEntry {
  id: string;
  billNo: string;
  date: string;
  supplierName: string;
  category: string;
  itemsDescription: string;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number; // TotalAmount - AmountPaid
  paymentStatus: 'Paid' | 'Partial' | 'Unpaid';
  dueDate: string;
  paymentMode: PaymentMode;
  bankAccountId?: string;
  chequeDetails?: ChequePaymentDetails;
}

export interface StaffMember {
  id: string;
  employeeId: string;
  employeeName: string;
  mobileNumber?: string;
  designation: string;
  dailyRate: number;
  defaultPaymentMode: PaymentMode;
}

export interface StaffSalaryEntry {
  id: string;
  employeeId: string;
  employeeName: string;
  designation: string;
  monthYear: string; // e.g. "2026-11-27" or "Nov 2026"
  dailyRate: number; // Daily wage / rate
  attendanceDays: number; // Days worked (default 1)
  baseSalary: number; // dailyRate * attendanceDays
  overtimeBonus: number;
  advanceDeductions: number;
  loanDeductions: number; // Loan deduction amount
  netPayable: number; // (dailyRate * attendanceDays) + overtimeBonus - advanceDeductions - loanDeductions
  paymentStatus: 'Paid' | 'Pending' | 'Partial';
  paymentDate: string;
  paymentMode: PaymentMode;
  bankAccountId?: string;
  chequeDetails?: ChequePaymentDetails;
}

export interface StaffLoanEntry {
  id: string;
  loanId: string;
  employeeId: string;
  employeeName: string;
  loanAmount: number;
  totalRepaid: number;
  balanceRemaining: number;
  date: string;
  notes: string;
  status: 'Active' | 'Settled';
}

export interface LoanEntry {
  id: string;
  loanNo: string;
  lenderName: string;
  loanType:
    | 'Business Term Loan'
    | 'Vehicle Delivery Van Loan'
    | 'Working Capital / OD'
    | 'Personal / Partner Advance';
  principalAmount: number;
  /** Actual amount received from the lender; may be lower than the sanctioned principal. */
  amountReceived?: number;
  interestRateAnnual: number; // e.g. 9.5%
  tenureMonths: number;
  monthlyEMI: number;
  totalPaid: number;
  remainingPrincipal: number;
  /** How the sanctioned loan funds were received. */
  disbursementPaymentMode?: PaymentMode;
  disbursementBankAccountId?: string;
  disbursementChequeDetails?: ChequePaymentDetails;
  startDate: string;
  nextDueDate: string;
  status: 'Active' | 'Closed' | 'Overdue';
}

export interface ChequeEntry {
  id: string;
  chequeNo: string;
  bankName: string;
  branch?: string;
  bankAccountId?: string;
  sourceReference?: string;
  usedForPayment?: boolean;
  usedForParty?: string;
  usedForReference?: string;
  partyName: string;
  partyType?: 'Party' | 'Own Account';
  type: 'Received' | 'Issued';
  issueDate: string;
  dueDate: string;
  amount: number;
  status: 'Pending' | 'Cleared' | 'Bounced' | 'Cancelled';
  clearingDate?: string;
  bouncedDate?: string;
  bounceReasonCategory?: string;
  bounceReason?: string;
  bounceResolutionStatus?: 'Bounced' | 'Resolved';
  resolvedDate?: string;
  notes: string;
}

export const EXPENSE_CATEGORIES = [
  'Fuel & Transportation',
  'Vehicle Maintenance',
  'Packaging & Dispatch',
  'Rent & Utilities',
  'Staff Tea & Refreshments',
  'Office Stationery & Printing',
  'Taxes & Regulatory',
  'Miscellaneous',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export type ExpenseBudgets = Record<ExpenseCategory, number>;

export interface DailyExpenseEntry {
  id: string;
  date: string;
  voucherNo: string;
  category: ExpenseCategory;
  description: string;
  paidTo: string;
  amount: number;
  paymentMode: PaymentMode;
  bankAccountId?: string;
  chequeDetails?: ChequePaymentDetails;
  approvedBy: string;
}

export const COMPANY_CATEGORIES = [
  'Food Products',
  'Grocery / Retail',
  'Restaurant / Food Service',
  'Agriculture / Farming',
  'Manufacturing',
  'Construction / Hardware',
  'Electronics / IT',
  'Clothing / Textiles',
  'Pharmacy / Healthcare',
  'Automotive / Vehicle Parts',
  'Wholesale / Distribution',
  'Professional Services',
  'General Trading',
  'Other',
] as const;

export type CompanyCategory = (typeof COMPANY_CATEGORIES)[number];

export interface CompanyProfile {
  category?: CompanyCategory | string;
  name: string;
  tagline: string;
  taxId: string; // GSTIN / Tax ID
  address: string;
  phone: string;
  email: string;
  openingCash: number;
  openingBank: number;
  chequeNumberPrefix?: string;
  currencySymbol: string;
  logoDataUrl?: string;
}
