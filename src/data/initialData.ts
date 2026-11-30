import {
  CompanyProfile,
  DayBookEntry,
  SalesEntry,
  PurchaseEntry,
  StaffMember,
  StaffSalaryEntry,
  LoanEntry,
  ChequeEntry,
  DailyExpenseEntry,
  ExpenseBudgets,
  HistoryLogEntry,
} from '../types';

export const initialCompanyProfile: CompanyProfile = {
  name: 'RSS Account Ledger',
  tagline: 'Offline Accounting, Day Book & Financial Suite',
  taxId: '',
  address: '',
  phone: '',
  email: '',
  openingCash: 0,
  openingBank: 0,
  currencySymbol: 'Rs.',
};

export const initialDayBookEntries: DayBookEntry[] = [];

export const initialSalesEntries: SalesEntry[] = [];

export const initialPurchaseEntries: PurchaseEntry[] = [];

export const initialStaffList: StaffMember[] = [];

export const initialStaffSalaryEntries: StaffSalaryEntry[] = [];

export const initialLoanEntries: LoanEntry[] = [];

export const initialChequeEntries: ChequeEntry[] = [];

export const initialDailyExpenses: DailyExpenseEntry[] = [];

export const initialExpenseBudgets: ExpenseBudgets = {
  'Fuel & Transportation': 0,
  'Vehicle Maintenance': 0,
  'Packaging & Dispatch': 0,
  'Rent & Utilities': 0,
  'Staff Tea & Refreshments': 0,
  'Office Stationery & Printing': 0,
  'Taxes & Regulatory': 0,
  'Miscellaneous': 0,
};

export const initialHistoryEntries: HistoryLogEntry[] = [];
