export type SheetTab =
  | 'dashboard'
  | 'reports'
  | 'directory'
  | 'daybook'
  | 'sales'
  | 'purchases'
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
    | 'USER_CREATED'
    | 'RESET';
  module:
    | 'Day Book'
    | 'Sales'
    | 'Purchases'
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
  remarks: string;
}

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
}

export interface StaffMember {
  id: string;
  employeeId: string;
  employeeName: string;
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
  interestRateAnnual: number; // e.g. 9.5%
  tenureMonths: number;
  monthlyEMI: number;
  totalPaid: number;
  remainingPrincipal: number;
  startDate: string;
  nextDueDate: string;
  status: 'Active' | 'Closed' | 'Overdue';
}

export interface ChequeEntry {
  id: string;
  chequeNo: string;
  bankName: string;
  partyName: string;
  type: 'Received' | 'Issued';
  issueDate: string;
  dueDate: string;
  amount: number;
  status: 'Pending' | 'Cleared' | 'Bounced' | 'Cancelled';
  clearingDate?: string;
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
  approvedBy: string;
}

export interface CompanyProfile {
  name: string;
  tagline: string;
  taxId: string; // GSTIN / Tax ID
  address: string;
  phone: string;
  email: string;
  openingCash: number;
  openingBank: number;
  currencySymbol: string;
}
