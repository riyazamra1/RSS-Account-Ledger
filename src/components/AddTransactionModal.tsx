import React, { useState, useEffect, useMemo } from 'react';
import {
  SheetTab,
  DayBookEntry,
  SalesEntry,
  PurchaseEntry,
  StaffMember,
  StaffSalaryEntry,
  StaffLoanEntry,
  LoanEntry,
  ChequeEntry,
  DailyExpenseEntry,
  ExpenseCategory,
  PaymentMode,
  CustomerMaster,
  SupplierMaster,
  BankMaster,
  SRI_LANKA_BANKS,
} from '../types';
import type { LinkedEntityProfile } from '../utils/entityLinkUtils';
import { X, Link2 } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { SUPPLIER_CATEGORIES_BY_COMPANY } from './SuppliersView';

interface AddTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: SheetTab;
  staffList: StaffMember[];
  customers?: CustomerMaster[];
  suppliers?: SupplierMaster[];
  banks?: BankMaster[];
  cheques?: ChequeEntry[];
  preselectedStaffId?: string;
  preselectedExpenseCategory?: ExpenseCategory;
  editingRecord?: {
    type: 'daybook' | 'sales' | 'purchases' | 'salary' | 'loans' | 'cheques' | 'expenses';
    data: any;
  } | null;
  onAddStaffMember: (member: StaffMember) => void;
  onAddDayBook: (entry: DayBookEntry) => void;
  onAddSales: (entry: SalesEntry) => void;
  onAddPurchase: (entry: PurchaseEntry) => void;
  onAddSalary: (entry: StaffSalaryEntry) => void;
  onAddLoan: (entry: LoanEntry) => void;
  onAddCheque: (entry: ChequeEntry) => void;
  onAddExpense: (entry: DailyExpenseEntry) => void;
  onUpdateDayBook?: (entry: DayBookEntry) => void;
  onUpdateSales?: (entry: SalesEntry) => void;
  onUpdatePurchase?: (entry: PurchaseEntry) => void;
  onUpdateSalary?: (entry: StaffSalaryEntry) => void;
  onUpdateLoan?: (entry: LoanEntry) => void;
  onUpdateCheque?: (entry: ChequeEntry) => void;
  onUpdateExpense?: (entry: DailyExpenseEntry) => void;
  currency: string;
  staffLoans?: StaffLoanEntry[];
  salary?: StaffSalaryEntry[];
  linkedProfiles?: LinkedEntityProfile[];
  currentUserName?: string;
  chequeNumberPrefix?: string;
  companyCategory?: string;
}

const VALID_FORM_TABS: Array<SheetTab | 'income'> = [
  'daybook',
  'income',
  'sales',
  'purchases',
  'salary',
  'loans',
  'cheques',
  'expenses',
];

