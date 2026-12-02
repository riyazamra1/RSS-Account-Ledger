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
  SRI_LANKA_BANKS,
} from '../types';
import type { LinkedEntityProfile } from '../utils/entityLinkUtils';
import { X, Link2 } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';

interface AddTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: SheetTab;
  staffList: StaffMember[];
  customers?: CustomerMaster[];
  suppliers?: SupplierMaster[];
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
}

const VALID_FORM_TABS: SheetTab[] = [
  'daybook',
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
  preselectedStaffId,
  preselectedExpenseCategory,
  onAddStaffMember,
  onAddDayBook,
  onAddSales,
  onAddPurchase,
  onAddSalary,
  onAddLoan,
  onAddCheque,
  onAddExpense,
  currency,
  staffLoans = [],
  salary = [],
  linkedProfiles = [],
  currentUserName,
}) => {
  const resolveFormTab = (tab: SheetTab): SheetTab => {
    if (tab === 'budgeting') return 'expenses';
    return VALID_FORM_TABS.includes(tab) ? tab : 'daybook';
  };

  const [activeTab, setActiveTab] = useState<SheetTab>(() => resolveFormTab(defaultTab));

  // Common date default
  const todayStr = new Date().toISOString().slice(0, 10);

  // 1. Day Book State
  const [dbDate, setDbDate] = useState(todayStr);
  const [dbVoucher, setDbVoucher] = useState(`VR-${Math.floor(2600 + Math.random() * 400)}`);
  const [dbParticulars, setDbParticulars] = useState('');
  const [dbParty, setDbParty] = useState('');
  const [dbType, setDbType] = useState<DayBookEntry['accountType']>('Sales');
  const [dbCashIn, setDbCashIn] = useState(0);
  const [dbCashOut, setDbCashOut] = useState(0);
  const [dbBankIn, setDbBankIn] = useState(0);
  const [dbBankOut, setDbBankOut] = useState(0);
  const [dbRemarks, setDbRemarks] = useState('');

  // 2. Sales State
  const [slInvoice, setSlInvoice] = useState(`INV-${Math.floor(4100 + Math.random() * 400)}`);
  const [slDate, setSlDate] = useState(todayStr);
  const [slCustomer, setSlCustomer] = useState('');
  const [slContact, setSlContact] = useState('');
  const [slItems, setSlItems] = useState('');
  const [slQty, setSlQty] = useState(10);
  const [slUnitPrice, setSlUnitPrice] = useState(500);
  const [slTaxPercent, setSlTaxPercent] = useState(5);
  const [slAmountPaid, setSlAmountPaid] = useState(0);
  const [slDueDate, setSlDueDate] = useState(todayStr);

  // 3. Purchase State
  const [purBill, setPurBill] = useState(`PO-${Math.floor(8820 + Math.random() * 200)}`);
  const [purDate, setPurDate] = useState(todayStr);
  const [purSupplier, setPurSupplier] = useState('');
  const [purCategory, setPurCategory] = useState('Home & Personal Care');
  const [purItems, setPurItems] = useState('');
  const [purTotal, setPurTotal] = useState(25000);
  const [purPaid, setPurPaid] = useState(0);
  const [purDueDate, setPurDueDate] = useState(todayStr);
  const [purMode, setPurMode] = useState<PaymentMode>('Cash');

  // 4. Staff Salary State (Daily-based with Staff List)
  const [selectedStaffKey, setSelectedStaffKey] = useState<string>(
    staffList[0]?.employeeId || '__NEW__'
  );
  const [empId, setEmpId] = useState(staffList[0]?.employeeId || 'EMP-01');
  const [empName, setEmpName] = useState(staffList[0]?.employeeName || '');
  const [empDesignation, setEmpDesignation] = useState(
    staffList[0]?.designation || 'Route Sales Rep'
  );
  const [empPeriod, setEmpPeriod] = useState(todayStr);
  const [empDailyRate, setEmpDailyRate] = useState(staffList[0]?.dailyRate || 900);
  const [empDays, setEmpDays] = useState(1);
  const [empBonus, setEmpBonus] = useState(0);
  const [empDeduction, setEmpDeduction] = useState(0);
  const [empLoanDeductions, setEmpLoanDeductions] = useState(0);
  const [empStatus, setEmpStatus] = useState<'Paid' | 'Pending'>('Paid');
  const [empPaidDate, setEmpPaidDate] = useState(todayStr);
  const [empMode, setEmpMode] = useState<PaymentMode>('Cash');

  // 5. Loan State
  const [loanNo, setLoanNo] = useState(`LN-${Math.floor(1000 + Math.random() * 9000)}`);
  const [loanLender, setLoanLender] = useState('');
  const [loanType, setLoanType] = useState<LoanEntry['loanType']>('Business Term Loan');
  const [loanPrincipal, setLoanPrincipal] = useState(300000);
  const [loanRate, setLoanRate] = useState(9.5);
  const [loanTenure, setLoanTenure] = useState(36);
  const [loanEMI, setLoanEMI] = useState(9610);
  const [loanStartDate, setLoanStartDate] = useState(todayStr);
  const [loanNextDue, setLoanNextDue] = useState(todayStr);

  // 6. Cheque State
  const [chqNo, setChqNo] = useState(`CHQ-${Math.floor(100000 + Math.random() * 900000)}`);
  const [chqBank, setChqBank] = useState('');
  const [chqParty, setChqParty] = useState('');
  const [chqType, setChqType] = useState<'Received' | 'Issued'>('Received');
  const [chqIssueDate, setChqIssueDate] = useState(todayStr);
  const [chqDueDate, setChqDueDate] = useState(todayStr);
  const [chqAmount, setChqAmount] = useState(15000);
  const [chqNotes, setChqNotes] = useState('');

  // 7. Expense State
  const [expVoucher, setExpVoucher] = useState(`EXP-${Math.floor(101 + Math.random() * 899)}`);
  const [expDate, setExpDate] = useState(todayStr);
  const [expCategory, setExpCategory] =
    useState<DailyExpenseEntry['category']>('Fuel & Transportation');
  const [expDesc, setExpDesc] = useState('');
  const [expPayee, setExpPayee] = useState('');
  const [expAmount, setExpAmount] = useState(1200);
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
      setEmpDailyRate(850);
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
      setActiveTab(resolveFormTab(defaultTab));
      setPurMode('Cash');
      setEmpMode('Cash');
      setExpMode('Cash');
      setExpApproved(currentUserName || 'RSS Admin');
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
  }, [isOpen, defaultTab, preselectedStaffId, preselectedExpenseCategory, currentUserName]);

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (activeTab === 'daybook') {
      onAddDayBook({
        id: `db-${Date.now()}`,
        date: dbDate,
        voucherNo: dbVoucher,
        particulars: dbParticulars || 'Day Transaction',
        partyName: dbParty || 'General Party',
        accountType: dbType,
        cashIn: Number(dbCashIn) || 0,
        cashOut: Number(dbCashOut) || 0,
        bankIn: Number(dbBankIn) || 0,
        bankOut: Number(dbBankOut) || 0,
        remarks: dbRemarks,
      });
    } else if (activeTab === 'sales') {
      const subtotal = Number(slQty) * Number(slUnitPrice);
      const taxAmount = subtotal * (Number(slTaxPercent) / 100);
      const totalAmount = subtotal + taxAmount;
      const amountPaid = Number(slAmountPaid) || 0;
      const balanceDue = totalAmount - amountPaid;
      const paymentStatus: SalesEntry['paymentStatus'] =
        balanceDue <= 0 ? 'Paid' : amountPaid > 0 ? 'Partial' : 'Unpaid';

      onAddSales({
        id: `sl-${Date.now()}`,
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
      });
    } else if (activeTab === 'purchases') {
      const total = Number(purTotal) || 0;
      const paid = Number(purPaid) || 0;
      const balanceDue = total - paid;
      const paymentStatus: PurchaseEntry['paymentStatus'] =
        balanceDue <= 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid';

      onAddPurchase({
        id: `pur-${Date.now()}`,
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
        paymentMode: purMode,
      });
    } else if (activeTab === 'salary') {
      const rate = Number(empDailyRate) || 0;
      const days = Number(empDays) || 1;
      const base = rate * days;
      const bonus = Number(empBonus) || 0;
      const ded = Number(empDeduction) || 0;
      const loanDed = Number(empLoanDeductions) || 0;
      const net = base + bonus - ded - loanDed;

      // Save new staff member into Staff List automatically if not already present
      const existsInRoster = staffList.some(
        (m) => m.employeeId.toLowerCase() === empId.trim().toLowerCase()
      );
      if (selectedStaffKey === '__NEW__' || !existsInRoster) {
        onAddStaffMember({
          id: `staff-${Date.now()}`,
          employeeId: empId.trim() || `EMP-0${staffList.length + 1}`,
          employeeName: empName.trim() || 'Staff Member',
          designation: empDesignation.trim() || 'Staff',
          dailyRate: rate,
          defaultPaymentMode: empMode,
        });
      }

      onAddSalary({
        id: `sal-${Date.now()}`,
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
        paymentMode: empMode,
      });
    } else if (activeTab === 'loans') {
      onAddLoan({
        id: `ln-${Date.now()}`,
        loanNo,
        lenderName: loanLender || 'Commercial Bank',
        loanType,
        principalAmount: Number(loanPrincipal) || 0,
        interestRateAnnual: Number(loanRate) || 0,
        tenureMonths: Number(loanTenure) || 12,
        monthlyEMI: Number(loanEMI) || 0,
        totalPaid: 0,
        remainingPrincipal: Number(loanPrincipal) || 0,
        startDate: loanStartDate,
        nextDueDate: loanNextDue,
        status: 'Active',
      });
    } else if (activeTab === 'cheques') {
      onAddCheque({
        id: `chq-${Date.now()}`,
        chequeNo: chqNo,
        bankName: chqBank || 'State Bank',
        partyName: chqParty || 'Party Name',
        type: chqType,
        issueDate: chqIssueDate,
        dueDate: chqDueDate,
        amount: Number(chqAmount) || 0,
        status: 'Pending',
        notes: chqNotes,
      });
    } else if (activeTab === 'expenses') {
      onAddExpense({
        id: `exp-${Date.now()}`,
        date: expDate,
        voucherNo: expVoucher,
        category: expCategory,
        description: expDesc || 'Daily Operational Expense',
        paidTo: expPayee || 'Payee',
        amount: Number(expAmount) || 0,
        paymentMode: expMode,
        approvedBy: expApproved || 'Manager',
      });
    }

    onClose();
  };

  const tabTitleMap: Record<string, string> = {
    daybook: 'Day Book',
    sales: 'Sales Invoice',
    purchases: 'Purchase Bill',
    salary: 'Daily Staff Salary',
    loans: 'Loan Facility',
    cheques: 'Cheque Register',
    expenses: 'Daily Expense',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full p-6 shadow-xl relative max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              New Entry — {tabTitleMap[activeTab] || 'Transaction'}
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
              onClick={() => setActiveTab(tab.id as SheetTab)}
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
                    Party Name (Customer, Supplier, Employee)
                  </label>
                  <input
                    type="text"
                    required
                    list="rss-all-parties-list"
                    placeholder="e.g. Metro Mart / HDFC Bank / Riyaz"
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
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Account Classification
                  </label>
                  <select
                    value={dbType}
                    onChange={(e) => setDbType(e.target.value as any)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    <option value="Sales">Sales</option>
                    <option value="Customer Receipt">Customer Receipt</option>
                    <option value="Vendor Payment">Vendor Payment</option>
                    <option value="Purchase">Purchase</option>
                    <option value="Expense">Daily Expense</option>
                    <option value="Salary">Staff Salary</option>
                    <option value="Loan">Loan EMI</option>
                    <option value="Contra (Cash/Bank)">Contra (Cash / Bank Transfer)</option>
                    <option value="Capital/Misc">Capital / Miscellaneous</option>
                  </select>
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

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block font-medium text-emerald-600 dark:text-emerald-400 mb-1">
                    Cash In (+)
                  </label>
                  <input
                    type="number"
                    min="0"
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
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Customer / Retailer Name (From Customer Master)
                  </label>
                  <select
                    required
                    value={slCustomer}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSlCustomer(val);
                      const found = customerProfiles.find(
                        (p) => p.name.trim().toLowerCase() === val.trim().toLowerCase()
                      );
                      if (found?.contact) {
                        setSlContact(found.contact);
                      }
                    }}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 font-medium"
                  >
                    <option value="">-- Select Customer from List ({customerProfiles.length}) --</option>
                    {customerProfiles.map((p) => (
                      <option key={p.key} value={p.name}>
                        {p.name} {p.code ? `(${p.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. +1 555-0192"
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
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Supplier / Manufacturer (From Supplier Master)
                  </label>
                  <select
                    required
                    value={purSupplier}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPurSupplier(val);
                      const found = supplierProfiles.find(
                        (p) => p.name.trim().toLowerCase() === val.trim().toLowerCase()
                      );
                      if (found?.category) {
                        setPurCategory(found.category);
                      }
                      if (found?.purchaseBills?.[0]?.paymentMode) {
                        setPurMode(found.purchaseBills[0].paymentMode);
                      }
                    }}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 font-medium"
                  >
                    <option value="">-- Select Supplier from List ({supplierProfiles.length}) --</option>
                    {supplierProfiles.map((p) => (
                      <option key={p.key} value={p.name}>
                        {p.name} {p.code ? `(${p.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    value={purCategory}
                    onChange={(e) => setPurCategory(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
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
                    value={purMode}
                    onChange={(e) => setPurMode(e.target.value as any)}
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
              {/* Staff List Dropdown Selector */}
              <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900 rounded-lg space-y-2.5">
                <div>
                  <label className="block font-semibold text-emerald-900 dark:text-emerald-300 mb-1.5">
                    Select Staff Member (Auto-Links ID, Position, Salary &amp; Staff Loan Balance)
                  </label>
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
                    <option value="__NEW__">+ Add New Staff Member...</option>
                  </select>
                </div>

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
                    value={empId}
                    onChange={(e) => setEmpId(e.target.value)}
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
                    value={empMode}
                    onChange={(e) => setEmpMode(e.target.value as PaymentMode)}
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
                    value={empDailyRate}
                    onChange={(e) => setEmpDailyRate(Number(e.target.value))}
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
                    value={empDays}
                    onChange={(e) => setEmpDays(Number(e.target.value))}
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
                    value={empBonus}
                    onChange={(e) => setEmpBonus(Number(e.target.value))}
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
                    value={empDeduction}
                    onChange={(e) => setEmpDeduction(Number(e.target.value))}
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
                      max={
                        selectedStaffStats.activeLoanBalance > 0
                          ? selectedStaffStats.activeLoanBalance
                          : undefined
                      }
                      value={empLoanDeductions}
                      onChange={(e) => setEmpLoanDeductions(Math.max(0, Number(e.target.value)))}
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
                    Lender / Bank Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. HDFC Commercial Loan"
                    value={loanLender}
                    onChange={(e) => setLoanLender(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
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
                    value={loanPrincipal}
                    onChange={(e) => setLoanPrincipal(Number(e.target.value))}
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
                    value={loanRate}
                    onChange={(e) => setLoanRate(Number(e.target.value))}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Monthly EMI
                  </label>
                  <input
                    type="number"
                    value={loanEMI}
                    onChange={(e) => setLoanEMI(Number(e.target.value))}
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
                    required
                    value={chqNo}
                    onChange={(e) => setChqNo(e.target.value)}
                    className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Drawee Bank Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. State Bank / HDFC"
                    value={chqBank}
                    onChange={(e) => setChqBank(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Party Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Customer or Supplier"
                    value={chqParty}
                    onChange={(e) => setChqParty(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Cheque Flow Type
                  </label>
                  <select
                    value={chqType}
                    onChange={(e) => setChqType(e.target.value as any)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    <option value="Received">Received from Customer (Inflow)</option>
                    <option value="Issued">Issued to Supplier/Vendor (Outflow)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Cheque Amount ({currency})
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={chqAmount}
                    onChange={(e) => setChqAmount(Number(e.target.value))}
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
                    min="1"
                    value={expAmount}
                    onChange={(e) => setExpAmount(Number(e.target.value))}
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
                    placeholder="e.g. City Fuel Station"
                    value={expPayee}
                    onChange={(e) => setExpPayee(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={expMode}
                    onChange={(e) => setExpMode(e.target.value as any)}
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
              Save to {tabTitleMap[activeTab] || 'Workbook'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