export const AddTransactionModal: React.FC<AddTransactionModalProps> = ({
  isOpen,
  onClose,
  defaultTab = 'daybook',
  staffList,
  customers = [],
  suppliers = [],
  banks = [],
  cheques = [],
  preselectedStaffId,
  preselectedExpenseCategory,
  editingRecord = null,
  onAddStaffMember,
  onAddDayBook,
  onAddSales,
  onAddPurchase,
  onAddSalary,
  onAddLoan,
  onAddCheque,
  onAddExpense,
  onUpdateDayBook,
  onUpdateSales,
  onUpdatePurchase,
  onUpdateSalary,
  onUpdateLoan,
  onUpdateCheque,
  onUpdateExpense,
  currency,
  staffLoans = [],
  salary = [],
  linkedProfiles = [],
  currentUserName,
  chequeNumberPrefix = 'CHQ-',
  companyCategory = 'General Trading',
}) => {
  const categoryOptions = SUPPLIER_CATEGORIES_BY_COMPANY[companyCategory] || SUPPLIER_CATEGORIES_BY_COMPANY['General Trading'];
  const resolveFormTab = (tab: SheetTab): SheetTab => {
    if (tab === 'budgeting') return 'expenses';
    return VALID_FORM_TABS.includes(tab) ? tab : 'daybook';
  };

  const [activeTab, setActiveTab] = useState<SheetTab | 'income'>(() => resolveFormTab(defaultTab));

  // Common date default
  const todayStr = new Date().toISOString().slice(0, 10);

  // Combined Bank Options (Sri Lanka Banks + Custom Bank Accounts)
  const allBankOptions = useMemo(() => {
    const customNames = banks
      .map((b) => (b.accountName ? `${b.bankName} (${b.accountName})` : b.bankName))
      .filter(Boolean);
    const rawNames = banks.map((b) => b.bankName).filter(Boolean);
    return Array.from(new Set([...customNames, ...rawNames, ...SRI_LANKA_BANKS]));
  }, [banks]);

  // 1. Day Book State
  const [dbDate, setDbDate] = useState(todayStr);
  const [dbVoucher, setDbVoucher] = useState(`VR-${Math.floor(2600 + Math.random() * 400)}`);
  const [dbParticulars, setDbParticulars] = useState('');
  const [dbParty, setDbParty] = useState('');
  const [dbCustomPartyMode, setDbCustomPartyMode] = useState(false);
  const [dbType, setDbType] = useState<DayBookEntry['accountType']>('Sales');
  const [dbCashIn, setDbCashIn] = useState(0);
  const [dbCashOut, setDbCashOut] = useState(0);
  const [dbBankIn, setDbBankIn] = useState(0);
  const [dbBankOut, setDbBankOut] = useState(0);
  const [dbBankAccountId, setDbBankAccountId] = useState('');
  const [dbDirection, setDbDirection] = useState<'In' | 'Out'>('In');
  const [dbAmount, setDbAmount] = useState(0);
  const [dbRemarks, setDbRemarks] = useState('');

  // Dedicated Income tab: income is posted to the Day Book as cash/bank inflow.
  const [incomeDate, setIncomeDate] = useState(todayStr);
  const [incomeVoucher, setIncomeVoucher] = useState(`INC-${Math.floor(1000 + Math.random() * 9000)}`);
  const [incomeCategory, setIncomeCategory] = useState('Other Income');
  const [incomeDescription, setIncomeDescription] = useState('');
  const [incomeReceivedFrom, setIncomeReceivedFrom] = useState('');
  const [incomeMode, setIncomeMode] = useState<PaymentMode>('Cash');
  const [incomeAmount, setIncomeAmount] = useState(0);
  const [incomeBankAccountId, setIncomeBankAccountId] = useState('');
  const [incomeRemarks, setIncomeRemarks] = useState('');
  const [sharedPaymentMode, setSharedPaymentMode] = useState<PaymentMode>('Cash');
  const [paymentBankAccountId, setPaymentBankAccountId] = useState('');
  const [paymentChequeNo, setPaymentChequeNo] = useState('');
  const [paymentChequeBank, setPaymentChequeBank] = useState<string>(SRI_LANKA_BANKS[0]);
  const [paymentChequeBranch, setPaymentChequeBranch] = useState('');
  const [paymentChequeDate, setPaymentChequeDate] = useState(todayStr);
  const [paymentChequePartyType, setPaymentChequePartyType] = useState<'Party' | 'Own Account'>('Party');
  const [paymentPartyChequeId, setPaymentPartyChequeId] = useState('');
  const availablePartyCheques = useMemo(() => cheques.filter((cheque) => cheque.type === 'Received' && cheque.status === 'Pending' && cheque.partyType !== 'Own Account' && !cheque.usedForPayment), [cheques]);
  const selectedPartyCheque = availablePartyCheques.find((cheque) => cheque.id === paymentPartyChequeId);
  const isOutgoingChequeTab = ['purchases', 'salary', 'expenses'].includes(activeTab) || (activeTab === 'daybook' && dbDirection === 'Out');

  // If bank accounts load after the entry modal opens, select the first available account.
  useEffect(() => {
    if (!isOpen || activeTab !== 'daybook') return;
    if (banks.length === 0) {
      setDbBankAccountId('');
      return;
    }
    if (!editingRecord || editingRecord.type !== 'daybook') {
      if (!banks.some((bank) => bank.id === dbBankAccountId)) {
        setDbBankAccountId(banks[0].id);
      }
    }
  }, [banks, isOpen, activeTab, editingRecord, dbBankAccountId]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'income' || incomeMode !== 'Bank Transfer' || banks.length === 0) return;
    if (!banks.some((bank) => bank.id === incomeBankAccountId)) setIncomeBankAccountId(banks[0].id);
  }, [banks, isOpen, activeTab, incomeMode, incomeBankAccountId]);

  // 2. Sales State
  const [slInvoice, setSlInvoice] = useState(`INV-${Math.floor(4100 + Math.random() * 400)}`);
  const [slDate, setSlDate] = useState(todayStr);
  const [slCustomer, setSlCustomer] = useState('');
  const [slCustomCustomerMode, setSlCustomCustomerMode] = useState(false);
  const [slContact, setSlContact] = useState('');
  const [slItems, setSlItems] = useState('');
  const [slQty, setSlQty] = useState(1);
  const [slUnitPrice, setSlUnitPrice] = useState(0);
  const [slTaxPercent, setSlTaxPercent] = useState(0);
  const [slAmountPaid, setSlAmountPaid] = useState(0);
  const [slDueDate, setSlDueDate] = useState(todayStr);

  // 3. Purchase State
  const [purBill, setPurBill] = useState(`PO-${Math.floor(8820 + Math.random() * 200)}`);
  const [purDate, setPurDate] = useState(todayStr);
  const [purSupplier, setPurSupplier] = useState('');
  const [purCustomSupplierMode, setPurCustomSupplierMode] = useState(false);
  const [purCategory, setPurCategory] = useState(categoryOptions[0] || 'General Supplies');
  const [purItems, setPurItems] = useState('');
  const [purTotal, setPurTotal] = useState(0);
  const [purPaid, setPurPaid] = useState(0);
  const [purDueDate, setPurDueDate] = useState(todayStr);
  const [purMode, setPurMode] = useState<PaymentMode>('Cash');

  // 4. Staff Salary State (Daily-based with Staff List)
  const [selectedStaffKey, setSelectedStaffKey] = useState<string>(
    staffList[0]?.employeeId || '__NEW__'
  );
  const [saveNewStaffToRoster, setSaveNewStaffToRoster] = useState<boolean>(true);
  const [empId, setEmpId] = useState(staffList[0]?.employeeId || 'EMP-01');
  const [empName, setEmpName] = useState(staffList[0]?.employeeName || '');
  const [empDesignation, setEmpDesignation] = useState(
    staffList[0]?.designation || 'Route Sales Rep'
  );
  const [empPeriod, setEmpPeriod] = useState(todayStr);
  const [empDailyRate, setEmpDailyRate] = useState(staffList[0]?.dailyRate || 0);
  const [empDays, setEmpDays] = useState(1);
  const [empBonus, setEmpBonus] = useState(0);
  const [empDeduction, setEmpDeduction] = useState(0);
  const [empLoanDeductions, setEmpLoanDeductions] = useState(0);
  const [empStatus, setEmpStatus] = useState<'Paid' | 'Pending'>('Paid');
  const [empPaidDate, setEmpPaidDate] = useState(todayStr);
  const [empMode, setEmpMode] = useState<PaymentMode>('Cash');

  // 5. Loan State
  const [loanNo, setLoanNo] = useState(`LN-${Math.floor(1000 + Math.random() * 9000)}`);
  const [loanLender, setLoanLender] = useState<string>(SRI_LANKA_BANKS[0]);
  const [loanType, setLoanType] = useState<LoanEntry['loanType']>('Business Term Loan');
  const [loanPrincipal, setLoanPrincipal] = useState(0);
  const [loanRate, setLoanRate] = useState(0);
  const [loanTenure, setLoanTenure] = useState(12);
  const [loanEMI, setLoanEMI] = useState(0);
  const [loanStartDate, setLoanStartDate] = useState(todayStr);
  const [loanNextDue, setLoanNextDue] = useState(todayStr);

  // 6. Cheque State
  const [chqNo, setChqNo] = useState(`${chequeNumberPrefix}${Math.floor(100000 + Math.random() * 900000)}`);
  useEffect(() => {
    if (!editingRecord || editingRecord.type !== 'cheques') {
      setChqNo(`${chequeNumberPrefix}${Math.floor(100000 + Math.random() * 900000)}`);
    }
  }, [chequeNumberPrefix]);
  const [chqBank, setChqBank] = useState<string>(SRI_LANKA_BANKS[0]);
  const [chqParty, setChqParty] = useState('');
  const [chqCustomPartyMode, setChqCustomPartyMode] = useState(false);
  const [chqType, setChqType] = useState<'Received' | 'Issued'>('Received');
  const [chqIssueDate, setChqIssueDate] = useState(todayStr);
  const [chqDueDate, setChqDueDate] = useState(todayStr);
  const [chqAmount, setChqAmount] = useState(0);
  const [chqStatus, setChqStatus] = useState<ChequeEntry['status']>('Pending');
  const [chqNotes, setChqNotes] = useState('');

  // 7. Expense State
  const [expVoucher, setExpVoucher] = useState(`EXP-${Math.floor(101 + Math.random() * 899)}`);
  const [expDate, setExpDate] = useState(todayStr);
  const [expCategory, setExpCategory] =
    useState<DailyExpenseEntry['category']>('Fuel & Transportation');
  const [expDesc, setExpDesc] = useState('');
  const [expPayee, setExpPayee] = useState('');
  const [expAmount, setExpAmount] = useState(0);
  const [expMode, setExpMode] = useState<PaymentMode>('Cash');
  const [expApproved, setExpApproved] = useState(currentUserName || 'RSS Admin');

  const customerProfiles = useMemo(
    () => linkedProfiles.filter((p) => p.type === 'customer'),
    [linkedProfiles]
  );
  const supplierProfiles = useMemo(
    () => linkedProfiles.filter((p) => p.type === 'supplier'),
    [linkedProfiles]
  );

  // Combined Customer List (from Customer Master + Linked Customer Profiles)
  const unifiedCustomers = useMemo(() => {
    const map = new Map<string, { name: string; code?: string; contact?: string }>();
    customers.forEach((c) => {
      if (c.name?.trim()) {
        map.set(c.name.trim().toLowerCase(), {
          name: c.name.trim(),
          code: c.customerId,
          contact: c.mobileNumber,
        });
      }
    });
    customerProfiles.forEach((p) => {
      const k = p.name.trim().toLowerCase();
      if (!map.has(k)) {
        map.set(k, { name: p.name.trim(), code: p.code, contact: p.contact });
      }
    });
    return Array.from(map.values());
  }, [customers, customerProfiles]);

  // Combined Supplier List (from Supplier Master + Linked Supplier Profiles)
  const unifiedSuppliers = useMemo(() => {
    const map = new Map<string, { name: string; code?: string; category?: string }>();
    suppliers.forEach((s) => {
      if (s.name?.trim()) {
        map.set(s.name.trim().toLowerCase(), {
          name: s.name.trim(),
          code: s.supplierId,
          category: s.category,
        });
      }
    });
    supplierProfiles.forEach((p) => {
      const k = p.name.trim().toLowerCase();
      if (!map.has(k)) {
        map.set(k, { name: p.name.trim(), code: p.code, category: p.category });
      }
    });
    return Array.from(map.values());
  }, [suppliers, supplierProfiles]);

  const matchedCustomerProfile = useMemo(() => {
    const q = slCustomer.trim().toLowerCase();
    if (!q) return null;
    return customerProfiles.find((p) => p.name.trim().toLowerCase() === q) || null;
  }, [slCustomer, customerProfiles]);

  const matchedSupplierProfile = useMemo(() => {
    const q = purSupplier.trim().toLowerCase();
    if (!q) return null;
    return supplierProfiles.find((p) => p.name.trim().toLowerCase() === q) || null;
  }, [purSupplier, supplierProfiles]);

  const matchedDayBookParty = useMemo(() => {
    const q = dbParty.trim().toLowerCase();
    if (!q) return null;
    return linkedProfiles.find((p) => p.name.trim().toLowerCase() === q) || null;
  }, [dbParty, linkedProfiles]);

  const selectedStaffStats = useMemo(() => {
    const idNorm = empId.trim().toLowerCase();
    const nameNorm = empName.trim().toLowerCase();
    const matchStaff = (id: string, name: string) =>
      (idNorm && id.trim().toLowerCase() === idNorm) ||
      (nameNorm && name.trim().toLowerCase() === nameNorm);

    const loansForStaff = staffLoans.filter((l) => matchStaff(l.employeeId, l.employeeName));
    const activeLoanBalance = loansForStaff.reduce(
      (sum, l) => sum + Math.max(0, l.balanceRemaining),
      0
    );
    const totalLoanIssued = loansForStaff.reduce((sum, l) => sum + l.loanAmount, 0);
    const totalLoanRepaid = loansForStaff.reduce((sum, l) => sum + l.totalRepaid, 0);

    const salaryForStaff = salary.filter((s) => matchStaff(s.employeeId, s.employeeName));
    const totalSalaryPaid = salaryForStaff
      .filter((s) => s.paymentStatus === 'Paid')
      .reduce((sum, s) => sum + s.netPayable, 0);
    const totalSalaryPending = salaryForStaff
      .filter((s) => s.paymentStatus === 'Pending')
      .reduce((sum, s) => sum + s.netPayable, 0);

    return {
      activeLoanBalance,
      totalLoanIssued,
      totalLoanRepaid,
      activeLoanCount: loansForStaff.filter((l) => l.balanceRemaining > 0).length,
      totalSalaryPaid,
      totalSalaryPending,
      salaryCount: salaryForStaff.length,
    };
  }, [empId, empName, staffLoans, salary]);

  const applyStaffSelection = (key: string) => {
    setSelectedStaffKey(key);
    setEmpLoanDeductions(0);
    if (key === '__NEW__') {
      const nextNum = String(staffList.length + 1).padStart(2, '0');
      setEmpId(`EMP-${nextNum}`);
      setEmpName('');
      setEmpDesignation('Route Sales Rep');
      setEmpDailyRate(0);
      setEmpMode('Cash');
    } else {
      const found = staffList.find((m) => m.employeeId === key);
      if (found) {
        setEmpId(found.employeeId);
        setEmpName(found.employeeName);
        setEmpDesignation(found.designation);
        setEmpDailyRate(found.dailyRate);
        setEmpMode(found.defaultPaymentMode || 'Cash');
      }
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (editingRecord) {
        setActiveTab(editingRecord.type);
        const d = editingRecord.data;
        setSharedPaymentMode(d.paymentMode || (Number(d.bankIn) > 0 || Number(d.bankOut) > 0 ? 'Bank Transfer' : 'Cash'));
        setPaymentBankAccountId(d.bankAccountId || d.chequeDetails?.bankAccountId || '');
        setPaymentChequeNo(d.chequeDetails?.chequeNo || '');
        setPaymentChequeBank(d.chequeDetails?.bankName || SRI_LANKA_BANKS[0]);
        setPaymentChequeBranch(d.chequeDetails?.branch || '');
        setPaymentChequeDate(d.chequeDetails?.chequeDate || todayStr);
        setPaymentChequePartyType(d.chequeDetails?.partyType || (d.chequeDetails?.partyName?.trim().toLowerCase() === 'own account' ? 'Own Account' : 'Party'));
        setPaymentPartyChequeId(d.chequeDetails?.sourceChequeId || '');
        if (editingRecord.type === 'daybook') {
          setDbDate(d.date || todayStr);
          setDbVoucher(d.voucherNo || '');
          setDbParticulars(d.particulars || '');
          setDbParty(d.partyName || '');
          setDbCustomPartyMode(false);
          setDbType(d.accountType || 'Sales');
          setDbCashIn(d.cashIn || 0);
          setDbCashOut(d.cashOut || 0);
          setDbBankIn(d.bankIn || 0);
          setDbBankOut(d.bankOut || 0);
          setDbDirection((Number(d.cashOut) > 0 || Number(d.bankOut) > 0) ? 'Out' : 'In');
          setDbAmount(Number(d.cashIn || d.cashOut || d.bankIn || d.bankOut) || 0);
          setDbBankAccountId(d.bankAccountId || '');
          setDbRemarks(d.remarks || '');
        } else if (editingRecord.type === 'sales') {
          setSlInvoice(d.invoiceNo || '');
          setSlDate(d.date || todayStr);
          setSlCustomer(d.customerName || '');
          setSlCustomCustomerMode(false);
          setSlContact(d.contactNo || '');
          setSlItems(d.itemsDescription || '');
          setSlQty(d.quantity || 1);
          setSlUnitPrice(d.unitPrice || 0);
          setSlTaxPercent(d.taxPercent || 0);
          setSlAmountPaid(d.amountPaid || 0);
          setSlDueDate(d.dueDate || todayStr);
        } else if (editingRecord.type === 'purchases') {
          setPurBill(d.billNo || '');
          setPurDate(d.date || todayStr);
          setPurSupplier(d.supplierName || '');
          setPurCustomSupplierMode(false);
          setPurCategory(d.category || categoryOptions[0] || 'General Supplies');
          setPurItems(d.itemsDescription || '');
          setPurTotal(d.totalAmount || 0);
          setPurPaid(d.amountPaid || 0);
          setPurDueDate(d.dueDate || todayStr);
          setPurMode(d.paymentMode || 'Cash');
        } else if (editingRecord.type === 'salary') {
          const found = staffList.find((m) => m.employeeId === d.employeeId);
          setSelectedStaffKey(found ? found.employeeId : '__NEW__');
          setEmpId(d.employeeId || '');
          setEmpName(d.employeeName || '');
          setEmpDesignation(d.designation || '');
          setEmpPeriod(d.monthYear || todayStr);
          setEmpDailyRate(d.dailyRate || 0);
          setEmpDays(d.attendanceDays || 1);
          setEmpBonus(d.overtimeBonus || 0);
          setEmpDeduction(d.advanceDeductions || 0);
          setEmpLoanDeductions(d.loanDeductions || 0);
          setEmpStatus(d.paymentStatus || 'Paid');
          setEmpPaidDate(d.paymentDate || todayStr);
          setEmpMode(d.paymentMode || 'Cash');
        } else if (editingRecord.type === 'loans') {
          setLoanNo(d.loanNo || '');
          setLoanLender(d.lenderName || SRI_LANKA_BANKS[0]);
          setLoanType(d.loanType || 'Business Term Loan');
          setLoanPrincipal(d.principalAmount || 0);
          setLoanRate(d.interestRateAnnual || 0);
          setLoanTenure(d.tenureMonths || 12);
          setLoanEMI(d.monthlyEMI || 0);
          setLoanStartDate(d.startDate || todayStr);
          setLoanNextDue(d.nextDueDate || todayStr);
        } else if (editingRecord.type === 'cheques') {
          setChqNo(d.chequeNo || '');
          setChqBank(d.bankName || SRI_LANKA_BANKS[0]);
          setChqParty(d.partyName || '');
          setChqCustomPartyMode(false);
          setChqType(d.type || 'Received');
          setChqIssueDate(d.issueDate || todayStr);
          setChqDueDate(d.dueDate || todayStr);
          setChqAmount(d.amount || 0);
          setChqStatus(d.status || 'Pending');
          setChqNotes(d.notes || '');
        } else if (editingRecord.type === 'expenses') {
          setExpVoucher(d.voucherNo || '');
          setExpDate(d.date || todayStr);
          setExpCategory(d.category || 'Fuel & Transportation');
          setExpDesc(d.description || '');
          setExpPayee(d.paidTo || '');
          setExpAmount(d.amount || 0);
          setExpMode(d.paymentMode || 'Cash');
          setExpApproved(d.approvedBy || currentUserName || 'RSS Admin');
        }
        return;
      }

      setActiveTab(resolveFormTab(defaultTab));
      setSharedPaymentMode('Cash'); setPaymentBankAccountId(banks[0]?.id || '');
      setPaymentChequeNo(''); setPaymentChequeBank(SRI_LANKA_BANKS[0]); setPaymentChequeBranch('');
      setPaymentChequeDate(todayStr); setPaymentChequePartyType('Party'); setPaymentPartyChequeId('');
      setDbCustomPartyMode(false);
      setDbBankAccountId(banks[0]?.id || '');
      setSlCustomCustomerMode(false);
      setPurCustomSupplierMode(false);
      setChqCustomPartyMode(false);
      setPurCategory(categoryOptions[0] || 'General Supplies');
      setPurMode('Cash');
      setEmpMode('Cash');
      setExpMode('Cash');
      setExpApproved(currentUserName || 'RSS Admin');
      setChqBank(allBankOptions[0] || SRI_LANKA_BANKS[0]);
      setChqAmount(0);
      setExpAmount(0);
      setPurTotal(0);
      setPurPaid(0);
      setSlUnitPrice(0);
      setSlAmountPaid(0);
      setLoanPrincipal(0);
      setLoanEMI(0);
      if (defaultTab === 'salary') {
        if (preselectedStaffId) {
          applyStaffSelection(preselectedStaffId);
        } else if (staffList.length > 0 && selectedStaffKey !== '__NEW__') {
          const existing = staffList.find((m) => m.employeeId === selectedStaffKey);
          applyStaffSelection(existing ? existing.employeeId : staffList[0].employeeId);
        } else if (staffList.length === 0) {
          applyStaffSelection('__NEW__');
        }
        setEmpDays(1);
        setEmpBonus(0);
        setEmpDeduction(0);
        setEmpLoanDeductions(0);
        setEmpPeriod(todayStr);
        setEmpPaidDate(todayStr);
      }
      if (preselectedExpenseCategory) {
        setExpCategory(preselectedExpenseCategory);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, defaultTab, preselectedStaffId, preselectedExpenseCategory, currentUserName, editingRecord, companyCategory]);

  if (!isOpen) return null;

  const earnedDailySalary = (Number(empDailyRate) || 0) * (Number(empDays) || 0);
  const effectiveLoanDed = Math.max(0, Number(empLoanDeductions) || 0);
  const netDailySalary =
    earnedDailySalary +
    (Number(empBonus) || 0) -
    (Number(empDeduction) || 0) -
    effectiveLoanDed;
  const remainingLoanAfterDeduction = Math.max(
    0,
    selectedStaffStats.activeLoanBalance - effectiveLoanDed
  );

  const isEditingCurrentTab = Boolean(editingRecord && editingRecord.type === activeTab);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedPaymentBank = banks.find((bank) => bank.id === paymentBankAccountId);
    const paymentAmount = activeTab === 'income' ? Number(incomeAmount) || 0 : activeTab === 'daybook' ? Number(dbAmount) || 0 : activeTab === 'loans' ? Number(loanPrincipal) || 0 : activeTab === 'sales' ? Number(slAmountPaid) || 0 : activeTab === 'purchases' ? Number(purPaid) || 0 : activeTab === 'salary' ? Math.max(0, (Number(empDailyRate)||0)*(Number(empDays)||1)+(Number(empBonus)||0)-(Number(empDeduction)||0)-(Number(empLoanDeductions)||0)) : Number(expAmount)||0;
    if (['income','daybook','loans','sales','purchases','salary','expenses'].includes(activeTab) && ['Bank Transfer','UPI / Online'].includes(sharedPaymentMode) && banks.length > 0 && !selectedPaymentBank) { window.alert('Select the company bank account.'); return; }
    if (['income','daybook','loans','sales','purchases','salary','expenses'].includes(activeTab) && sharedPaymentMode === 'Cheque') {
      if (isOutgoingChequeTab && paymentChequePartyType === 'Party') {
        if (!selectedPartyCheque) { window.alert('Select a received party cheque from the available cheque list.'); return; }
        if (Math.abs(Number(selectedPartyCheque.amount) - paymentAmount) > 0.005) { window.alert('The selected party cheque amount must match the payment amount.'); return; }
      } else {
        if (!paymentChequeNo.trim() || !paymentChequeBranch.trim()) { window.alert('Enter cheque number and bank branch.'); return; }
        if ((paymentChequePartyType === 'Own Account' || banks.length > 0) && !selectedPaymentBank) { window.alert('Select the company bank account for this own cheque.'); return; }
      }
    }
    const partyChequeDetails = isOutgoingChequeTab && paymentChequePartyType === 'Party' && selectedPartyCheque ? {
      chequeNo: selectedPartyCheque.chequeNo, bankName: selectedPartyCheque.bankName,
      branch: selectedPartyCheque.branch || '', chequeDate: selectedPartyCheque.dueDate || selectedPartyCheque.issueDate,
      partyName: selectedPartyCheque.partyName, partyType: 'Party' as const, amount: paymentAmount,
      ...(selectedPartyCheque.bankAccountId ? { bankAccountId: selectedPartyCheque.bankAccountId } : {}),
      sourceChequeId: selectedPartyCheque.id,
      usedForParty: activeTab === 'purchases' ? purSupplier : activeTab === 'salary' ? empName : expPayee,
    } : undefined;
    const paymentBankForTransaction = sharedPaymentMode === 'Cheque' && isOutgoingChequeTab && paymentChequePartyType === 'Party' ? undefined : selectedPaymentBank;
    const paymentMetadata = {
      paymentMode: sharedPaymentMode,
      ...(paymentBankForTransaction ? { bankAccountId: paymentBankForTransaction.id } : {}),
      ...(sharedPaymentMode === 'Cheque' ? { chequeDetails: partyChequeDetails || {
        chequeNo: paymentChequeNo.trim(), bankName: paymentChequeBank, branch: paymentChequeBranch.trim(),
        chequeDate: paymentChequeDate, partyName: paymentChequePartyType, partyType: paymentChequePartyType,
        amount: paymentAmount, ...(paymentBankForTransaction ? { bankAccountId: paymentBankForTransaction.id } : {}),
      } } : {}),
    };

    if (activeTab === 'income') {
      const amount = Number(incomeAmount) || 0;
      if (amount <= 0) {
        window.alert('Enter an income amount greater than zero.');
        return;
      }
      if ((sharedPaymentMode === 'Bank Transfer' || sharedPaymentMode === 'UPI / Online') && banks.length > 0 && !paymentBankAccountId) {
        window.alert('Please select the bank account for this income.');
        return;
      }
      const selectedBank = banks.find((bank) => bank.id === paymentBankAccountId);
      const payload: DayBookEntry = {
        id: `db-income-${Date.now()}`,
        date: incomeDate,
        voucherNo: incomeVoucher,
        particulars: incomeDescription.trim() || incomeCategory,
        partyName: incomeReceivedFrom.trim() || 'General Income',
        accountType: incomeCategory === 'Loan Received' ? 'Loan' : incomeCategory === 'Customer Receipt' ? 'Customer Receipt' : 'Capital/Misc',
        cashIn: sharedPaymentMode === 'Cash' ? amount : 0,
        cashOut: 0,
        bankIn: sharedPaymentMode === 'Bank Transfer' || sharedPaymentMode === 'UPI / Online' ? amount : 0,
        bankOut: 0,
        ...(selectedBank ? { bankAccountId: selectedBank.id, bankAccountName: `${selectedBank.bankName} - ${selectedBank.accountName}` } : {}),
        remarks: incomeRemarks,
        transactionDetails: `Income · ${incomeCategory} · ${incomeDescription.trim()}`,
        ...paymentMetadata,
      };
      onAddDayBook(payload);
    } else if (activeTab === 'daybook') {
      if (dbAmount <= 0) { window.alert('Enter an amount greater than zero.'); return; }
      const selectedBankAccount = banks.find((bank) => bank.id === paymentBankAccountId);
      const isBankPayment = sharedPaymentMode === 'Bank Transfer' || sharedPaymentMode === 'UPI / Online';
      if ((isBankPayment || sharedPaymentMode === 'Cheque') && banks.length > 0 && !selectedBankAccount) { window.alert('Select the company bank account.'); return; }
      const isIncoming = dbDirection === 'In';
      const payload: DayBookEntry = {
        id: isEditingCurrentTab ? editingRecord!.data.id : `db-${Date.now()}`,
        date: dbDate,
        voucherNo: dbVoucher,
        particulars: dbParticulars || 'Day Transaction',
        partyName: dbParty || 'General Party',
        accountType: dbType,
        cashIn: sharedPaymentMode === 'Cash' && isIncoming ? Number(dbAmount) || 0 : 0,
        cashOut: sharedPaymentMode === 'Cash' && !isIncoming ? Number(dbAmount) || 0 : 0,
        bankIn: isBankPayment && isIncoming ? Number(dbAmount) || 0 : 0,
        bankOut: isBankPayment && !isIncoming ? Number(dbAmount) || 0 : 0,
        ...(selectedBankAccount ? {
          bankAccountId: selectedBankAccount.id,
          bankAccountName: `${selectedBankAccount.bankName} - ${selectedBankAccount.accountName}`,
        } : {}),
        paymentMode: sharedPaymentMode,
        ...(sharedPaymentMode === 'Cheque' ? { chequeDetails: { ...(paymentMetadata.chequeDetails as any), partyName: dbParty || 'Day Book Party', amount: Number(dbAmount) || 0 } } : {}),
        remarks: dbRemarks,
      };
      if (isEditingCurrentTab && onUpdateDayBook) {
        onUpdateDayBook(payload);
      } else {
        onAddDayBook(payload);
      }
    } else if (activeTab === 'sales') {
      const subtotal = Number(slQty) * Number(slUnitPrice);
      const taxAmount = subtotal * (Number(slTaxPercent) / 100);
      const totalAmount = subtotal + taxAmount;
      const amountPaid = Number(slAmountPaid) || 0;
      const balanceDue = totalAmount - amountPaid;
      const paymentStatus: SalesEntry['paymentStatus'] =
        balanceDue <= 0 ? 'Paid' : amountPaid > 0 ? 'Partial' : 'Unpaid';

      const payload: SalesEntry = {
        id: isEditingCurrentTab ? editingRecord!.data.id : `sl-${Date.now()}`,
        invoiceNo: slInvoice,
        date: slDate,
        customerName: slCustomer || 'Valued Retailer',
        contactNo: slContact || 'N/A',
        itemsDescription: slItems || 'Assorted FMCG Goods',
        quantity: Number(slQty) || 1,
        unitPrice: Number(slUnitPrice) || 0,
        subtotal,
        taxPercent: Number(slTaxPercent) || 0,
        taxAmount,
        totalAmount,
        amountPaid,
        balanceDue,
        paymentStatus,
        dueDate: slDueDate,
        ...paymentMetadata,
      };
      if (isEditingCurrentTab && onUpdateSales) {
        onUpdateSales(payload);
      } else {
        onAddSales(payload);
      }
    } else if (activeTab === 'purchases') {
      const total = Number(purTotal) || 0;
      const paid = Number(purPaid) || 0;
      const balanceDue = total - paid;
      const paymentStatus: PurchaseEntry['paymentStatus'] =
        balanceDue <= 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid';

      const payload: PurchaseEntry = {
        id: isEditingCurrentTab ? editingRecord!.data.id : `pur-${Date.now()}`,
        billNo: purBill,
        date: purDate,
        supplierName: purSupplier || 'Vendor Depot',
        category: purCategory,
        itemsDescription: purItems || 'Wholesale Inventory Consignment',
        totalAmount: total,
        amountPaid: paid,
        balanceDue,
        paymentStatus,
        dueDate: purDueDate,
        ...paymentMetadata,
      };
      if (isEditingCurrentTab && onUpdatePurchase) {
        onUpdatePurchase(payload);
      } else {
        onAddPurchase(payload);
      }
    } else if (activeTab === 'salary') {
      const rate = Number(empDailyRate) || 0;
      const days = Number(empDays) || 1;
      const base = rate * days;
      const bonus = Number(empBonus) || 0;
      const ded = Number(empDeduction) || 0;
      const loanDed = Number(empLoanDeductions) || 0;
      const net = base + bonus - ded - loanDed;

      // Save new staff member into Staff List when enabled and not already present
      const existsInRoster = staffList.some(
        (m) =>
          m.employeeId.toLowerCase() === empId.trim().toLowerCase() ||
          m.employeeName.trim().toLowerCase() === empName.trim().toLowerCase()
      );
      if (saveNewStaffToRoster && (selectedStaffKey === '__NEW__' || !existsInRoster)) {
        onAddStaffMember({
          id: `staff-${Date.now()}`,
          employeeId: empId.trim() || `EMP-0${staffList.length + 1}`,
          employeeName: empName.trim() || 'Staff Member',
          designation: empDesignation.trim() || 'Staff',
          dailyRate: rate,
          defaultPaymentMode: empMode,
        });
      }

      const payload: StaffSalaryEntry = {
        id: isEditingCurrentTab ? editingRecord!.data.id : `sal-${Date.now()}`,
        employeeId: empId,
        employeeName: empName || 'Staff Member',
        designation: empDesignation,
        monthYear: empPeriod || todayStr,
        dailyRate: rate,
        attendanceDays: days,
        baseSalary: base,
        overtimeBonus: bonus,
        advanceDeductions: ded,
        loanDeductions: loanDed,
        netPayable: net,
        paymentStatus: empStatus,
        paymentDate: empPaidDate,
        ...paymentMetadata,
      };
      if (isEditingCurrentTab && onUpdateSalary) {
        onUpdateSalary(payload);
      } else {
        onAddSalary(payload);
      }
    } else if (activeTab === 'loans') {
      const payload: LoanEntry = {
        id: isEditingCurrentTab ? editingRecord!.data.id : `ln-${Date.now()}`,
        disbursementPaymentMode: sharedPaymentMode,
        ...(paymentBankForTransaction ? { disbursementBankAccountId: paymentBankForTransaction.id } : {}),
        ...(sharedPaymentMode === 'Cheque' ? { disbursementChequeDetails: { ...(paymentMetadata.chequeDetails as any), partyName: loanLender, partyType: 'Party', amount: Number(loanPrincipal) || 0 } } : {}),
        loanNo,
        lenderName: loanLender || SRI_LANKA_BANKS[0],
        loanType,
        principalAmount: Number(loanPrincipal) || 0,
        interestRateAnnual: Number(loanRate) || 0,
        tenureMonths: Number(loanTenure) || 12,
        monthlyEMI: Number(loanEMI) || 0,
        totalPaid: isEditingCurrentTab ? editingRecord!.data.totalPaid || 0 : 0,
        remainingPrincipal: isEditingCurrentTab
          ? Math.max(0, (Number(loanPrincipal) || 0) - (editingRecord!.data.totalPaid || 0))
          : Number(loanPrincipal) || 0,
        startDate: loanStartDate,
        nextDueDate: loanNextDue,
        status: isEditingCurrentTab ? editingRecord!.data.status || 'Active' : 'Active',
      };
      if (isEditingCurrentTab && onUpdateLoan) {
        onUpdateLoan(payload);
      } else {
        onAddLoan(payload);
      }
    } else if (activeTab === 'cheques') {
      const payload: ChequeEntry = {
        id: isEditingCurrentTab ? editingRecord!.data.id : `chq-${Date.now()}`,
        chequeNo: chqNo,
        bankName: chqBank || SRI_LANKA_BANKS[0],
        partyName: chqParty || 'Party Name',
        type: chqType,
        issueDate: chqIssueDate,
        dueDate: chqDueDate,
        amount: Number(chqAmount) || 0,
        status: isEditingCurrentTab ? chqStatus : 'Pending',
        clearingDate: isEditingCurrentTab ? editingRecord!.data.clearingDate : undefined,
        notes: chqNotes,
      };
      if (isEditingCurrentTab && onUpdateCheque) {
        onUpdateCheque(payload);
      } else {
        onAddCheque(payload);
      }
    } else if (activeTab === 'expenses') {
      const payload: DailyExpenseEntry = {
        id: isEditingCurrentTab ? editingRecord!.data.id : `exp-${Date.now()}`,
        date: expDate,
        voucherNo: expVoucher,
        category: expCategory,
        description: expDesc || 'Daily Operational Expense',
        paidTo: expPayee || 'Payee',
        amount: Number(expAmount) || 0,
        ...paymentMetadata,
        approvedBy: expApproved || 'Manager',
      };
      if (isEditingCurrentTab && onUpdateExpense) {
        onUpdateExpense(payload);
      } else {
        onAddExpense(payload);
      }
    }

    onClose();
  };

  const tabTitleMap: Record<string, string> = {
    daybook: 'Day Book',
    income: 'Income',
    sales: 'Sales Invoice',
    purchases: 'Purchase Bill',
    salary: 'Daily Staff Salary',
    loans: 'Loan Facility',
    cheques: 'Cheque Register',
    expenses: 'Daily Expense',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-5xl p-6 shadow-xl relative max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isEditingCurrentTab ? 'Edit Entry' : 'New Entry'} — {tabTitleMap[activeTab] || 'Transaction'}
            </h2>
            <p className="text-xs text-slate-500">
              Auto-calculates ledger balances and posts directly into the matching sheet.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="py-3 border-b border-slate-200 dark:border-slate-800 overflow-x-auto flex items-center gap-1 shrink-0">
          {[
            { id: 'daybook', label: 'Day Book' },
            { id: 'income', label: 'Income' },
            { id: 'sales', label: 'Sales Invoice' },
            { id: 'purchases', label: 'Purchase Bill' },
            { id: 'salary', label: 'Staff Salary' },
            { id: 'loans', label: 'Loan Facility' },
            { id: 'cheques', label: 'Cheque' },
            { id: 'expenses', label: 'Daily Expense' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as SheetTab | 'income')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-emerald-600 text-white font-semibold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="py-4 overflow-y-auto space-y-4 flex-1 text-xs">
          {/* INCOME FORM */}
          {activeTab === 'income' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Income Date</label>
                  <input type="date" required value={incomeDate} onChange={(e) => setIncomeDate(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Voucher Reference</label>
                  <input type="text" required value={incomeVoucher} onChange={(e) => setIncomeVoucher(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Income Category</label>
                  <select value={incomeCategory} onChange={(e) => setIncomeCategory(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md">
                    <option>Other Income</option>
                    <option>Customer Receipt</option>
                    <option>Service Income</option>
                    <option>Capital Introduced</option>
                    <option>Loan Received</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Amount ({currency})</label>
                  <input type="number" min="0.01" step="0.01" required value={incomeAmount || ''} onChange={(e) => setIncomeAmount(e.target.value === '' ? 0 : Number(e.target.value))} onFocus={(e) => e.target.select()} className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Description / Particulars</label>
                <input type="text" required value={incomeDescription} onChange={(e) => setIncomeDescription(e.target.value)} placeholder="Describe the income received" className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Received From</label>
                  <input type="text" value={incomeReceivedFrom} onChange={(e) => setIncomeReceivedFrom(e.target.value)} placeholder="Customer / person / source" className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Received To</label>
                  <select value={sharedPaymentMode} onChange={(e) => { const v=e.target.value as PaymentMode; setSharedPaymentMode(v); setIncomeMode(v); }} className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md">
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Account</option><option value="UPI / Online">UPI / Online</option><option value="Cheque">Cheque</option>
                  </select>
                </div>
              </div>
              {incomeMode === 'Bank Transfer' && banks.length > 0 && (
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Bank Account</label>
                  <select required value={paymentBankAccountId} onChange={(e) => setPaymentBankAccountId(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md">
                    <option value="">Select bank account</option>
                    {banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.bankName} - {bank.accountName}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Remarks</label>
                <input type="text" value={incomeRemarks} onChange={(e) => setIncomeRemarks(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md" />
              </div>
            </div>
          )}

          {/* DAY BOOK FORM */}
          {activeTab === 'daybook' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Transaction Date
                  </label>
                  <input
                    type="date"
                    required
                    value={dbDate}
                    onChange={(e) => setDbDate(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Voucher Reference #
                  </label>
                  <input
                    type="text"
                    required
                    value={dbVoucher}
                    onChange={(e) => setDbVoucher(e.target.value)}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Particulars / Description
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Cash sales collection from route 3"
                  value={dbParticulars}
                  onChange={(e) => setDbParticulars(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Account Classification
                  </label>
                  <select
                    value={dbType}
                    onChange={(e) => {
                      const nextType = e.target.value as DayBookEntry['accountType'];
                      setDbType(nextType);
                      setDbCustomPartyMode(false);
                    }}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md font-medium"
                  >
                    <option value="Sales">Sales (Customer List)</option>
                    <option value="Customer Receipt">Customer Receipt (Customer List)</option>
                    <option value="Vendor Payment">Vendor Payment (Supplier List)</option>
                    <option value="Purchase">Purchase (Supplier List)</option>
                    <option value="Salary">Staff Salary (Staff List)</option>
                    <option value="Expense">Daily Expense</option>
                    <option value="Loan">Loan EMI (Bank List)</option>
                    <option value="Contra (Cash/Bank)">Contra (Cash / Bank Transfer)</option>
                    <option value="Capital/Misc">Capital / Miscellaneous</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      {dbType === 'Salary'
                        ? 'Staff Member (Staff List)'
                        : dbType === 'Sales' || dbType === 'Customer Receipt'
                        ? 'Customer Name (Customer List)'
                        : dbType === 'Purchase' || dbType === 'Vendor Payment'
                        ? 'Supplier Name (Supplier List)'
                        : dbType === 'Loan' || dbType === 'Contra (Cash/Bank)'
                        ? 'Bank / Lender Name (Bank List)'
                        : 'Party Name'}
                    </label>
                    {(dbType === 'Salary' ||
                      dbType === 'Sales' ||
                      dbType === 'Customer Receipt' ||
                      dbType === 'Purchase' ||
                      dbType === 'Vendor Payment' ||
                      dbType === 'Loan' ||
                      dbType === 'Contra (Cash/Bank)') && (
                      <button
                        type="button"
                        onClick={() => setDbCustomPartyMode((prev) => !prev)}
                        className="text-[10px] font-semibold text-emerald-600 hover:underline"
                      >
                        {dbCustomPartyMode ? 'Choose from List' : 'Type Manually'}
                      </button>
                    )}
                  </div>

                  {!dbCustomPartyMode && dbType === 'Salary' && staffList.length > 0 ? (
                    <select
                      required
                      value={dbParty}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setDbCustomPartyMode(true);
                          setDbParty('');
                        } else {
                          setDbParty(val);
                          const st = staffList.find((s) => s.employeeName === val);
                          if (st && !dbParticulars) {
                            setDbParticulars(`Daily Salary - ${st.employeeName} (${st.employeeId})`);
                          }
                        }
                      }}
                      className="w-full px-3 py-1.5 bg-emerald-50/50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-md font-medium"
                    >
                      <option value="">-- Select Staff Member ({staffList.length}) --</option>
                      {staffList.map((s) => (
                        <option key={s.id} value={s.employeeName}>
                          {s.employeeId} — {s.employeeName} ({s.designation})
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Type Custom Name...</option>
                    </select>
                  ) : !dbCustomPartyMode &&
                    (dbType === 'Sales' || dbType === 'Customer Receipt') &&
                    unifiedCustomers.length > 0 ? (
                    <select
                      required
                      value={dbParty}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setDbCustomPartyMode(true);
                          setDbParty('');
                        } else {
                          setDbParty(val);
                        }
                      }}
                      className="w-full px-3 py-1.5 bg-blue-50/50 dark:bg-slate-800 border border-blue-300 dark:border-blue-700 rounded-md font-medium"
                    >
                      <option value="">-- Select Customer ({unifiedCustomers.length}) --</option>
                      {unifiedCustomers.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name} {c.code ? `(${c.code})` : ''}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Type Custom Customer...</option>
                    </select>
                  ) : !dbCustomPartyMode &&
                    (dbType === 'Purchase' || dbType === 'Vendor Payment') &&
                    unifiedSuppliers.length > 0 ? (
                    <select
                      required
                      value={dbParty}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setDbCustomPartyMode(true);
                          setDbParty('');
                        } else {
                          setDbParty(val);
                        }
                      }}
                      className="w-full px-3 py-1.5 bg-amber-50/50 dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded-md font-medium"
                    >
                      <option value="">-- Select Supplier ({unifiedSuppliers.length}) --</option>
                      {unifiedSuppliers.map((s) => (
                        <option key={s.name} value={s.name}>
                          {s.name} {s.code ? `(${s.code})` : ''}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Type Custom Supplier...</option>
                    </select>
                  ) : !dbCustomPartyMode &&
                    (dbType === 'Loan' || dbType === 'Contra (Cash/Bank)') ? (
                    <select
                      required
                      value={dbParty}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setDbCustomPartyMode(true);
                          setDbParty('');
                        } else {
                          setDbParty(val);
                        }
                      }}
                      className="w-full px-3 py-1.5 bg-purple-50/50 dark:bg-slate-800 border border-purple-300 dark:border-purple-700 rounded-md font-medium"
                    >
                      <option value="">-- Select Bank from List ({allBankOptions.length}) --</option>
                      {allBankOptions.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Type Custom Bank/Party...</option>
                    </select>
                  ) : (
                    <>
                      <input
                        type="text"
                        required
                        list="rss-all-parties-list"
                        placeholder="Type or select party name..."
                        value={dbParty}
                        onChange={(e) => setDbParty(e.target.value)}
                        className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                      />
                      <datalist id="rss-all-parties-list">
                        {linkedProfiles.map((p) => (
                          <option key={p.key} value={p.name}>
                            {p.type.toUpperCase()}
                            {p.code ? ` (${p.code})` : ''}
                          </option>
                        ))}
                      </datalist>
                    </>
                  )}
                </div>
              </div>

              {matchedDayBookParty && (
                <div className="p-2.5 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 rounded-md flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-900 dark:text-emerald-300">
                    <Link2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Linked {matchedDayBookParty.type.toUpperCase()}: {matchedDayBookParty.name}
                      {matchedDayBookParty.code ? ` (${matchedDayBookParty.code})` : ''}
                    </span>
                  </div>
                  <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300 flex items-center gap-3">
                    {matchedDayBookParty.type === 'staff' && (
                      <span>
                        Loan Bal:{' '}
                        <strong className="text-rose-600 dark:text-rose-400">
                          {formatCurrency(matchedDayBookParty.staffLoanBalance, currency)}
                        </strong>
                      </span>
                    )}
                    {matchedDayBookParty.salesBalanceDue > 0 && (
                      <span>
                        Receivable:{' '}
                        <strong className="text-amber-700 dark:text-amber-400">
                          {formatCurrency(matchedDayBookParty.salesBalanceDue, currency)}
                        </strong>
                      </span>
                    )}
                    {matchedDayBookParty.purchasesBalanceDue > 0 && (
                      <span>
                        Payable:{' '}
                        <strong className="text-rose-600 dark:text-rose-400">
                          {formatCurrency(matchedDayBookParty.purchasesBalanceDue, currency)}
                        </strong>
                      </span>
                    )}
                    <span>{matchedDayBookParty.totalRecords} records</span>
                  </div>
                </div>
              )}

              {banks.length > 0 && (
                <div className="mb-3">
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Bank Account</label>
                  <select value={dbBankAccountId} onChange={(e) => setDbBankAccountId(e.target.value)} className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100">
                    <option value="">Select bank account</option>
                    {banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.bankName} — {bank.accountName} ({bank.accountNumber})</option>)}
                  </select>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Bank In and Bank Out amounts will be assigned to this account.</p>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block font-medium text-emerald-600 dark:text-emerald-400 mb-1">
                    Cash In (+)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={dbCashIn === 0 ? '' : dbCashIn}
                    onChange={(e) => setDbCashIn(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-2 py-1 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded"
                  />
                </div>
                <div>
                  <label className="block font-medium text-rose-600 dark:text-rose-400 mb-1">
                    Cash Out (-)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={dbCashOut === 0 ? '' : dbCashOut}
                    onChange={(e) => setDbCashOut(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-2 py-1 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded"
                  />
                </div>
                <div>
                  <label className="block font-medium text-emerald-600 dark:text-emerald-400 mb-1">
                    Bank In (+)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={dbBankIn === 0 ? '' : dbBankIn}
                    onChange={(e) => setDbBankIn(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-2 py-1 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded"
                  />
                </div>
                <div>
                  <label className="block font-medium text-rose-600 dark:text-rose-400 mb-1">
                    Bank Out (-)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={dbBankOut === 0 ? '' : dbBankOut}
                    onChange={(e) => setDbBankOut(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-2 py-1 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Remarks / Check / Bank TXN Ref
                </label>
                <input
                  type="text"
                  placeholder="e.g. Handed over by driver / RTGS ref #9982"
                  value={dbRemarks}
                  onChange={(e) => setDbRemarks(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
            </div>
          )}

          {/* SALES FORM */}
          {activeTab === 'sales' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Invoice #
                  </label>
                  <input
                    type="text"
                    required
                    value={slInvoice}
                    onChange={(e) => setSlInvoice(e.target.value)}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Invoice Date
                  </label>
                  <input
                    type="date"
                    required
                    value={slDate}
                    onChange={(e) => setSlDate(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      Customer / Retailer Name (Customer List)
                    </label>
                    {unifiedCustomers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSlCustomCustomerMode((prev) => !prev)}
                        className="text-[10px] font-semibold text-emerald-600 hover:underline"
                      >
                        {slCustomCustomerMode ? 'Choose from List' : 'Type Manually'}
                      </button>
                    )}
                  </div>
                  {!slCustomCustomerMode && unifiedCustomers.length > 0 ? (
                    <select
                      required
                      value={slCustomer}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setSlCustomCustomerMode(true);
                          setSlCustomer('');
                          return;
                        }
                        setSlCustomer(val);
                        const found = unifiedCustomers.find(
                          (p) => p.name.trim().toLowerCase() === val.trim().toLowerCase()
                        );
                        if (found?.contact) {
                          setSlContact(found.contact);
                        }
                      }}
                      className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 font-medium"
                    >
                      <option value="">-- Select Customer from List ({unifiedCustomers.length}) --</option>
                      {unifiedCustomers.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name} {p.code ? `(${p.code})` : ''}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Type Customer Manually...</option>
                    </select>
                  ) : (
                    <>
                      <input
                        type="text"
                        required
                        list="rss-sales-customers-list"
                        placeholder="Type Customer / Retailer Name manually"
                        value={slCustomer}
                        onChange={(e) => setSlCustomer(e.target.value)}
                        className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                      />
                      <datalist id="rss-sales-customers-list">
                        {unifiedCustomers.map((p) => (
                          <option key={p.name} value={p.name} />
                        ))}
                      </datalist>
                    </>
                  )}
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 077-1234567"
                    value={slContact}
                    onChange={(e) => setSlContact(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>

              {matchedCustomerProfile && (
                <div className="p-2.5 bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 rounded-md grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-500 block">Linked Customer</span>
                    <span className="font-semibold text-blue-900 dark:text-blue-300">
                      {matchedCustomerProfile.salesInvoices.length} Invoices
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Total Billed</span>
                    <span className="font-mono tabular-nums font-semibold">
                      {formatCurrency(matchedCustomerProfile.salesTotalBilled, currency)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Total Paid</span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(matchedCustomerProfile.salesTotalPaid, currency)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Balance Due</span>
                    <span className="font-mono tabular-nums font-bold text-amber-700 dark:text-amber-400">
                      {formatCurrency(matchedCustomerProfile.salesBalanceDue, currency)}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Goods / Items Description
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Energy Drinks & Snack Biscuits (20 Cartons)"
                  value={slItems}
                  onChange={(e) => setSlItems(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="1"
                    value={slQty === 0 ? '' : slQty}
                    onChange={(e) => setSlQty(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Unit Price ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={slUnitPrice === 0 ? '' : slUnitPrice}
                    onChange={(e) => setSlUnitPrice(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tax / GST %
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={slTaxPercent === 0 ? '' : slTaxPercent}
                    onChange={(e) => setSlTaxPercent(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-emerald-600 dark:text-emerald-400 mb-1">
                    Amount Received Now ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={slAmountPaid === 0 ? '' : slAmountPaid}
                    onChange={(e) => setSlAmountPaid(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Due Date for Balance
                  </label>
                  <input
                    type="date"
                    value={slDueDate}
                    onChange={(e) => setSlDueDate(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>

              {/* Live Calculation Preview */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-slate-400 block">
                    Total Invoice (=Qty*Rate+Tax)
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                    {formatCurrency(
                      slQty * slUnitPrice + (slQty * slUnitPrice * slTaxPercent) / 100,
                      currency
                    )}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">
                    Customer Balance Due (=Total-Paid)
                  </span>
                  <span className="font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                    {formatCurrency(
                      slQty * slUnitPrice +
                        (slQty * slUnitPrice * slTaxPercent) / 100 -
                        slAmountPaid,
                      currency
                    )}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* PURCHASES FORM */}
          {activeTab === 'purchases' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Supplier Bill / PO #
                  </label>
                  <input
                    type="text"
                    required
                    value={purBill}
                    onChange={(e) => setPurBill(e.target.value)}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Bill Date
                  </label>
                  <input
                    type="date"
                    required
                    value={purDate}
                    onChange={(e) => setPurDate(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      Supplier / Manufacturer (Supplier List)
                    </label>
                    {unifiedSuppliers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPurCustomSupplierMode((prev) => !prev)}
                        className="text-[10px] font-semibold text-emerald-600 hover:underline"
                      >
                        {purCustomSupplierMode ? 'Choose from List' : 'Type Manually'}
                      </button>
                    )}
                  </div>
                  {!purCustomSupplierMode && unifiedSuppliers.length > 0 ? (
                    <select
                      required
                      value={purSupplier}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setPurCustomSupplierMode(true);
                          setPurSupplier('');
                          return;
                        }
                        setPurSupplier(val);
                        const found = unifiedSuppliers.find(
                          (p) => p.name.trim().toLowerCase() === val.trim().toLowerCase()
                        );
                        if (found?.category) {
                          setPurCategory(found.category);
                        }
                      }}
                      className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 font-medium"
                    >
                      <option value="">-- Select Supplier from List ({unifiedSuppliers.length}) --</option>
                      {unifiedSuppliers.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name} {p.code ? `(${p.code})` : ''}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Type Supplier Manually...</option>
                    </select>
                  ) : (
                    <>
                      <input
                        type="text"
                        required
                        list="rss-purchase-suppliers-list"
                        placeholder="Type Supplier / Vendor Name manually"
                        value={purSupplier}
                        onChange={(e) => setPurSupplier(e.target.value)}
                        className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                      />
                      <datalist id="rss-purchase-suppliers-list">
                        {unifiedSuppliers.map((p) => (
                          <option key={p.name} value={p.name} />
                        ))}
                      </datalist>
                    </>
                  )}
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    list="rss-purchase-category-suggestions"
                    placeholder="Select a suggested category or type manually"
                    value={purCategory}
                    onChange={(e) => setPurCategory(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                  <datalist id="rss-purchase-category-suggestions">
                    {categoryOptions.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                  <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                    Suggestions are based on your company category ({companyCategory}); you can enter any custom category.
                  </p>
                </div>
              </div>

              {matchedSupplierProfile && (
                <div className="p-2.5 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-md grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-500 block">Linked Supplier</span>
                    <span className="font-semibold text-amber-900 dark:text-amber-300">
                      {matchedSupplierProfile.purchaseBills.length} Bills
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Total Purchased</span>
                    <span className="font-mono tabular-nums font-semibold">
                      {formatCurrency(matchedSupplierProfile.purchasesTotalBilled, currency)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Total Paid</span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(matchedSupplierProfile.purchasesTotalPaid, currency)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Payable Due</span>
                    <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                      {formatCurrency(matchedSupplierProfile.purchasesBalanceDue, currency)}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Stock Description
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 50 boxes detergent & bathing soap"
                  value={purItems}
                  onChange={(e) => setPurItems(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Total Bill Amount
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={purTotal === 0 ? '' : purTotal}
                    onChange={(e) => setPurTotal(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-emerald-600 dark:text-emerald-400 mb-1">
                    Amount Paid
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={purPaid === 0 ? '' : purPaid}
                    onChange={(e) => setPurPaid(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={sharedPaymentMode}
                    onChange={(e) => { const v=e.target.value as PaymentMode; setSharedPaymentMode(v); setPurMode(v); }}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                    <option value="UPI / Online">UPI / Online</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* DAILY-BASED STAFF SALARY FORM WITH STAFF LIST */}
          {activeTab === 'salary' && (
            <div className="space-y-4">
              {/* Staff List Dropdown Selector + Manual Entry Toggle */}
              <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900 rounded-lg space-y-2.5">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block font-semibold text-emerald-900 dark:text-emerald-300">
                      Select Staff Member (or Type Staff Manually)
                    </label>
                    {staffList.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          applyStaffSelection(
                            selectedStaffKey === '__NEW__' ? staffList[0].employeeId : '__NEW__'
                          )
                        }
                        className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                      >
                        {selectedStaffKey === '__NEW__' ? 'Choose from Staff List' : '+ Type Staff Manually'}
                      </button>
                    )}
                  </div>
                  <select
                    value={selectedStaffKey}
                    onChange={(e) => applyStaffSelection(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {staffList.map((member) => {
                      const loanBal = staffLoans
                        .filter(
                          (l) =>
                            (l.employeeId.toLowerCase() === member.employeeId.toLowerCase() ||
                              l.employeeName.trim().toLowerCase() ===
                                member.employeeName.trim().toLowerCase()) &&
                            l.balanceRemaining > 0
                        )
                        .reduce((sum, l) => sum + l.balanceRemaining, 0);
                      return (
                        <option key={member.id} value={member.employeeId}>
                          {member.employeeId} — {member.employeeName} ({member.designation} ·{' '}
                          {formatCurrency(member.dailyRate, currency)}/day
                          {loanBal > 0 ? ` · Loan Bal: ${formatCurrency(loanBal, currency)}` : ''})
                        </option>
                      );
                    })}
                    <option value="__NEW__">+ Type Staff Manually (Not in List)...</option>
                  </select>
                </div>

                {selectedStaffKey === '__NEW__' && (
                  <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={saveNewStaffToRoster}
                      onChange={(e) => setSaveNewStaffToRoster(e.target.checked)}
                      className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Also save this staff member to the Staff List for future entries</span>
                  </label>
                )}

                {selectedStaffKey !== '__NEW__' && empName && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-emerald-200/70 dark:border-emerald-900/60 text-[11px]">
                    <div className="bg-white dark:bg-slate-900/80 rounded px-2.5 py-1.5 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-400 block">Total Salary Paid</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(selectedStaffStats.totalSalaryPaid, currency)}
                      </span>
                    </div>
                    <div className="bg-white dark:bg-slate-900/80 rounded px-2.5 py-1.5 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-400 block">Salary Pending</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                        {formatCurrency(selectedStaffStats.totalSalaryPending, currency)}
                      </span>
                    </div>
                    <div className="bg-white dark:bg-slate-900/80 rounded px-2.5 py-1.5 border border-rose-200 dark:border-rose-900/60">
                      <span className="text-slate-400 block">Active Loan Balance</span>
                      <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                        {formatCurrency(selectedStaffStats.activeLoanBalance, currency)}
                      </span>
                    </div>
                    <div className="bg-white dark:bg-slate-900/80 rounded px-2.5 py-1.5 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-400 block">Total Loan Repaid</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                        {formatCurrency(selectedStaffStats.totalLoanRepaid, currency)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Employee ID
                  </label>
                  <input
                    type="text"
                    required
                    readOnly
                    value={empId}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Staff Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Aslam Sheikh"
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Designation / Role
                  </label>
                  <input
                    type="text"
                    value={empDesignation}
                    onChange={(e) => setEmpDesignation(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Work Date / Pay Period
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 2026-11-27 or Nov 2026"
                    value={empPeriod}
                    onChange={(e) => setEmpPeriod(e.target.value)}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    value={empPaidDate}
                    onChange={(e) => setEmpPaidDate(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={sharedPaymentMode}
                    onChange={(e) => { const v=e.target.value as PaymentMode; setSharedPaymentMode(v); setEmpMode(v); }}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="UPI / Online">UPI / Online</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Daily Rate ({currency}/day)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={empDailyRate === 0 ? '' : empDailyRate}
                    onChange={(e) => setEmpDailyRate(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-2 py-1 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Days Worked
                  </label>
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    max="31"
                    placeholder="1"
                    value={empDays === 0 ? '' : empDays}
                    onChange={(e) => setEmpDays(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-2 py-1 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded"
                  />
                </div>
                <div>
                  <label className="block font-medium text-emerald-600 mb-1">
                    Overtime/Bonus (+)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={empBonus === 0 ? '' : empBonus}
                    onChange={(e) => setEmpBonus(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-2 py-1 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded"
                  />
                </div>
                <div>
                  <label className="block font-medium text-rose-600 mb-1">
                    Advance / Ded (-)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={empDeduction === 0 ? '' : empDeduction}
                    onChange={(e) => setEmpDeduction(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-2 py-1 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded"
                  />
                </div>
              </div>

              {/* Staff Loan Balance & Today's Salary Loan Deduction Box */}
              <div className="p-3 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/70 rounded-lg space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-amber-900 dark:text-amber-300 block">
                      Staff Loan Balance &amp; Deduction from Today&apos;s Salary
                    </span>
                    <span className="text-[11px] text-amber-800/80 dark:text-amber-400/80">
                      Deducted amount automatically reduces staff loan balance &amp; credits Day Book
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-500 block">Current Loan Balance</span>
                    <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400 text-sm">
                      {formatCurrency(selectedStaffStats.activeLoanBalance, currency)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block font-medium text-amber-900 dark:text-amber-300 mb-1">
                      Deduct in Today&apos;s Salary ({currency})
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      max={
                        selectedStaffStats.activeLoanBalance > 0
                          ? selectedStaffStats.activeLoanBalance
                          : undefined
                      }
                      value={empLoanDeductions === 0 ? '' : empLoanDeductions}
                      onChange={(e) =>
                        setEmpLoanDeductions(
                          e.target.value === '' ? 0 : Math.max(0, Number(e.target.value))
                        )
                      }
                      onFocus={(e) => e.target.select()}
                      className="w-full px-2.5 py-1.5 font-mono font-semibold bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {selectedStaffStats.activeLoanBalance > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setEmpLoanDeductions(
                              Math.min(
                                selectedStaffStats.activeLoanBalance,
                                Math.max(0, earnedDailySalary + Number(empBonus || 0) - Number(empDeduction || 0))
                              )
                            )
                          }
                          className="px-2 py-1.5 text-[11px] font-semibold bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded whitespace-nowrap"
                        >
                          Max Fit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEmpLoanDeductions(
                              Math.round(selectedStaffStats.activeLoanBalance / 2)
                            )
                          }
                          className="px-2 py-1.5 text-[11px] font-medium bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded whitespace-nowrap"
                        >
                          50%
                        </button>
                      </>
                    )}
                    {empLoanDeductions > 0 && (
                      <button
                        type="button"
                        onClick={() => setEmpLoanDeductions(0)}
                        className="px-2 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 rounded"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="sm:text-right bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 rounded border border-amber-200 dark:border-amber-900/60">
                    <span className="text-[10px] text-slate-500 block">
                      Loan Balance After Today
                    </span>
                    <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                      {formatCurrency(remainingLoanAfterDeduction, currency)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-5">
                  <div>
                    <span className="text-[11px] text-slate-400 block">
                      Earned (=DailyRate × Days)
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300 text-sm">
                      {formatCurrency(earnedDailySalary, currency)}
                    </span>
                  </div>
                  {effectiveLoanDed > 0 && (
                    <div>
                      <span className="text-[11px] text-amber-600 dark:text-amber-400 block">
                        Loan Deducted (Credited)
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400 text-sm">
                        -{formatCurrency(effectiveLoanDed, currency)}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-[11px] text-slate-400 block">
                      Net Payable (=Earned+Bonus-Ded-Loan)
                    </span>
                    <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 text-sm">
                      {formatCurrency(netDailySalary, currency)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={empStatus}
                    onChange={(e) => setEmpStatus(e.target.value as any)}
                    className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-xs"
                  >
                    <option value="Paid">Mark as Paid</option>
                    <option value="Pending">Mark as Pending</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* LOANS FORM */}
          {activeTab === 'loans' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Lender / Bank Name (Bank List)
                  </label>
                  <select
                    value={loanLender}
                    onChange={(e) => setLoanLender(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md font-medium"
                  >
                    {allBankOptions.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Facility Type
                  </label>
                  <select
                    value={loanType}
                    onChange={(e) => setLoanType(e.target.value as any)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    <option value="Business Term Loan">Business Term Loan</option>
                    <option value="Vehicle Delivery Van Loan">Vehicle Delivery Van Loan</option>
                    <option value="Working Capital / OD">Working Capital / OD</option>
                    <option value="Personal / Partner Advance">Personal / Partner Advance</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Sanctioned Principal
                  </label>
                  <input
                    type="number"
                    placeholder="0"
                    value={loanPrincipal === 0 ? '' : loanPrincipal}
                    onChange={(e) =>
                      setLoanPrincipal(e.target.value === '' ? 0 : Number(e.target.value))
                    }
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Interest % p.a.
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="0"
                    value={loanRate === 0 ? '' : loanRate}
                    onChange={(e) => setLoanRate(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Monthly EMI
                  </label>
                  <input
                    type="number"
                    placeholder="0"
                    value={loanEMI === 0 ? '' : loanEMI}
                    onChange={(e) => setLoanEMI(e.target.value === '' ? 0 : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>
            </div>
          )}

          {/* CHEQUE FORM */}
          {activeTab === 'cheques' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Cheque #
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={chqNo}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const numberPart = raw.startsWith(chequeNumberPrefix) ? raw.slice(chequeNumberPrefix.length) : raw;
                      setChqNo(`${chequeNumberPrefix}${numberPart.replace(/\D/g, '')}`);
                    }}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                    Drawee Bank Name (Bank List)
                  </label>
                  <select
                    value={chqBank || allBankOptions[0] || SRI_LANKA_BANKS[0]}
                    onChange={(e) => setChqBank(e.target.value)}
                    className="w-full px-3 py-1.5 bg-emerald-50/50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-md text-slate-900 dark:text-slate-100 font-medium"
                  >
                    {allBankOptions.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Cheque Flow Type
                  </label>
                  <select
                    value={chqType}
                    onChange={(e) => {
                      setChqType(e.target.value as 'Received' | 'Issued');
                      setChqParty('');
                      setChqCustomPartyMode(false);
                    }}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    <option value="Received">Received from Customer (Inflow)</option>
                    <option value="Issued">Issued to Supplier/Vendor (Outflow)</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-emerald-700 dark:text-emerald-400">
                      {chqType === 'Received'
                        ? `Customer / Party (Customer List · ${unifiedCustomers.length})`
                        : `Supplier / Party (Supplier List · ${unifiedSuppliers.length})`}
                    </label>
                    <button
                      type="button"
                      onClick={() => setChqCustomPartyMode((prev) => !prev)}
                      className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      {chqCustomPartyMode ? 'Choose from List' : 'Type Manually'}
                    </button>
                  </div>
                  {!chqCustomPartyMode &&
                  (chqType === 'Received' ? unifiedCustomers : unifiedSuppliers).length > 0 ? (
                    <select
                      required
                      value={chqParty}
                      onChange={(e) => {
                        if (e.target.value === '__CUSTOM__') {
                          setChqCustomPartyMode(true);
                          setChqParty('');
                        } else {
                          setChqParty(e.target.value);
                        }
                      }}
                      className="w-full px-3 py-1.5 bg-emerald-50/50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-md text-slate-900 dark:text-slate-100 font-medium"
                    >
                      <option value="">
                        {chqType === 'Received'
                          ? '-- Select Customer from Customer List --'
                          : '-- Select Supplier from Supplier List --'}
                      </option>
                      {chqParty &&
                        !(chqType === 'Received' ? unifiedCustomers : unifiedSuppliers).some(
                          (item) => item.name === chqParty
                        ) && <option value={chqParty}>{chqParty}</option>}
                      {(chqType === 'Received' ? unifiedCustomers : unifiedSuppliers).map(
                        (item) => (
                          <option key={item.name} value={item.name}>
                            {item.code ? `${item.name} (${item.code})` : item.name}
                          </option>
                        )
                      )}
                      <option value="__CUSTOM__">
                        {chqType === 'Received'
                          ? '+ Type Customer Manually...'
                          : '+ Type Supplier Manually...'}
                      </option>
                    </select>
                  ) : (
                    <>
                      <input
                        type="text"
                        required
                        list="rss-cheque-parties-list"
                        placeholder={
                          chqType === 'Received'
                            ? 'Type Customer Name manually'
                            : 'Type Supplier Name manually'
                        }
                        value={chqParty}
                        onChange={(e) => setChqParty(e.target.value)}
                        className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                      />
                      <datalist id="rss-cheque-parties-list">
                        {(chqType === 'Received' ? unifiedCustomers : unifiedSuppliers).map(
                          (item) => (
                            <option key={item.name} value={item.name} />
                          )
                        )}
                      </datalist>
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Cheque Amount ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={chqAmount === 0 ? '' : chqAmount}
                    onChange={(e) =>
                      setChqAmount(e.target.value === '' ? 0 : Number(e.target.value))
                    }
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Presentation / Due Date
                  </label>
                  <input
                    type="date"
                    value={chqDueDate}
                    onChange={(e) => setChqDueDate(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>
            </div>
          )}

          {/* EXPENSES FORM */}
          {activeTab === 'expenses' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Expense Category
                  </label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as any)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    <option value="Fuel & Transportation">Fuel & Transportation</option>
                    <option value="Vehicle Maintenance">Vehicle Maintenance</option>
                    <option value="Packaging & Dispatch">Packaging & Dispatch</option>
                    <option value="Rent & Utilities">Rent & Utilities</option>
                    <option value="Staff Tea & Refreshments">Staff Tea & Refreshments</option>
                    <option value="Office Stationery & Printing">Office Stationery & Printing</option>
                    <option value="Taxes & Regulatory">Taxes & Regulatory</option>
                    <option value="Miscellaneous">Miscellaneous</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Amount ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={expAmount === 0 ? '' : expAmount}
                    onChange={(e) =>
                      setExpAmount(e.target.value === '' ? 0 : Number(e.target.value))
                    }
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description / Purpose
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Diesel for delivery van #2 route 1"
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Paid To (Payee)
                  </label>
                  <input
                    type="text"
                    required
                    list="rss-expense-payees-list"
                    placeholder="Type Payee / Supplier / Staff manually"
                    value={expPayee}
                    onChange={(e) => setExpPayee(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                  <datalist id="rss-expense-payees-list">
                    {unifiedSuppliers.map((s) => (
                      <option key={`sup-${s.name}`} value={s.name} />
                    ))}
                    {staffList.map((st) => (
                      <option key={`st-${st.id}`} value={st.employeeName} />
                    ))}
                    {unifiedCustomers.map((c) => (
                      <option key={`cu-${c.name}`} value={c.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={sharedPaymentMode}
                    onChange={(e) => { const v=e.target.value as PaymentMode; setSharedPaymentMode(v); setExpMode(v); }}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI / Online">UPI / Online</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Approved By
                  </label>
                  <input
                    type="text"
                    value={expApproved}
                    onChange={(e) => setExpApproved(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>
            </div>
          )}

          {['income','daybook','loans','sales','purchases','salary','expenses'].includes(activeTab) && (
            <section className="mt-3 rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-3">
              <div className="font-semibold text-sm">Payment Details</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><label className="block text-xs font-medium mb-1">Payment Mode</label><select value={sharedPaymentMode} onChange={(e) => { const v=e.target.value as PaymentMode; setSharedPaymentMode(v); setIncomeMode(v); setPurMode(v); setEmpMode(v); setExpMode(v); }} className="w-full px-3 py-2 rounded-md border bg-slate-50 dark:bg-slate-800"><option value="Cash">Cash</option><option value="Bank Transfer">Bank</option><option value="UPI / Online">UPI / Online</option><option value="Cheque">Cheque</option></select></div>
                {sharedPaymentMode !== 'Cash' && (sharedPaymentMode !== 'Cheque' || !isOutgoingChequeTab || paymentChequePartyType === 'Own Account') && <div><label className="block text-xs font-medium mb-1">Company Bank Account</label><select required={banks.length>0} value={paymentBankAccountId} onChange={(e)=>setPaymentBankAccountId(e.target.value)} className="w-full px-3 py-2 rounded-md border bg-slate-50 dark:bg-slate-800"><option value="">Select account</option>{banks.map((b)=><option key={b.id} value={b.id}>{b.bankName} — {b.accountName}</option>)}</select></div>}
              </div>
              {sharedPaymentMode === 'Cheque' && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs mb-2">Cheque Type</label>
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                    {(['Party', 'Own Account'] as const).map((option) => (
                      <button key={option} type="button" onClick={() => { setPaymentChequePartyType(option); setPaymentPartyChequeId(''); }}
                        aria-pressed={paymentChequePartyType === option}
                        className={`py-2.5 px-3 rounded-md text-sm font-semibold transition-colors ${paymentChequePartyType === option ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-sm ring-1 ring-slate-200 dark:ring-slate-600' : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700/60'}`}>
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
                {isOutgoingChequeTab && paymentChequePartyType === 'Party' ? (
                  <div className="sm:col-span-2">
                    <label className="block text-xs mb-1">Available Received Party Cheques</label>
                    <select required value={paymentPartyChequeId} onChange={(e)=>setPaymentPartyChequeId(e.target.value)} className="w-full px-3 py-2 rounded-md border bg-slate-50 dark:bg-slate-800">
                      <option value="">Select a received party cheque</option>
                      {availablePartyCheques.map((cheque)=><option key={cheque.id} value={cheque.id}>{cheque.chequeNo} · {cheque.partyName} · {cheque.bankName} · {formatCurrency(cheque.amount, currency)}</option>)}
                    </select>
                    {selectedPartyCheque && <p className="text-xs text-slate-500">Branch: {selectedPartyCheque.branch || '—'} · Date: {selectedPartyCheque.dueDate || selectedPartyCheque.issueDate} · Amount: {formatCurrency(selectedPartyCheque.amount, currency)}</p>}
                    {availablePartyCheques.length === 0 && <p className="text-xs text-amber-700">No unused received party cheques are available. Register a received cheque first.</p>}
                  </div>
                ) : (
                  <>
                    <div><label className="block text-xs mb-1">Cheque Number</label><input required value={paymentChequeNo} onChange={(e)=>setPaymentChequeNo(e.target.value)} className="w-full px-3 py-2 rounded-md border bg-slate-50 dark:bg-slate-800" /></div>
                    <div><label className="block text-xs mb-1">Cheque Bank</label><select value={paymentChequeBank} onChange={(e)=>setPaymentChequeBank(e.target.value)} className="w-full px-3 py-2 rounded-md border bg-slate-50 dark:bg-slate-800">{SRI_LANKA_BANKS.map((b)=><option key={b}>{b}</option>)}</select></div>
                    <div><label className="block text-xs mb-1">Branch</label><input required value={paymentChequeBranch} onChange={(e)=>setPaymentChequeBranch(e.target.value)} className="w-full px-3 py-2 rounded-md border bg-slate-50 dark:bg-slate-800" /></div>
                    <div><label className="block text-xs mb-1">Cheque Date</label><input type="date" required value={paymentChequeDate} onChange={(e)=>setPaymentChequeDate(e.target.value)} className="w-full px-3 py-2 rounded-md border bg-slate-50 dark:bg-slate-800" /></div>
                  </>
                )}
                <p className="sm:col-span-2 text-xs text-amber-700">Cheque is registered as Pending; bank balance changes only after the cheque is cleared.</p>
              </div>}
            </section>
          )}
          {/* Footer Submit */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-2xs"
            >
              {isEditingCurrentTab ? 'Update' : 'Save to'} {tabTitleMap[activeTab] || 'Workbook'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
