import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import type {
  CompanyProfile,
  DayBookEntry,
  SalesEntry,
  PurchaseEntry,
  StaffSalaryEntry,
  StaffLoanEntry,
  LoanEntry,
  ChequeEntry,
  DailyExpenseEntry,
  StaffMember,
  CustomerMaster,
  SupplierMaster,
  HistoryLogEntry,
} from '../types/index.ts';
import { aggregateMonthlyFinancials } from './monthlyReportUtils.ts';

export interface ExcelWorkbookData {
  company: CompanyProfile;
  dayBook: DayBookEntry[];
  sales: SalesEntry[];
  purchases: PurchaseEntry[];
  salary: StaffSalaryEntry[];
  staffList?: StaffMember[];
  customers?: CustomerMaster[];
  suppliers?: SupplierMaster[];
  staffLoans?: StaffLoanEntry[];
  loans: LoanEntry[];
  cheques: ChequeEntry[];
  expenses: DailyExpenseEntry[];
  history?: HistoryLogEntry[];
  currency?: string;
}

interface ResolvedSupplier {
  supplierId: string;
  supplierName: string;
  category: string;
  contactPerson: string;
  phone: string;
  defaultPaymentMode: string;
  totalBilled: number;
  balancePayable: number;
}

function buildMasterDirectories(
  staffList: StaffMember[] | undefined,
  salary: StaffSalaryEntry[],
  purchases: PurchaseEntry[]
): {
  resolvedStaff: (StaffMember & { totalPaid: number })[];
  resolvedSuppliers: ResolvedSupplier[];
} {
  // 1. Staff Directory (deduped by employeeName, preserving staffList order)
  const staffMap = new Map<string, StaffMember>();
  (staffList || []).forEach((m) => {
    const key = m.employeeName.trim().toLowerCase();
    if (key && !staffMap.has(key)) {
      staffMap.set(key, { ...m });
    }
  });
  salary.forEach((st, idx) => {
    const key = st.employeeName.trim().toLowerCase();
    if (key && !staffMap.has(key)) {
      const rate =
        st.dailyRate && st.dailyRate > 0
          ? st.dailyRate
          : st.attendanceDays > 0
          ? Math.round(st.baseSalary / st.attendanceDays)
          : st.baseSalary;
      staffMap.set(key, {
        id: `staff-derived-${idx + 1}`,
        employeeId: st.employeeId || `EMP-${String(staffMap.size + 1).padStart(2, '0')}`,
        employeeName: st.employeeName,
        designation: st.designation || 'Staff',
        dailyRate: rate,
        defaultPaymentMode: st.paymentMode || 'Cash',
      });
    }
  });

  const resolvedStaff = Array.from(staffMap.values()).map((member) => {
    const totalPaid = salary
      .filter(
        (s) =>
          s.employeeName.trim().toLowerCase() === member.employeeName.trim().toLowerCase() &&
          s.paymentStatus === 'Paid'
      )
      .reduce((acc, s) => acc + s.netPayable, 0);
    return { ...member, totalPaid };
  });

  // 2. Suppliers Directory (deduped from Purchase Register)
  const supplierMap = new Map<string, ResolvedSupplier>();
  purchases.forEach((p) => {
    const name = p.supplierName.trim();
    const key = name.toLowerCase();
    if (!key) return;
    const existing = supplierMap.get(key);
    if (existing) {
      existing.totalBilled += p.totalAmount;
      existing.balancePayable += p.balanceDue;
    } else {
      supplierMap.set(key, {
        supplierId: `SUP-${String(supplierMap.size + 1).padStart(2, '0')}`,
        supplierName: name,
        category: p.category || 'General Wholesale',
        contactPerson: '',
        phone: '',
        defaultPaymentMode: p.paymentMode || 'Cash',
        totalBilled: p.totalAmount,
        balancePayable: p.balanceDue,
      });
    }
  });

  return {
    resolvedStaff,
    resolvedSuppliers: Array.from(supplierMap.values()),
  };
}

// ============================================================================
// 1. IN-APP PREVIEW WORKBOOK BUILDER (SheetJS structure for ExcelPreviewModal)
// ============================================================================
export function buildExcelWorkbook(data: ExcelWorkbookData): XLSX.WorkBook {
  const {
    company,
    dayBook,
    sales,
    purchases,
    salary,
    loans,
    cheques,
    expenses,
    history = [],
  } = data;
  const wb = XLSX.utils.book_new();

  const totalSalesVal = sales.reduce((acc, s) => acc + s.totalAmount, 0);
  const totalPurchasesVal = purchases.reduce((acc, p) => acc + p.totalAmount, 0);
  const totalExpensesVal = expenses.reduce((acc, e) => acc + e.amount, 0);
  const totalPayrollVal = salary.reduce((acc, s) => acc + s.netPayable, 0);
  const totalReceivables = sales.reduce((acc, s) => acc + s.balanceDue, 0);
  const totalPayables = purchases.reduce((acc, p) => acc + p.balanceDue, 0);

  // 1. DASHBOARD
  const dashRows: (string | number)[][] = [
    [company.name.toUpperCase(), '', ''],
    [company.tagline, '', ''],
    [`Financial Status Report as of: ${new Date().toLocaleDateString()}`, '', ''],
    ['', '', ''],
    ['EXECUTIVE FINANCIAL SUMMARY', 'VALUE', 'FORMULA REFERENCE'],
    ['Opening Cash Balance', company.openingCash, "='Day Book'!B4"],
    ['Opening Bank Balance', company.openingBank, "='Day Book'!B5"],
    ['Total Sales (Revenue)', totalSalesVal, "='Sales Register'!B4"],
    ['Total Purchases (COGS)', totalPurchasesVal, "='Purchase Register'!B4"],
    ['Total Daily Expenses', totalExpensesVal, "='Daily Expenses'!B4"],
    ['Total Staff Payroll', totalPayrollVal, "='Staff Salary'!F4"],
    ['Gross Operating Profit (Sales - Purchases)', totalSalesVal - totalPurchasesVal, '=B8-B9'],
    [
      'Net Profit (Gross - Expenses - Salary)',
      totalSalesVal - totalPurchasesVal - totalExpensesVal - totalPayrollVal,
      '=B12-B10-B11',
    ],
    ['', '', ''],
    ['BALANCE SHEET & LIABILITIES SUMMARY', 'VALUE', 'NOTES'],
    ['Accounts Receivable (Customer Dues)', totalReceivables, "='Sales Register'!F4"],
    ['Accounts Payable (Supplier Dues)', totalPayables, "='Purchase Register'!F4"],
    [
      'Total Outstanding Loans',
      loans.reduce((acc, l) => acc + l.remainingPrincipal, 0),
      "='Loans & EMI'!H4",
    ],
    [
      'Cheques Pending Clearance (Received)',
      cheques
        .filter((c) => c.type === 'Received' && c.status === 'Pending')
        .reduce((acc, c) => acc + c.amount, 0),
      "='Cheques Register'!D4",
    ],
    [
      'Cheques Issued Pending Debit',
      cheques
        .filter((c) => c.type === 'Issued' && c.status === 'Pending')
        .reduce((acc, c) => acc + c.amount, 0),
      "='Cheques Register'!F4",
    ],
  ];
  const wsDash = XLSX.utils.aoa_to_sheet(dashRows);
  wsDash['!cols'] = [{ wch: 40 }, { wch: 22 }, { wch: 35 }];
  XLSX.utils.book_append_sheet(wb, wsDash, 'Dashboard');

  // 2. DAY BOOK
  let currentCash = company.openingCash;
  let currentBank = company.openingBank;
  const dbRows: (string | number)[][] = [
    [`${company.name} - DAY BOOK & RUNNING CASH/BANK LEDGER`],
    [
      'Date',
      'Voucher No',
      'Particulars / Description',
      'Party Name',
      'Account Type',
      'Cash In (+)',
      'Cash Out (-)',
      'Running Cash Bal',
      'Bank In (+)',
      'Bank Out (-)',
      'Running Bank Bal',
      'Remarks',
    ],
    [
      'Opening Balance',
      'OPENING',
      'Opening Cash & Bank Reserves',
      company.name,
      'Capital',
      0,
      0,
      currentCash,
      0,
      0,
      currentBank,
      'System Opening',
    ],
  ];
  dayBook.forEach((row) => {
    currentCash = currentCash + row.cashIn - row.cashOut;
    currentBank = currentBank + row.bankIn - row.bankOut;
    dbRows.push([
      row.date,
      row.voucherNo,
      row.particulars,
      row.partyName,
      row.accountType,
      row.cashIn,
      row.cashOut,
      currentCash,
      row.bankIn,
      row.bankOut,
      currentBank,
      row.remarks,
    ]);
  });
  dbRows.push([
    'TOTAL / CLOSING',
    '',
    'Total Inflows, Outflows & Closing Balances',
    '',
    '',
    `=SUM(F4:F${dbRows.length})`,
    `=SUM(G4:G${dbRows.length})`,
    currentCash,
    `=SUM(I4:I${dbRows.length})`,
    `=SUM(J4:J${dbRows.length})`,
    currentBank,
    'Verified Balanced',
  ]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dbRows), 'Day Book');

  // 3. SALES REGISTER
  const salesRows: (string | number)[][] = [
    [`${company.name} - SALES REGISTER & RECEIVABLES`],
    [
      'Invoice No',
      'Date',
      'Customer Name',
      'Contact No',
      'Items Description',
      'Quantity',
      'Unit Price',
      'Subtotal',
      'Tax %',
      'Tax Amount',
      'Total Amount',
      'Amount Paid',
      'Balance Due',
      'Payment Status',
      'Due Date',
    ],
  ];
  sales.forEach((s) => {
    salesRows.push([
      s.invoiceNo,
      s.date,
      s.customerName,
      s.contactNo,
      s.itemsDescription,
      s.quantity,
      s.unitPrice,
      s.subtotal,
      s.taxPercent,
      s.taxAmount,
      s.totalAmount,
      s.amountPaid,
      s.balanceDue,
      s.paymentStatus,
      s.dueDate,
    ]);
  });
  const lastSalesIndex = salesRows.length;
  salesRows.push([
    'TOTALS',
    '',
    '',
    '',
    '',
    `=SUM(F3:F${lastSalesIndex})`,
    '',
    `=SUM(H3:H${lastSalesIndex})`,
    '',
    `=SUM(J3:J${lastSalesIndex})`,
    `=SUM(K3:K${lastSalesIndex})`,
    `=SUM(L3:L${lastSalesIndex})`,
    `=SUM(M3:M${lastSalesIndex})`,
    '',
    '',
  ]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(salesRows), 'Sales Register');

  // 4. PURCHASE REGISTER
  const purchaseRows: (string | number)[][] = [
    [`${company.name} - PURCHASE REGISTER & SUPPLIER PAYABLES`],
    [
      'Bill / PO No',
      'Date',
      'Supplier / Manufacturer',
      'Category',
      'Items Description',
      'Total Amount',
      'Amount Paid',
      'Balance Due',
      'Payment Status',
      'Due Date',
      'Payment Mode',
    ],
  ];
  purchases.forEach((p) => {
    purchaseRows.push([
      p.billNo,
      p.date,
      p.supplierName,
      p.category,
      p.itemsDescription,
      p.totalAmount,
      p.amountPaid,
      p.balanceDue,
      p.paymentStatus,
      p.dueDate,
      p.paymentMode,
    ]);
  });
  const lastPurIndex = purchaseRows.length;
  purchaseRows.push([
    'TOTALS',
    '',
    '',
    '',
    '',
    `=SUM(F3:F${lastPurIndex})`,
    `=SUM(G3:G${lastPurIndex})`,
    `=SUM(H3:H${lastPurIndex})`,
    '',
    '',
    '',
  ]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(purchaseRows), 'Purchase Register');

  // 5. STAFF SALARY
  const salaryRows: (string | number)[][] = [
    [`${company.name} - DAILY STAFF SALARY & PAYROLL REGISTER`],
    [
      'Employee ID',
      'Staff Name',
      'Designation',
      'Date / Period',
      'Daily Rate',
      'Days Worked',
      'Earned (Rate*Days)',
      'Overtime / Bonus',
      'Advances / Deductions',
      'Net Payable',
      'Status',
      'Payment Date',
      'Payment Mode',
    ],
  ];
  salary.forEach((st) => {
    const rate =
      st.dailyRate && st.dailyRate > 0
        ? st.dailyRate
        : st.attendanceDays > 0
        ? Math.round(st.baseSalary / st.attendanceDays)
        : st.baseSalary;
    salaryRows.push([
      st.employeeId,
      st.employeeName,
      st.designation,
      st.monthYear,
      rate,
      st.attendanceDays,
      st.baseSalary,
      st.overtimeBonus,
      st.advanceDeductions,
      st.netPayable,
      st.paymentStatus,
      st.paymentDate,
      st.paymentMode,
    ]);
  });
  const lastSalIndex = salaryRows.length;
  salaryRows.push([
    'TOTALS',
    '',
    '',
    '',
    '',
    `=SUM(F3:F${lastSalIndex})`,
    `=SUM(G3:G${lastSalIndex})`,
    `=SUM(H3:H${lastSalIndex})`,
    `=SUM(I3:I${lastSalIndex})`,
    `=SUM(J3:J${lastSalIndex})`,
    '',
    '',
    '',
  ]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(salaryRows), 'Staff Salary');

  // 6. LOANS & EMI
  const loanRows: (string | number)[][] = [
    [`${company.name} - BUSINESS LOANS & EMI SCHEDULE`],
    [
      'Loan ID',
      'Lender / Bank',
      'Loan Category',
      'Principal Amount',
      'Interest Rate (%)',
      'Tenure (Mos)',
      'Monthly EMI',
      'Total Paid',
      'Remaining Principal',
      'Start Date',
      'Next Due Date',
      'Status',
    ],
  ];
  loans.forEach((l) => {
    loanRows.push([
      l.loanNo,
      l.lenderName,
      l.loanType,
      l.principalAmount,
      l.interestRateAnnual,
      l.tenureMonths,
      l.monthlyEMI,
      l.totalPaid,
      l.remainingPrincipal,
      l.startDate,
      l.nextDueDate,
      l.status,
    ]);
  });
  const lastLoanIndex = loanRows.length;
  loanRows.push([
    'TOTALS',
    '',
    '',
    `=SUM(D3:D${lastLoanIndex})`,
    '',
    '',
    `=SUM(G3:G${lastLoanIndex})`,
    `=SUM(H3:H${lastLoanIndex})`,
    `=SUM(I3:I${lastLoanIndex})`,
    '',
    '',
    '',
  ]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(loanRows), 'Loans & EMI');

  // 7. CHEQUES REGISTER
  const chequeRows: (string | number)[][] = [
    [`${company.name} - CHEQUES & POST-DATED INSTRUMENTS REGISTER`],
    [
      'Cheque No',
      'Bank Name',
      'Party Name',
      'Type',
      'Issue Date',
      'Clearing / Due Date',
      'Amount',
      'Status',
      'Notes / Reference',
    ],
  ];
  cheques.forEach((c) => {
    chequeRows.push([
      c.chequeNo,
      c.bankName,
      c.partyName,
      c.type,
      c.issueDate,
      c.dueDate,
      c.amount,
      c.status,
      c.notes,
    ]);
  });
  const lastChqIndex = chequeRows.length;
  chequeRows.push(['TOTALS', '', '', '', '', '', `=SUM(G3:G${lastChqIndex})`, '', '']);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(chequeRows), 'Cheques Register');

  // 8. DAILY EXPENSES
  const expenseRows: (string | number)[][] = [
    [`${company.name} - DAILY OPERATIONAL EXPENSES`],
    [
      'Date',
      'Voucher No',
      'Expense Category',
      'Description',
      'Paid To',
      'Amount',
      'Payment Mode',
      'Approved By',
    ],
  ];
  expenses.forEach((e) => {
    expenseRows.push([
      e.date,
      e.voucherNo,
      e.category,
      e.description,
      e.paidTo,
      e.amount,
      e.paymentMode,
      e.approvedBy,
    ]);
  });
  const lastExpIndex = expenseRows.length;
  expenseRows.push(['TOTALS', '', '', '', '', `=SUM(F3:F${lastExpIndex})`, '', '']);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(expenseRows), 'Daily Expenses');

  // 9. ACTIVITY HISTORY
  if (history.length > 0) {
    const historyRows: (string | number)[][] = [
      [`${company.name} - ACTIVITY AUDIT TRAIL & TRANSACTION HISTORY`],
      [
        'Timestamp',
        'Action Type',
        'Module / Sheet',
        'Ref / Voucher #',
        'Party / Subject',
        'Activity Details',
        'Amount Impacted',
        'Operator / User',
      ],
    ];
    history.forEach((h) => {
      historyRows.push([
        h.timestamp,
        h.action,
        h.module,
        h.referenceNo || '-',
        h.partyOrSubject,
        h.details,
        h.amount !== undefined ? h.amount : '-',
        h.user,
      ]);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(historyRows), 'Activity History');
  }

  // 10. MONTHLY REPORTS
  const monthlySummary = aggregateMonthlyFinancials(dayBook, sales, expenses);
  if (monthlySummary.length > 0) {
    const monthlyRows: (string | number)[][] = [
      [`${company.name} - MONTH-OVER-MONTH FINANCIAL PERFORMANCE REPORT`],
      [
        'Month',
        'Sales Revenue',
        'Sales MoM %',
        'Day Book Inflow',
        'Day Book Outflow',
        'Net Cash Flow',
        'Daily Expenses',
        'Net Surplus (Sales - Exp)',
      ],
    ];
    monthlySummary.forEach((m) => {
      monthlyRows.push([
        m.monthLabel,
        m.salesRevenue,
        m.salesMoM !== null ? `${m.salesMoM >= 0 ? '+' : ''}${m.salesMoM.toFixed(1)}%` : '-',
        m.dayBookInflow,
        m.dayBookOutflow,
        m.netCashFlow,
        m.expensesTotal,
        m.netSurplus,
      ]);
    });
    const lastMonthlyIdx = monthlyRows.length;
    monthlyRows.push([
      'TOTALS',
      `=SUM(B3:B${lastMonthlyIdx})`,
      '',
      `=SUM(D3:D${lastMonthlyIdx})`,
      `=SUM(E3:E${lastMonthlyIdx})`,
      `=SUM(F3:F${lastMonthlyIdx})`,
      `=SUM(G3:G${lastMonthlyIdx})`,
      `=SUM(H3:H${lastMonthlyIdx})`,
    ]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(monthlyRows), 'Monthly Reports');
  }

  // 10. STAFF DETAILS & SUPPLIERS MASTER SHEETS (for In-App Preview)
  const { resolvedStaff, resolvedSuppliers } = buildMasterDirectories(
    data.staffList,
    salary,
    purchases
  );
  const staffDirRows: (string | number)[][] = [
    [`${company.name} - STAFF DETAILS MASTER DIRECTORY`],
    ['Staff ID', 'Staff Name', 'Designation', 'Daily Rate', 'Default Payment Mode', 'Status', 'Total Paid'],
    ...resolvedStaff.map((m) => [
      m.employeeId,
      m.employeeName,
      m.designation,
      m.dailyRate,
      m.defaultPaymentMode,
      'Active',
      m.totalPaid,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(staffDirRows), 'Staff Details');

  const supplierDirRows: (string | number)[][] = [
    [`${company.name} - SUPPLIERS MASTER DIRECTORY`],
    ['Supplier ID', 'Supplier Name', 'Product Category', 'Default Payment Mode', 'Total Billed', 'Balance Payable'],
    ...resolvedSuppliers.map((sup) => [
      sup.supplierId,
      sup.supplierName,
      sup.category,
      sup.defaultPaymentMode,
      sup.totalBilled,
      sup.balancePayable,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(supplierDirRows), 'Suppliers');

  return wb;
}

// ============================================================================
// 2. INTERACTIVE DAILY TRACKER EXCEL (.xlsx) EXPORTER (ExcelJS)
//    - Top Live Summary KPI Bar (Rows 4-5) so typing new rows downward NEVER hits a totals row
//    - 40+ Pre-formatted ready-to-type blank rows INSIDE every Excel Table
//    - Live formulas copied into EVERY blank row (blank until user types!)
//    - Real Excel Data Validation dropdowns on Category, Type, Payment Mode, Status
//    - Real Excel Dates + Dynamic SUMIFS Monthly Reports
// ============================================================================

const COLORS = {
  brandDark: 'FF0F172A',
  emeraldDark: 'FF065F46',
  emeraldSoft: 'FFECFDF5',
  emeraldText: 'FF047857',
  blueDark: 'FF1E3A8A',
  blueSoft: 'FFEFF6FF',
  blueText: 'FF1D4ED8',
  amberSoft: 'FFFFFBEB',
  amberText: 'FFB45309',
  inputYellow: 'FFFEF9C3',
  roseSoft: 'FFFFF1F2',
  roseText: 'FFBE123C',
  indigoDark: 'FF312E81',
  violetDark: 'FF4C1D95',
  violetSoft: 'FFF5F3FF',
  amberDark: 'FF92400E',
  skyDark: 'FF075985',
  roseDark: 'FF9F1239',
  slateHeader: 'FF1E293B',
  slateSub: 'FFF1F5F9',
  slateZebra: 'FFF8FAFC',
  autoFormulaTint: 'FFF0FDF4',
  autoBlueTint: 'FFEFF6FF',
  borderLight: 'FFCBD5E1',
  borderDark: 'FF475569',
  white: 'FFFFFFFF',
  textDark: 'FF0F172A',
  textMuted: 'FF475569',
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: COLORS.borderLight } },
  left: { style: 'thin', color: { argb: COLORS.borderLight } },
  bottom: { style: 'thin', color: { argb: COLORS.borderLight } },
  right: { style: 'thin', color: { argb: COLORS.borderLight } },
};

const TOTALS_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: COLORS.borderDark } },
  left: { style: 'thin', color: { argb: COLORS.borderLight } },
  bottom: { style: 'double', color: { argb: COLORS.borderDark } },
  right: { style: 'thin', color: { argb: COLORS.borderLight } },
};

const SUMMARY_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: COLORS.borderDark } },
  left: { style: 'thin', color: { argb: COLORS.borderLight } },
  bottom: { style: 'thin', color: { argb: COLORS.borderDark } },
  right: { style: 'thin', color: { argb: COLORS.borderLight } },
};

const DATE_FMT = 'yyyy-mm-dd';
const INT_FMT = '#,##0';
const PCT_FMT = '0.0%';
const TRACKER_MAX_ROW = 500;

function getCurrencyFormat(symbol: string): string {
  const safe = (symbol || 'Rs.').replace(/"/g, '');
  const prefix = safe.length > 1 && !safe.endsWith(' ') ? `${safe} ` : safe;
  return `"${prefix}"#,##0.00;-"${prefix}"#,##0.00;"-"`;
}

function toExcelDate(dateStr?: string): Date | string | null {
  if (!dateStr) return null;
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  }
  return dateStr;
}

function colIndexToLetter(colIdx: number): string {
  let letter = '';
  let n = colIdx;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function setupTrackerBanner(
  ws: ExcelJS.Worksheet,
  colCount: number,
  title: string,
  subtitle: string,
  bannerColor: string,
  freezeRow: number = 7
) {
  const lastCol = colIndexToLetter(colCount);

  ws.mergeCells(`A1:${lastCol}1`);
  const titleCell = ws.getCell('A1');
  titleCell.value = title;
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLORS.white } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bannerColor } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 30;

  ws.mergeCells(`A2:${lastCol}2`);
  const subCell = ws.getCell('A2');
  subCell.value = subtitle;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: COLORS.textMuted } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateSub } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 20;

  ws.getRow(3).height = 7;

  ws.views = [{ state: 'frozen', ySplit: freezeRow, showGridLines: true }];
  ws.pageSetup = {
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9,
  };
}

function setSummaryPair(
  ws: ExcelJS.Worksheet,
  rowIdx: number,
  labelCol: number,
  valCol: number,
  label: string,
  value: ExcelJS.CellValue,
  numFmt: string,
  options?: {
    isEditable?: boolean;
    fillArgb?: string;
    valueColorArgb?: string;
  }
) {
  const row = ws.getRow(rowIdx);
  row.height = 24;
  const lCell = row.getCell(labelCol);
  const vCell = row.getCell(valCol);

  lCell.value = label;
  lCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.textMuted } };
  lCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: options?.fillArgb || COLORS.slateSub },
  };
  lCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  lCell.border = SUMMARY_BORDER;
  lCell.protection = { locked: true };

  vCell.value = value;
  vCell.font = {
    name: 'Calibri',
    size: 11,
    bold: true,
    color: { argb: options?.valueColorArgb || COLORS.textDark },
  };
  vCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: {
      argb: options?.isEditable ? COLORS.inputYellow : options?.fillArgb || COLORS.white,
    },
  };
  vCell.alignment = { vertical: 'middle', horizontal: 'right' };
  vCell.numFmt = numFmt;
  vCell.border = SUMMARY_BORDER;
  vCell.protection = { locked: !options?.isEditable };
}

function applyDropdownValidation(
  ws: ExcelJS.Worksheet,
  colLetter: string,
  startRow: number,
  endRow: number,
  options: string[]
) {
  const formula = `"${options.join(',')}"`;
  for (let r = startRow; r <= endRow; r++) {
    ws.getCell(`${colLetter}${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [formula],
      showErrorMessage: false,
    };
  }
}

function applyRangeDropdownValidation(
  ws: ExcelJS.Worksheet,
  colLetter: string,
  startRow: number,
  endRow: number,
  rangeFormula: string,
  options?: {
    showWarning?: boolean;
    errorTitle?: string;
    errorMessage?: string;
  }
) {
  const showWarning = options?.showWarning ?? false;
  for (let r = startRow; r <= endRow; r++) {
    ws.getCell(`${colLetter}${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [rangeFormula],
      showErrorMessage: showWarning,
      errorStyle: showWarning ? 'warning' : 'information',
      errorTitle: options?.errorTitle || 'Select from Master List',
      error:
        options?.errorMessage ||
        'Value is not in the linked master sheet. Add it there first or click Yes to keep it.',
    };
  }
}

async function protectTrackerSheet(ws: ExcelJS.Worksheet) {
  await ws.protect('12345678', {
    selectLockedCells: true,
    selectUnlockedCells: true,
    formatCells: false,
    formatColumns: true,
    formatRows: true,
    insertColumns: false,
    insertRows: false,
    insertHyperlinks: false,
    deleteColumns: false,
    deleteRows: false,
    sort: true,
    autoFilter: true,
    pivotTables: false,
  });
}

function applyStatusStyle(cell: ExcelJS.Cell, status: string) {
  const normalized = status.toLowerCase();
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
  if (
    normalized === 'paid' ||
    normalized === 'cleared' ||
    normalized === 'active' ||
    normalized === 'received' ||
    normalized === 'add'
  ) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.emeraldSoft } };
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.emeraldText } };
  } else if (
    normalized === 'partial' ||
    normalized === 'pending' ||
    normalized === 'update' ||
    normalized === 'status_change'
  ) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.amberSoft } };
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.amberText } };
  } else if (
    normalized === 'unpaid' ||
    normalized === 'bounced' ||
    normalized === 'overdue' ||
    normalized === 'cancelled' ||
    normalized === 'delete' ||
    normalized === 'issued'
  ) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.roseSoft } };
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.roseText } };
  }
}

interface TrackerColumn {
  header: string;
  width: number;
  align?: 'left' | 'center' | 'right';
  numFmt?: string;
  isFormulaCol?: boolean;
  formulaTint?: string;
}

function addTrackerTable(
  ws: ExcelJS.Worksheet,
  tableName: string,
  headerRowIdx: number,
  columns: TrackerColumn[],
  existingRows: (string | number | Date | null)[][],
  blankEntryRows: number,
  theme:
    | 'TableStyleMedium9'
    | 'TableStyleMedium7'
    | 'TableStyleMedium11'
    | 'TableStyleMedium13'
    | 'TableStyleMedium10'
    | 'TableStyleMedium2',
  headerFillArgb: string,
  allowEditing: boolean = true
): {
  firstDataRowIdx: number;
  lastFilledRowIdx: number;
  lastTableRowIdx: number;
} {
  // Set generous column widths so filter buttons never clip header text
  columns.forEach((col, i) => {
    ws.getColumn(i + 1).width = col.width;
  });

  const emptyRowTemplate = columns.map(() => null);
  const totalBlankCount = Math.max(blankEntryRows, existingRows.length === 0 ? 25 : 0);
  const allRows: (string | number | Date | null)[][] = [
    ...existingRows,
    ...Array.from({ length: totalBlankCount }, () => [...emptyRowTemplate]),
  ];

  ws.addTable({
    name: tableName,
    ref: `A${headerRowIdx}`,
    headerRow: true,
    totalsRow: false,
    style: {
      theme,
      showRowStripes: true,
      showFirstColumn: false,
      showLastColumn: false,
    },
    columns: columns.map((c) => ({
      name: c.header,
      filterButton: true,
    })),
    rows: allRows,
  });

  // Style Header Row (Always Locked)
  const headerRow = ws.getRow(headerRowIdx);
  headerRow.height = 28;
  columns.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: COLORS.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerFillArgb } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: col.align || 'left',
      wrapText: true,
    };
    cell.border = THIN_BORDER;
    cell.protection = { locked: true };
  });

  const firstDataRowIdx = headerRowIdx + 1;
  const lastFilledRowIdx = headerRowIdx + existingRows.length;
  const lastTableRowIdx = headerRowIdx + allRows.length;

  // Style all rows (filled + blank ready-to-type rows) and unlock ONLY input cells
  for (let r = firstDataRowIdx; r <= lastTableRowIdx; r++) {
    const row = ws.getRow(r);
    row.height = 22;
    const isAlt = (r - firstDataRowIdx) % 2 === 1;
    columns.forEach((col, idx) => {
      const cell = row.getCell(idx + 1);
      cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.textDark } };
      if (col.isFormulaCol) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: col.formulaTint || COLORS.autoFormulaTint },
        };
      } else if (isAlt) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateZebra } };
      }
      cell.alignment = {
        vertical: 'middle',
        horizontal: col.align || 'left',
      };
      if (col.numFmt) {
        cell.numFmt = col.numFmt;
      }
      cell.border = THIN_BORDER;
      cell.protection = { locked: !allowEditing || Boolean(col.isFormulaCol) };
    });
  }

  return { firstDataRowIdx, lastFilledRowIdx, lastTableRowIdx };
}

export async function buildFormattedExcelBuffer(data: ExcelWorkbookData): Promise<ArrayBuffer> {
  const {
    company,
    dayBook,
    sales,
    purchases,
    salary,
    loans,
    cheques,
    expenses,
    history = [],
  } = data;

  const currencySymbol = data.currency || company.currencySymbol || 'Rs.';
  const curFmt = getCurrencyFormat(currencySymbol);
  const trackerHint = `PROTECTED TRACKER: Type only in unlocked white entry cells  |  Shaded formula columns & totals are locked and calculate automatically`;

  const { resolvedStaff, resolvedSuppliers } = buildMasterDirectories(
    data.staffList,
    salary,
    purchases
  );
  const STAFF_BLANK_ROWS = 40;
  const SUPPLIER_BLANK_ROWS = 40;
  const STAFF_MAX_ROW = 7 + resolvedStaff.length + STAFF_BLANK_ROWS;
  const SUPPLIER_MAX_ROW = 7 + resolvedSuppliers.length + SUPPLIER_BLANK_ROWS;
  const STAFF_NAME_RANGE = `'Staff Details'!$B$8:$B$${STAFF_MAX_ROW}`;
  const SUPPLIER_NAME_RANGE = `'Suppliers'!$B$8:$B$${SUPPLIER_MAX_ROW}`;

  const WorkbookCtor =
    (ExcelJS as unknown as {
      Workbook?: typeof ExcelJS.Workbook;
      default?: { Workbook?: typeof ExcelJS.Workbook };
    }).Workbook ||
    (ExcelJS as unknown as { default?: { Workbook?: typeof ExcelJS.Workbook } }).default
      ?.Workbook;
  if (!WorkbookCtor) {
    throw new Error('ExcelJS Workbook constructor unavailable');
  }
  const wb = new WorkbookCtor();
  let officialLogoImageId: number | undefined;
  try {
    const logoResponse = await fetch(`${import.meta.env.BASE_URL}assets/rss_account_ledger_logo_only.png`);
    if (logoResponse.ok) {
      const logoBlob = await logoResponse.blob();
      const logoDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Unable to read report logo.'));
        reader.readAsDataURL(logoBlob);
      });
      officialLogoImageId = wb.addImage({ base64: logoDataUrl, extension: 'png' });
    }
  } catch {
    // Keep workbook export available if the branding asset cannot be loaded.
  }
  wb.creator = company.name;
  wb.lastModifiedBy = company.name;
  wb.created = new Date();
  wb.modified = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  // Tab Order: Dashboard -> Day Book (Auto-Synced) -> Direct Cash & Bank -> Monthly Reports -> Sales -> Purchases -> Staff Salary -> Loans -> Cheques -> Expenses -> Staff Details -> Suppliers -> Activity History -> _DayBookSync (hidden)
  const wsDash = wb.addWorksheet('Dashboard', {
    properties: { tabColor: { argb: 'FF047857' } },
  });
  const wsDayBook = wb.addWorksheet('Day Book', {
    properties: { tabColor: { argb: 'FF0F766E' } },
  });
  const wsDirectCB = wb.addWorksheet('Direct Cash & Bank', {
    properties: { tabColor: { argb: 'FF0284C7' } },
  });
  const wsMonthly = wb.addWorksheet('Monthly Reports', {
    properties: { tabColor: { argb: 'FF1D4ED8' } },
  });
  const wsSales = wb.addWorksheet('Sales Register', {
    properties: { tabColor: { argb: 'FF059669' } },
  });
  const wsPurchases = wb.addWorksheet('Purchase Register', {
    properties: { tabColor: { argb: 'FF4338CA' } },
  });
  const wsSalary = wb.addWorksheet('Staff Salary', {
    properties: { tabColor: { argb: 'FF6D28D9' } },
  });
  const wsLoans = wb.addWorksheet('Loans & EMI', {
    properties: { tabColor: { argb: 'FFD97706' } },
  });
  const wsCheques = wb.addWorksheet('Cheques Register', {
    properties: { tabColor: { argb: 'FF0369A1' } },
  });
  const wsExpenses = wb.addWorksheet('Daily Expenses', {
    properties: { tabColor: { argb: 'FFBE123C' } },
  });
  const wsStaffDetails = wb.addWorksheet('Staff Details', {
    properties: { tabColor: { argb: 'FF0D9488' } },
  });
  const wsSuppliers = wb.addWorksheet('Suppliers', {
    properties: { tabColor: { argb: 'FF4F46E5' } },
  });
  const wsCustomers = wb.addWorksheet('Customers', {
    properties: { tabColor: { argb: 'FF2563EB' } },
  });
  const wsHistory = wb.addWorksheet('Activity History', {
    properties: { tabColor: { argb: 'FF475569' } },
  });
  const wsSync = wb.addWorksheet('_DayBookSync', {
    state: 'hidden',
  });

  // ==========================================================================
  // 1. DIRECT CASH & BANK SHEET (CONTRA, CAPITAL & MISC DIRECT ENTRIES ONLY)
  //    All Sales, Purchase, Expense, Salary, Loan & Cheque payments auto-sync
  //    to Day Book without re-entering! Put only Contra / Capital / Misc here.
  // ==========================================================================
  const directEntries = dayBook.filter((d) => {
    if (d.accountType === 'Contra (Cash/Bank)' || d.accountType === 'Capital/Misc') {
      return true;
    }
    const partyLow = d.partyName.trim().toLowerCase();
    const inflow = d.cashIn + d.bankIn;
    const outflow = d.cashOut + d.bankOut;

    const dupSale = sales.some(
      (s) =>
        s.amountPaid > 0 &&
        ((s.customerName.trim().toLowerCase() === partyLow && Math.abs(s.amountPaid - inflow) < 0.01) ||
          d.voucherNo.includes(s.invoiceNo.replace('INV-', '')))
    );
    if (dupSale && (d.accountType === 'Sales' || d.accountType === 'Customer Receipt')) return false;

    const dupPur = purchases.some(
      (p) =>
        p.amountPaid > 0 &&
        ((p.supplierName.trim().toLowerCase() === partyLow && Math.abs(p.amountPaid - outflow) < 0.01) ||
          d.voucherNo.includes(p.billNo.replace('PO-', '')))
    );
    if (dupPur && (d.accountType === 'Purchase' || d.accountType === 'Vendor Payment')) return false;

    const dupExp = expenses.some(
      (e) =>
        e.voucherNo === d.voucherNo ||
        (d.accountType === 'Expense' && e.date === d.date && Math.abs(e.amount - outflow) < 0.01)
    );
    if (dupExp) return false;

    const dupSal = salary.some(
      (st) =>
        d.accountType === 'Salary' &&
        (d.voucherNo === `SAL-${st.employeeId}` ||
          (st.employeeName.trim().toLowerCase() === partyLow && Math.abs(st.netPayable - outflow) < 0.01))
    );
    if (dupSal) return false;

    const dupChq = cheques.some((c) => c.status === 'Cleared' && c.chequeNo === d.voucherNo);
    if (dupChq) return false;

    return true;
  });

  const directCols: TrackerColumn[] = [
    { header: 'Date', width: 15, align: 'center', numFmt: DATE_FMT },
    { header: 'Voucher No', width: 16, align: 'center' },
    { header: 'Particulars / Description', width: 40, align: 'left' },
    { header: 'Party Name', width: 28, align: 'left' },
    { header: 'Account Type', width: 22, align: 'left' },
    { header: 'Cash In (+)', width: 17, align: 'right', numFmt: curFmt },
    { header: 'Cash Out (-)', width: 17, align: 'right', numFmt: curFmt },
    { header: 'Bank In (+)', width: 17, align: 'right', numFmt: curFmt },
    { header: 'Bank Out (-)', width: 17, align: 'right', numFmt: curFmt },
    { header: 'Remarks', width: 32, align: 'left' },
  ];
  setupTrackerBanner(
    wsDirectCB,
    directCols.length,
    `${company.name.toUpperCase()} — DIRECT CASH & BANK / CONTRA ENTRIES`,
    'Enter Contra (Cash <-> Bank), Owner Capital, or Misc Receipts/Payments here -> Auto-syncs to "Day Book"! (Do NOT re-enter Sales/Purchases/Expenses/Salary/Loans/Cheques here)',
    COLORS.skyDark,
    7
  );

  const dirCashIn = directEntries.reduce((a, d) => a + d.cashIn, 0);
  const dirCashOut = directEntries.reduce((a, d) => a + d.cashOut, 0);
  const dirBankIn = directEntries.reduce((a, d) => a + d.bankIn, 0);
  const dirBankOut = directEntries.reduce((a, d) => a + d.bankOut, 0);

  setSummaryPair(
    wsDirectCB,
    4,
    1,
    2,
    'Direct Cash In',
    { formula: `SUM(F8:F${TRACKER_MAX_ROW})`, result: dirCashIn },
    curFmt,
    { valueColorArgb: COLORS.emeraldText }
  );
  setSummaryPair(
    wsDirectCB,
    4,
    3,
    4,
    'Direct Cash Out',
    { formula: `SUM(G8:G${TRACKER_MAX_ROW})`, result: dirCashOut },
    curFmt,
    { valueColorArgb: COLORS.roseText }
  );
  setSummaryPair(
    wsDirectCB,
    4,
    5,
    6,
    'Direct Bank In',
    { formula: `SUM(H8:H${TRACKER_MAX_ROW})`, result: dirBankIn },
    curFmt,
    { valueColorArgb: COLORS.emeraldText }
  );
  setSummaryPair(
    wsDirectCB,
    4,
    7,
    8,
    'Direct Bank Out',
    { formula: `SUM(I8:I${TRACKER_MAX_ROW})`, result: dirBankOut },
    curFmt,
    { valueColorArgb: COLORS.roseText }
  );
  wsDirectCB.getRow(5).height = 6;
  wsDirectCB.getRow(6).height = 6;

  const directRowsData = directEntries.map((row) => [
    toExcelDate(row.date),
    row.voucherNo,
    row.particulars,
    row.partyName,
    row.accountType,
    row.cashIn > 0 ? row.cashIn : null,
    row.cashOut > 0 ? row.cashOut : null,
    row.bankIn > 0 ? row.bankIn : null,
    row.bankOut > 0 ? row.bankOut : null,
    row.remarks,
  ]);
  const dirRange = addTrackerTable(
    wsDirectCB,
    'Tbl_DirectCashBank',
    7,
    directCols,
    directRowsData,
    40,
    'TableStyleMedium9',
    COLORS.skyDark
  );
  applyRangeDropdownValidation(
    wsDirectCB,
    'D',
    dirRange.firstDataRowIdx,
    dirRange.lastTableRowIdx,
    SUPPLIER_NAME_RANGE,
    { showWarning: false }
  );
  applyDropdownValidation(wsDirectCB, 'E', dirRange.firstDataRowIdx, dirRange.lastTableRowIdx, [
    'Contra (Cash/Bank)',
    'Capital/Misc',
    'Customer Receipt',
    'Vendor Payment',
    'Loan',
    'Expense',
    'Sales',
    'Purchase',
    'Salary',
  ]);

  // ==========================================================================
  // 2. SALES REGISTER (35 BLANK ENTRY ROWS + PAYMENT MODE + AUTO-SYNC TO DAY BOOK)
  // ==========================================================================
  const salesCols: TrackerColumn[] = [
    { header: 'Invoice No', width: 16, align: 'center' },
    { header: 'Date', width: 15, align: 'center', numFmt: DATE_FMT },
    { header: 'Customer Name', width: 28, align: 'left' },
    { header: 'Contact No', width: 19, align: 'left' },
    { header: 'Items Description', width: 38, align: 'left' },
    { header: 'Qty', width: 11, align: 'right', numFmt: INT_FMT },
    { header: 'Unit Price', width: 16, align: 'right', numFmt: curFmt },
    { header: 'Subtotal', width: 17, align: 'right', numFmt: curFmt, isFormulaCol: true },
    { header: 'Tax %', width: 12, align: 'right', numFmt: PCT_FMT },
    { header: 'Tax Amount', width: 16, align: 'right', numFmt: curFmt, isFormulaCol: true },
    { header: 'Total Amount', width: 18, align: 'right', numFmt: curFmt, isFormulaCol: true },
    { header: 'Amount Paid', width: 17, align: 'right', numFmt: curFmt },
    {
      header: 'Balance Due',
      width: 17,
      align: 'right',
      numFmt: curFmt,
      isFormulaCol: true,
      formulaTint: COLORS.amberSoft,
    },
    { header: 'Status', width: 15, align: 'center', isFormulaCol: true },
    { header: 'Due Date', width: 15, align: 'center', numFmt: DATE_FMT },
    { header: 'Payment Mode', width: 18, align: 'center' },
  ];
  setupTrackerBanner(
    wsSales,
    salesCols.length,
    `${company.name.toUpperCase()} — SALES REGISTER & CUSTOMER RECEIVABLES TRACKER`,
    trackerHint,
    COLORS.emeraldDark,
    7
  );

  const totalSalesVal = sales.reduce((a, s) => a + s.totalAmount, 0);
  const totalSalesPaid = sales.reduce((a, s) => a + s.amountPaid, 0);
  const totalSalesDue = sales.reduce((a, s) => a + s.balanceDue, 0);

  setSummaryPair(
    wsSales,
    4,
    1,
    2,
    'Total Sales Invoiced',
    { formula: `SUM(K8:K${TRACKER_MAX_ROW})`, result: totalSalesVal },
    curFmt,
    { fillArgb: COLORS.emeraldSoft, valueColorArgb: COLORS.emeraldDark }
  );
  setSummaryPair(
    wsSales,
    4,
    3,
    4,
    'Total Collected',
    { formula: `SUM(L8:L${TRACKER_MAX_ROW})`, result: totalSalesPaid },
    curFmt,
    { valueColorArgb: COLORS.emeraldText }
  );
  setSummaryPair(
    wsSales,
    4,
    5,
    6,
    'Receivables Due',
    { formula: `SUM(M8:M${TRACKER_MAX_ROW})`, result: totalSalesDue },
    curFmt,
    { fillArgb: COLORS.amberSoft, valueColorArgb: COLORS.amberText }
  );
  setSummaryPair(
    wsSales,
    4,
    8,
    9,
    'Total Invoices',
    { formula: `COUNTA(A8:A${TRACKER_MAX_ROW})`, result: sales.length },
    INT_FMT
  );
  wsSales.getRow(5).height = 6;
  wsSales.getRow(6).height = 6;

  const salesPaymentModes = sales.map((s) => {
    const matchedBank = dayBook.some(
      (d) =>
        d.bankIn > 0 &&
        d.partyName.trim().toLowerCase() === s.customerName.trim().toLowerCase() &&
        Math.abs(d.bankIn - s.amountPaid) < 0.01
    );
    return matchedBank ? 'Bank Transfer' : 'Cash';
  });

  const salesRowsData = sales.map((s, idx) => [
    s.invoiceNo,
    toExcelDate(s.date),
    s.customerName,
    s.contactNo,
    s.itemsDescription,
    s.quantity,
    s.unitPrice,
    s.subtotal,
    s.taxPercent / 100,
    s.taxAmount,
    s.totalAmount,
    s.amountPaid,
    s.balanceDue,
    s.paymentStatus,
    toExcelDate(s.dueDate),
    salesPaymentModes[idx],
  ]);
  const sRange = addTrackerTable(
    wsSales,
    'Tbl_SalesRegister',
    7,
    salesCols,
    salesRowsData,
    35,
    'TableStyleMedium7',
    COLORS.emeraldDark
  );

  for (let r = sRange.firstDataRowIdx; r <= sRange.lastTableRowIdx; r++) {
    const idx = r - sRange.firstDataRowIdx;
    const isFilled = idx < sales.length;
    const s = isFilled ? sales[idx] : null;

    wsSales.getCell(`H${r}`).value = {
      formula: `IF(AND(F${r}="",G${r}=""),"",N(F${r})*N(G${r}))`,
      result: s ? s.subtotal : '',
    };
    wsSales.getCell(`J${r}`).value = {
      formula: `IF(H${r}="","",N(H${r})*N(I${r}))`,
      result: s ? s.taxAmount : '',
    };
    wsSales.getCell(`K${r}`).value = {
      formula: `IF(H${r}="","",N(H${r})+N(J${r}))`,
      result: s ? s.totalAmount : '',
    };
    wsSales.getCell(`K${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.textDark } };
    wsSales.getCell(`M${r}`).value = {
      formula: `IF(K${r}="","",N(K${r})-N(L${r}))`,
      result: s ? s.balanceDue : '',
    };
    wsSales.getCell(`N${r}`).value = {
      formula: `IF(K${r}="","",IF(M${r}<=0,"Paid",IF(N(L${r})>0,"Partial","Unpaid")))`,
      result: s ? s.paymentStatus : '',
    };
    if (s) {
      applyStatusStyle(wsSales.getCell(`N${r}`), s.paymentStatus);
    }
  }
  applyDropdownValidation(wsSales, 'P', sRange.firstDataRowIdx, sRange.lastTableRowIdx, [
    'Cash',
    'Bank Transfer',
    'Cheque',
    'UPI / Online',
  ]);

  // ==========================================================================
  // 3. PURCHASE REGISTER (35 BLANK ROWS + AUTO BALANCE & STATUS + PAYMENT MODE DROPDOWN)
  // ==========================================================================
  const purCols: TrackerColumn[] = [
    { header: 'Bill / PO No', width: 16, align: 'center' },
    { header: 'Date', width: 15, align: 'center', numFmt: DATE_FMT },
    { header: 'Supplier / Manufacturer', width: 28, align: 'left' },
    { header: 'Category', width: 24, align: 'left' },
    { header: 'Items Description', width: 38, align: 'left' },
    { header: 'Total Amount', width: 18, align: 'right', numFmt: curFmt },
    { header: 'Amount Paid', width: 17, align: 'right', numFmt: curFmt },
    {
      header: 'Balance Due',
      width: 17,
      align: 'right',
      numFmt: curFmt,
      isFormulaCol: true,
      formulaTint: COLORS.roseSoft,
    },
    { header: 'Status', width: 15, align: 'center', isFormulaCol: true },
    { header: 'Due Date', width: 15, align: 'center', numFmt: DATE_FMT },
    { header: 'Payment Mode', width: 18, align: 'center' },
  ];
  setupTrackerBanner(
    wsPurchases,
    purCols.length,
    `${company.name.toUpperCase()} — PURCHASE REGISTER & SUPPLIER PAYABLES TRACKER`,
    trackerHint,
    COLORS.indigoDark,
    7
  );

  const totalPurchasesVal = purchases.reduce((a, p) => a + p.totalAmount, 0);
  const totalPurchasesPaid = purchases.reduce((a, p) => a + p.amountPaid, 0);
  const totalPurchasesDue = purchases.reduce((a, p) => a + p.balanceDue, 0);

  setSummaryPair(
    wsPurchases,
    4,
    1,
    2,
    'Total Purchases',
    { formula: `SUM(F8:F${TRACKER_MAX_ROW})`, result: totalPurchasesVal },
    curFmt,
    { fillArgb: COLORS.blueSoft, valueColorArgb: COLORS.indigoDark }
  );
  setSummaryPair(
    wsPurchases,
    4,
    3,
    4,
    'Total Paid',
    { formula: `SUM(G8:G${TRACKER_MAX_ROW})`, result: totalPurchasesPaid },
    curFmt,
    { valueColorArgb: COLORS.emeraldText }
  );
  setSummaryPair(
    wsPurchases,
    4,
    5,
    6,
    'Supplier Payables Due',
    { formula: `SUM(H8:H${TRACKER_MAX_ROW})`, result: totalPurchasesDue },
    curFmt,
    { fillArgb: COLORS.roseSoft, valueColorArgb: COLORS.roseText }
  );
  setSummaryPair(
    wsPurchases,
    4,
    8,
    9,
    'Total Bills',
    { formula: `COUNTA(A8:A${TRACKER_MAX_ROW})`, result: purchases.length },
    INT_FMT
  );
  wsPurchases.getRow(5).height = 6;
  wsPurchases.getRow(6).height = 6;

  const purRowsData = purchases.map((p) => [
    p.billNo,
    toExcelDate(p.date),
    p.supplierName,
    p.category,
    p.itemsDescription,
    p.totalAmount,
    p.amountPaid,
    p.balanceDue,
    p.paymentStatus,
    toExcelDate(p.dueDate),
    p.paymentMode,
  ]);
  const pRange = addTrackerTable(
    wsPurchases,
    'Tbl_PurchaseRegister',
    7,
    purCols,
    purRowsData,
    35,
    'TableStyleMedium9',
    COLORS.indigoDark
  );

  for (let r = pRange.firstDataRowIdx; r <= pRange.lastTableRowIdx; r++) {
    const idx = r - pRange.firstDataRowIdx;
    const p = idx < purchases.length ? purchases[idx] : null;
    wsPurchases.getCell(`H${r}`).value = {
      formula: `IF(F${r}="","",N(F${r})-N(G${r}))`,
      result: p ? p.balanceDue : '',
    };
    wsPurchases.getCell(`I${r}`).value = {
      formula: `IF(F${r}="","",IF(H${r}<=0,"Paid",IF(N(G${r})>0,"Partial","Unpaid")))`,
      result: p ? p.paymentStatus : '',
    };
    if (p) applyStatusStyle(wsPurchases.getCell(`I${r}`), p.paymentStatus);
  }
  applyRangeDropdownValidation(
    wsPurchases,
    'C',
    pRange.firstDataRowIdx,
    pRange.lastTableRowIdx,
    SUPPLIER_NAME_RANGE,
    {
      showWarning: true,
      errorTitle: 'Select Supplier from Master Sheet',
      errorMessage:
        'Pick a supplier from the Suppliers dropdown (or add new suppliers in the "Suppliers" sheet first).',
    }
  );
  applyDropdownValidation(wsPurchases, 'K', pRange.firstDataRowIdx, pRange.lastTableRowIdx, [
    'Cash',
    'Bank Transfer',
    'Cheque',
    'UPI / Online',
  ]);

  // ==========================================================================
  // 4. STAFF SALARY (DAILY-BASED WITH STAFF DROPDOWN + AUTO-LOOKUP FROM STAFF DETAILS)
  // ==========================================================================
  const salCols: TrackerColumn[] = [
    { header: 'Employee ID', width: 15, align: 'center', isFormulaCol: true, formulaTint: COLORS.autoBlueTint },
    { header: 'Staff Name', width: 25, align: 'left' },
    { header: 'Designation', width: 25, align: 'left', isFormulaCol: true, formulaTint: COLORS.autoBlueTint },
    { header: 'Date / Period', width: 17, align: 'center' },
    { header: 'Daily Rate', width: 16, align: 'right', numFmt: curFmt, isFormulaCol: true, formulaTint: COLORS.autoBlueTint },
    { header: 'Days Worked', width: 15, align: 'right', numFmt: INT_FMT },
    { header: 'Earned (Rate*Days)', width: 21, align: 'right', numFmt: curFmt, isFormulaCol: true },
    { header: 'Overtime / Bonus', width: 18, align: 'right', numFmt: curFmt },
    { header: 'Deductions', width: 16, align: 'right', numFmt: curFmt },
    {
      header: 'Net Payable',
      width: 18,
      align: 'right',
      numFmt: curFmt,
      isFormulaCol: true,
      formulaTint: COLORS.violetSoft,
    },
    { header: 'Status', width: 14, align: 'center' },
    { header: 'Payment Date', width: 15, align: 'center', numFmt: DATE_FMT },
    { header: 'Payment Mode', width: 18, align: 'center' },
  ];
  setupTrackerBanner(
    wsSalary,
    salCols.length,
    `${company.name.toUpperCase()} — DAILY STAFF SALARY & PAYROLL TRACKER`,
    'Select Staff Name from dropdown -> Employee ID, Designation & Daily Rate auto-fill from "Staff Details" sheet!',
    COLORS.violetDark,
    7
  );

  const totalPayrollVal = salary.reduce((a, s) => a + s.netPayable, 0);
  const totalSalDays = salary.reduce((a, s) => a + s.attendanceDays, 0);
  const totalSalPending = salary
    .filter((s) => s.paymentStatus === 'Pending')
    .reduce((a, s) => a + s.netPayable, 0);

  setSummaryPair(
    wsSalary,
    4,
    1,
    2,
    'Total Days Logged',
    { formula: `SUM(F8:F${TRACKER_MAX_ROW})`, result: totalSalDays },
    INT_FMT
  );
  setSummaryPair(
    wsSalary,
    4,
    5,
    6,
    'Total Net Payroll',
    { formula: `SUM(J8:J${TRACKER_MAX_ROW})`, result: totalPayrollVal },
    curFmt,
    { fillArgb: COLORS.violetSoft, valueColorArgb: COLORS.violetDark }
  );
  setSummaryPair(
    wsSalary,
    4,
    8,
    9,
    'Pending Payouts',
    { formula: `SUMIFS(J8:J${TRACKER_MAX_ROW},K8:K${TRACKER_MAX_ROW},"Pending")`, result: totalSalPending },
    curFmt,
    { fillArgb: COLORS.amberSoft, valueColorArgb: COLORS.amberText }
  );
  wsSalary.getRow(5).height = 6;
  wsSalary.getRow(6).height = 6;

  const salRowsData = salary.map((st) => {
    const rate =
      st.dailyRate && st.dailyRate > 0
        ? st.dailyRate
        : st.attendanceDays > 0
        ? Math.round(st.baseSalary / st.attendanceDays)
        : st.baseSalary;
    return [
      st.employeeId,
      st.employeeName,
      st.designation,
      st.monthYear,
      rate,
      st.attendanceDays,
      st.baseSalary,
      st.overtimeBonus,
      st.advanceDeductions,
      st.netPayable,
      st.paymentStatus,
      toExcelDate(st.paymentDate),
      st.paymentMode,
    ];
  });
  const salRange = addTrackerTable(
    wsSalary,
    'Tbl_StaffSalary',
    7,
    salCols,
    salRowsData,
    35,
    'TableStyleMedium13',
    COLORS.violetDark
  );

  for (let r = salRange.firstDataRowIdx; r <= salRange.lastTableRowIdx; r++) {
    const idx = r - salRange.firstDataRowIdx;
    const st = idx < salary.length ? salary[idx] : null;
    const rateVal = st
      ? st.dailyRate && st.dailyRate > 0
        ? st.dailyRate
        : st.attendanceDays > 0
        ? Math.round(st.baseSalary / st.attendanceDays)
        : st.baseSalary
      : '';

    wsSalary.getCell(`A${r}`).value = {
      formula: `IF(B${r}="","",IFERROR(INDEX('Staff Details'!$A$8:$A$${STAFF_MAX_ROW},MATCH(B${r},'Staff Details'!$B$8:$B$${STAFF_MAX_ROW},0)),""))`,
      result: st ? st.employeeId : '',
    };
    wsSalary.getCell(`C${r}`).value = {
      formula: `IF(B${r}="","",IFERROR(INDEX('Staff Details'!$C$8:$C$${STAFF_MAX_ROW},MATCH(B${r},'Staff Details'!$B$8:$B$${STAFF_MAX_ROW},0)),""))`,
      result: st ? st.designation : '',
    };
    wsSalary.getCell(`E${r}`).value = {
      formula: `IF(B${r}="","",IFERROR(INDEX('Staff Details'!$D$8:$D$${STAFF_MAX_ROW},MATCH(B${r},'Staff Details'!$B$8:$B$${STAFF_MAX_ROW},0)),0))`,
      result: rateVal,
    };
    wsSalary.getCell(`G${r}`).value = {
      formula: `IF(AND(E${r}="",F${r}=""),"",N(E${r})*N(F${r}))`,
      result: st ? st.baseSalary : '',
    };
    wsSalary.getCell(`J${r}`).value = {
      formula: `IF(G${r}="","",N(G${r})+N(H${r})-N(I${r}))`,
      result: st ? st.netPayable : '',
    };
    wsSalary.getCell(`J${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.violetDark } };
    if (st) applyStatusStyle(wsSalary.getCell(`K${r}`), st.paymentStatus);
  }
  applyRangeDropdownValidation(
    wsSalary,
    'B',
    salRange.firstDataRowIdx,
    salRange.lastTableRowIdx,
    STAFF_NAME_RANGE,
    {
      showWarning: true,
      errorTitle: 'Select Staff from Master Sheet',
      errorMessage:
        'Pick a staff member from the Staff Details dropdown (or add new staff in the "Staff Details" sheet first).',
    }
  );
  applyDropdownValidation(wsSalary, 'K', salRange.firstDataRowIdx, salRange.lastTableRowIdx, [
    'Paid',
    'Pending',
    'Partial',
  ]);
  applyDropdownValidation(wsSalary, 'M', salRange.firstDataRowIdx, salRange.lastTableRowIdx, [
    'Cash',
    'Bank Transfer',
    'Cheque',
    'UPI / Online',
  ]);

  // ==========================================================================
  // 5. LOANS & EMI TRACKER
  // ==========================================================================
  const loanCols: TrackerColumn[] = [
    { header: 'Loan ID', width: 15, align: 'center' },
    { header: 'Lender / Bank', width: 26, align: 'left' },
    { header: 'Loan Category', width: 26, align: 'left' },
    { header: 'Principal', width: 18, align: 'right', numFmt: curFmt },
    { header: 'Rate %', width: 12, align: 'right', numFmt: PCT_FMT },
    { header: 'Tenure (Mo)', width: 14, align: 'right', numFmt: INT_FMT },
    { header: 'Monthly EMI', width: 17, align: 'right', numFmt: curFmt },
    { header: 'Total Paid', width: 17, align: 'right', numFmt: curFmt },
    {
      header: 'Remaining Bal',
      width: 18,
      align: 'right',
      numFmt: curFmt,
      isFormulaCol: true,
      formulaTint: COLORS.amberSoft,
    },
    { header: 'Start Date', width: 15, align: 'center', numFmt: DATE_FMT },
    { header: 'Next Due', width: 15, align: 'center', numFmt: DATE_FMT },
    { header: 'Status', width: 14, align: 'center' },
  ];
  setupTrackerBanner(
    wsLoans,
    loanCols.length,
    `${company.name.toUpperCase()} — BUSINESS LOANS & EMI TRACKER`,
    trackerHint,
    COLORS.amberDark,
    7
  );

  const totalLoanPrin = loans.reduce((a, l) => a + l.principalAmount, 0);
  const totalLoanEMI = loans.reduce((a, l) => a + l.monthlyEMI, 0);
  const totalLoanRem = loans.reduce((a, l) => a + l.remainingPrincipal, 0);

  setSummaryPair(
    wsLoans,
    4,
    1,
    2,
    'Total Principal',
    { formula: `SUM(D8:D${TRACKER_MAX_ROW})`, result: totalLoanPrin },
    curFmt
  );
  setSummaryPair(
    wsLoans,
    4,
    4,
    5,
    'Monthly EMI Total',
    { formula: `SUM(G8:G${TRACKER_MAX_ROW})`, result: totalLoanEMI },
    curFmt,
    { fillArgb: COLORS.amberSoft, valueColorArgb: COLORS.amberText }
  );
  setSummaryPair(
    wsLoans,
    4,
    7,
    8,
    'Remaining Principal',
    { formula: `SUM(I8:I${TRACKER_MAX_ROW})`, result: totalLoanRem },
    curFmt,
    { fillArgb: COLORS.roseSoft, valueColorArgb: COLORS.roseText }
  );
  wsLoans.getRow(5).height = 6;
  wsLoans.getRow(6).height = 6;

  const loanRowsData = loans.map((l) => [
    l.loanNo,
    l.lenderName,
    l.loanType,
    l.principalAmount,
    l.interestRateAnnual / 100,
    l.tenureMonths,
    l.monthlyEMI,
    l.totalPaid,
    l.remainingPrincipal,
    toExcelDate(l.startDate),
    toExcelDate(l.nextDueDate),
    l.status,
  ]);
  const lRange = addTrackerTable(
    wsLoans,
    'Tbl_LoansEMI',
    7,
    loanCols,
    loanRowsData,
    15,
    'TableStyleMedium11',
    COLORS.amberDark
  );
  for (let r = lRange.firstDataRowIdx; r <= lRange.lastTableRowIdx; r++) {
    const idx = r - lRange.firstDataRowIdx;
    const l = idx < loans.length ? loans[idx] : null;
    if (!l) {
      wsLoans.getCell(`I${r}`).value = {
        formula: `IF(D${r}="","",MAX(0,N(D${r})-N(H${r})))`,
        result: '',
      };
    } else {
      applyStatusStyle(wsLoans.getCell(`L${r}`), l.status);
    }
  }
  applyDropdownValidation(wsLoans, 'C', lRange.firstDataRowIdx, lRange.lastTableRowIdx, [
    'Business Term Loan',
    'Vehicle Delivery Van Loan',
    'Working Capital / OD',
    'Personal / Partner Advance',
  ]);
  applyDropdownValidation(wsLoans, 'L', lRange.firstDataRowIdx, lRange.lastTableRowIdx, [
    'Active',
    'Closed',
    'Overdue',
  ]);

  // ==========================================================================
  // 6. CHEQUES REGISTER TRACKER
  // ==========================================================================
  const chqCols: TrackerColumn[] = [
    { header: 'Cheque No', width: 17, align: 'center' },
    { header: 'Bank Name', width: 25, align: 'left' },
    { header: 'Party Name', width: 28, align: 'left' },
    { header: 'Type', width: 15, align: 'center' },
    { header: 'Issue Date', width: 15, align: 'center', numFmt: DATE_FMT },
    { header: 'Due / Clearing Date', width: 21, align: 'center', numFmt: DATE_FMT },
    { header: 'Amount', width: 18, align: 'right', numFmt: curFmt },
    { header: 'Status', width: 15, align: 'center' },
    { header: 'Notes / Reference', width: 34, align: 'left' },
  ];
  setupTrackerBanner(
    wsCheques,
    chqCols.length,
    `${company.name.toUpperCase()} — CHEQUES & POST-DATED INSTRUMENTS TRACKER`,
    trackerHint,
    COLORS.skyDark,
    7
  );

  const totalChequesVal = cheques.reduce((a, c) => a + c.amount, 0);
  const pendingRecChq = cheques
    .filter((c) => c.type === 'Received' && c.status === 'Pending')
    .reduce((a, c) => a + c.amount, 0);
  const pendingIssChq = cheques
    .filter((c) => c.type === 'Issued' && c.status === 'Pending')
    .reduce((a, c) => a + c.amount, 0);

  setSummaryPair(
    wsCheques,
    4,
    1,
    2,
    'Total Cheques Value',
    { formula: `SUM(G8:G${TRACKER_MAX_ROW})`, result: totalChequesVal },
    curFmt
  );
  setSummaryPair(
    wsCheques,
    4,
    3,
    4,
    'Pending Received',
    {
      formula: `SUMIFS(G8:G${TRACKER_MAX_ROW},D8:D${TRACKER_MAX_ROW},"Received",H8:H${TRACKER_MAX_ROW},"Pending")`,
      result: pendingRecChq,
    },
    curFmt,
    { fillArgb: COLORS.emeraldSoft, valueColorArgb: COLORS.emeraldText }
  );
  setSummaryPair(
    wsCheques,
    4,
    5,
    6,
    'Pending Issued',
    {
      formula: `SUMIFS(G8:G${TRACKER_MAX_ROW},D8:D${TRACKER_MAX_ROW},"Issued",H8:H${TRACKER_MAX_ROW},"Pending")`,
      result: pendingIssChq,
    },
    curFmt,
    { fillArgb: COLORS.amberSoft, valueColorArgb: COLORS.amberText }
  );
  wsCheques.getRow(5).height = 6;
  wsCheques.getRow(6).height = 6;

  const chqRowsData = cheques.map((c) => [
    c.chequeNo,
    c.bankName,
    c.partyName,
    c.type,
    toExcelDate(c.issueDate),
    toExcelDate(c.dueDate),
    c.amount,
    c.status,
    c.notes,
  ]);
  const cRange = addTrackerTable(
    wsCheques,
    'Tbl_ChequesRegister',
    7,
    chqCols,
    chqRowsData,
    25,
    'TableStyleMedium9',
    COLORS.skyDark
  );
  cheques.forEach((c, idx) => {
    const r = cRange.firstDataRowIdx + idx;
    applyStatusStyle(wsCheques.getCell(`D${r}`), c.type);
    applyStatusStyle(wsCheques.getCell(`H${r}`), c.status);
  });
  applyRangeDropdownValidation(
    wsCheques,
    'C',
    cRange.firstDataRowIdx,
    cRange.lastTableRowIdx,
    SUPPLIER_NAME_RANGE,
    { showWarning: false }
  );
  applyDropdownValidation(wsCheques, 'D', cRange.firstDataRowIdx, cRange.lastTableRowIdx, [
    'Received',
    'Issued',
  ]);
  applyDropdownValidation(wsCheques, 'H', cRange.firstDataRowIdx, cRange.lastTableRowIdx, [
    'Pending',
    'Cleared',
    'Bounced',
    'Cancelled',
  ]);

  // ==========================================================================
  // 7. DAILY EXPENSES TRACKER (40 BLANK ROWS + CATEGORY & PAYMENT MODE DROPDOWNS)
  // ==========================================================================
  const expCols: TrackerColumn[] = [
    { header: 'Date', width: 15, align: 'center', numFmt: DATE_FMT },
    { header: 'Voucher No', width: 16, align: 'center' },
    { header: 'Expense Category', width: 28, align: 'left' },
    { header: 'Description', width: 40, align: 'left' },
    { header: 'Paid To', width: 26, align: 'left' },
    { header: 'Amount', width: 18, align: 'right', numFmt: curFmt },
    { header: 'Payment Mode', width: 18, align: 'center' },
    { header: 'Approved By', width: 22, align: 'left' },
  ];
  setupTrackerBanner(
    wsExpenses,
    expCols.length,
    `${company.name.toUpperCase()} — DAILY OPERATIONAL EXPENSES TRACKER`,
    trackerHint,
    COLORS.roseDark,
    7
  );

  const totalExpensesVal = expenses.reduce((a, e) => a + e.amount, 0);
  const cashExpensesVal = expenses
    .filter((e) => e.paymentMode === 'Cash')
    .reduce((a, e) => a + e.amount, 0);

  setSummaryPair(
    wsExpenses,
    4,
    1,
    2,
    'Total Expenses',
    { formula: `SUM(F8:F${TRACKER_MAX_ROW})`, result: totalExpensesVal },
    curFmt,
    { fillArgb: COLORS.roseSoft, valueColorArgb: COLORS.roseText }
  );
  setSummaryPair(
    wsExpenses,
    4,
    3,
    4,
    'Paid in Cash',
    { formula: `SUMIFS(F8:F${TRACKER_MAX_ROW},G8:G${TRACKER_MAX_ROW},"Cash")`, result: cashExpensesVal },
    curFmt
  );
  setSummaryPair(
    wsExpenses,
    4,
    5,
    6,
    'Bank / Online Paid',
    { formula: 'B4-D4', result: totalExpensesVal - cashExpensesVal },
    curFmt
  );
  setSummaryPair(
    wsExpenses,
    4,
    7,
    8,
    'Total Vouchers',
    { formula: `COUNTA(B8:B${TRACKER_MAX_ROW})`, result: expenses.length },
    INT_FMT
  );
  wsExpenses.getRow(5).height = 6;
  wsExpenses.getRow(6).height = 6;

  const expRowsData = expenses.map((e) => [
    toExcelDate(e.date),
    e.voucherNo,
    e.category,
    e.description,
    e.paidTo,
    e.amount,
    e.paymentMode,
    e.approvedBy,
  ]);
  const eRange = addTrackerTable(
    wsExpenses,
    'Tbl_DailyExpenses',
    7,
    expCols,
    expRowsData,
    40,
    'TableStyleMedium10',
    COLORS.roseDark
  );
  expenses.forEach((_, idx) => {
    const r = eRange.firstDataRowIdx + idx;
    wsExpenses.getCell(`F${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.roseText } };
  });
  applyDropdownValidation(wsExpenses, 'C', eRange.firstDataRowIdx, eRange.lastTableRowIdx, [
    'Fuel & Transportation',
    'Vehicle Maintenance',
    'Packaging & Dispatch',
    'Rent & Utilities',
    'Staff Tea & Refreshments',
    'Office Stationery & Printing',
    'Taxes & Regulatory',
    'Miscellaneous',
  ]);
  applyDropdownValidation(wsExpenses, 'G', eRange.firstDataRowIdx, eRange.lastTableRowIdx, [
    'Cash',
    'Bank Transfer',
    'Cheque',
    'UPI / Online',
  ]);
  applyRangeDropdownValidation(
    wsExpenses,
    'H',
    eRange.firstDataRowIdx,
    eRange.lastTableRowIdx,
    STAFF_NAME_RANGE,
    { showWarning: false }
  );

  // ==========================================================================
  // 7B. STAFF DETAILS MASTER SHEET (DRIVES DROPDOWNS & AUTO-LOOKUP IN STAFF SALARY & EXPENSES)
  // ==========================================================================
  const staffCols: TrackerColumn[] = [
    { header: 'Staff ID', width: 15, align: 'center' },
    { header: 'Staff Name', width: 26, align: 'left' },
    { header: 'Designation', width: 28, align: 'left' },
    { header: 'Daily Rate', width: 17, align: 'right', numFmt: curFmt },
    { header: 'Default Payment Mode', width: 22, align: 'center' },
    { header: 'Phone / Contact', width: 20, align: 'left' },
    { header: 'Status', width: 14, align: 'center' },
    {
      header: 'Total Paid (Auto)',
      width: 20,
      align: 'right',
      numFmt: curFmt,
      isFormulaCol: true,
      formulaTint: COLORS.autoFormulaTint,
    },
  ];
  setupTrackerBanner(
    wsStaffDetails,
    staffCols.length,
    `${company.name.toUpperCase()} — STAFF DETAILS MASTER LIST`,
    'Add or edit staff here -> Staff Name dropdowns in "Staff Salary" and "Daily Expenses" update automatically!',
    'FF0F766E',
    7
  );

  const avgStaffRate =
    resolvedStaff.length > 0
      ? resolvedStaff.reduce((a, s) => a + s.dailyRate, 0) / resolvedStaff.length
      : 0;
  const totalStaffPaid = resolvedStaff.reduce((a, s) => a + s.totalPaid, 0);

  setSummaryPair(
    wsStaffDetails,
    4,
    1,
    2,
    'Total Staff Listed',
    { formula: `COUNTA(B8:B${STAFF_MAX_ROW})`, result: resolvedStaff.length },
    INT_FMT,
    { fillArgb: COLORS.emeraldSoft, valueColorArgb: COLORS.emeraldDark }
  );
  setSummaryPair(
    wsStaffDetails,
    4,
    3,
    4,
    'Active Staff Count',
    { formula: `COUNTIF(G8:G${STAFF_MAX_ROW},"Active")`, result: resolvedStaff.length },
    INT_FMT
  );
  setSummaryPair(
    wsStaffDetails,
    4,
    5,
    6,
    'Avg Daily Rate',
    { formula: `IFERROR(AVERAGE(D8:D${STAFF_MAX_ROW}),0)`, result: avgStaffRate },
    curFmt
  );
  setSummaryPair(
    wsStaffDetails,
    4,
    7,
    8,
    'Total Salary Paid',
    { formula: `SUM(H8:H${STAFF_MAX_ROW})`, result: totalStaffPaid },
    curFmt,
    { fillArgb: COLORS.violetSoft, valueColorArgb: COLORS.violetDark }
  );
  wsStaffDetails.getRow(5).height = 6;
  wsStaffDetails.getRow(6).height = 6;

  const staffRowsData = resolvedStaff.map((m) => [
    m.employeeId,
    m.employeeName,
    m.designation,
    m.dailyRate,
    m.defaultPaymentMode,
    '',
    'Active',
    m.totalPaid,
  ]);
  const sdRange = addTrackerTable(
    wsStaffDetails,
    'Tbl_StaffDetails',
    7,
    staffCols,
    staffRowsData,
    STAFF_BLANK_ROWS,
    'TableStyleMedium7',
    'FF0F766E'
  );
  for (let r = sdRange.firstDataRowIdx; r <= sdRange.lastTableRowIdx; r++) {
    const idx = r - sdRange.firstDataRowIdx;
    const member = idx < resolvedStaff.length ? resolvedStaff[idx] : null;
    wsStaffDetails.getCell(`H${r}`).value = {
      formula: `IF(B${r}="","",SUMIFS('Staff Salary'!$J$8:$J$${TRACKER_MAX_ROW},'Staff Salary'!$B$8:$B$${TRACKER_MAX_ROW},B${r},'Staff Salary'!$K$8:$K$${TRACKER_MAX_ROW},"Paid"))`,
      result: member ? member.totalPaid : '',
    };
    if (member) {
      applyStatusStyle(wsStaffDetails.getCell(`G${r}`), 'Active');
    }
  }
  applyDropdownValidation(wsStaffDetails, 'E', sdRange.firstDataRowIdx, sdRange.lastTableRowIdx, [
    'Cash',
    'Bank Transfer',
    'Cheque',
    'UPI / Online',
  ]);
  applyDropdownValidation(wsStaffDetails, 'G', sdRange.firstDataRowIdx, sdRange.lastTableRowIdx, [
    'Active',
    'Inactive',
  ]);

  // ==========================================================================
  // 7C. SUPPLIERS MASTER SHEET (DRIVES DROPDOWNS IN PURCHASE REGISTER, DAY BOOK & CHEQUES)
  // ==========================================================================
  const supCols: TrackerColumn[] = [
    { header: 'Supplier ID', width: 15, align: 'center' },
    { header: 'Supplier Name', width: 30, align: 'left' },
    { header: 'Product Category', width: 26, align: 'left' },
    { header: 'Contact Person', width: 22, align: 'left' },
    { header: 'Phone / Contact', width: 20, align: 'left' },
    { header: 'Default Payment Mode', width: 22, align: 'center' },
    {
      header: 'Total Billed (Auto)',
      width: 20,
      align: 'right',
      numFmt: curFmt,
      isFormulaCol: true,
      formulaTint: COLORS.autoBlueTint,
    },
    {
      header: 'Balance Payable (Auto)',
      width: 22,
      align: 'right',
      numFmt: curFmt,
      isFormulaCol: true,
      formulaTint: COLORS.roseSoft,
    },
  ];
  setupTrackerBanner(
    wsSuppliers,
    supCols.length,
    `${company.name.toUpperCase()} — SUPPLIERS MASTER DIRECTORY`,
    'Add or edit suppliers here -> Supplier dropdowns in "Purchase Register", "Day Book" & "Cheques Register" update automatically!',
    COLORS.indigoDark,
    7
  );

  const totalSupBilled = resolvedSuppliers.reduce((a, s) => a + s.totalBilled, 0);
  const totalSupPayable = resolvedSuppliers.reduce((a, s) => a + s.balancePayable, 0);

  setSummaryPair(
    wsSuppliers,
    4,
    1,
    2,
    'Total Suppliers',
    { formula: `COUNTA(B8:B${SUPPLIER_MAX_ROW})`, result: resolvedSuppliers.length },
    INT_FMT,
    { fillArgb: COLORS.blueSoft, valueColorArgb: COLORS.indigoDark }
  );
  setSummaryPair(
    wsSuppliers,
    4,
    5,
    6,
    'Total Purchases Billed',
    { formula: `SUM(G8:G${SUPPLIER_MAX_ROW})`, result: totalSupBilled },
    curFmt
  );
  setSummaryPair(
    wsSuppliers,
    4,
    7,
    8,
    'Total Balance Payable',
    { formula: `SUM(H8:H${SUPPLIER_MAX_ROW})`, result: totalSupPayable },
    curFmt,
    { fillArgb: COLORS.roseSoft, valueColorArgb: COLORS.roseText }
  );
  wsSuppliers.getRow(5).height = 6;
  wsSuppliers.getRow(6).height = 6;

  const supRowsData = resolvedSuppliers.map((sup) => [
    sup.supplierId,
    sup.supplierName,
    sup.category,
    sup.contactPerson,
    sup.phone,
    sup.defaultPaymentMode,
    sup.totalBilled,
    sup.balancePayable,
  ]);
  const supRange = addTrackerTable(
    wsSuppliers,
    'Tbl_Suppliers',
    7,
    supCols,
    supRowsData,
    SUPPLIER_BLANK_ROWS,
    'TableStyleMedium9',
    COLORS.indigoDark
  );
  for (let r = supRange.firstDataRowIdx; r <= supRange.lastTableRowIdx; r++) {
    const idx = r - supRange.firstDataRowIdx;
    const sup = idx < resolvedSuppliers.length ? resolvedSuppliers[idx] : null;
    wsSuppliers.getCell(`G${r}`).value = {
      formula: `IF(B${r}="","",SUMIFS('Purchase Register'!$F$8:$F$${TRACKER_MAX_ROW},'Purchase Register'!$C$8:$C$${TRACKER_MAX_ROW},B${r}))`,
      result: sup ? sup.totalBilled : '',
    };
    wsSuppliers.getCell(`H${r}`).value = {
      formula: `IF(B${r}="","",SUMIFS('Purchase Register'!$H$8:$H$${TRACKER_MAX_ROW},'Purchase Register'!$C$8:$C$${TRACKER_MAX_ROW},B${r}))`,
      result: sup ? sup.balancePayable : '',
    };
  }
  applyDropdownValidation(wsSuppliers, 'F', supRange.firstDataRowIdx, supRange.lastTableRowIdx, [
    'Cash',
    'Bank Transfer',
    'Cheque',
    'UPI / Online',
  ]);

  // ==========================================================================
  // 7D. CUSTOMER MASTER DIRECTORY — includes customers created from every form
  // ==========================================================================
  const customerCols: TrackerColumn[] = [
    { header: 'Customer ID', width: 16, align: 'center' },
    { header: 'Customer Name', width: 30, align: 'left' },
    { header: 'Mobile Number', width: 20, align: 'left' },
    { header: 'Address', width: 34, align: 'left' },
    { header: 'Email', width: 30, align: 'left' },
    { header: 'Notes / Remarks', width: 32, align: 'left' },
  ];
  const customerMasterRows = (data.customers || []).map((customer) => [
    customer.customerId,
    customer.name,
    customer.mobileNumber || '',
    customer.address || '',
    customer.email || '',
    customer.notes || '',
  ]);
  setupTrackerBanner(
    wsCustomers,
    customerCols.length,
    `${company.name.toUpperCase()} — CUSTOMERS MASTER DIRECTORY`,
    'Customer records created in the Ledger are listed here. Use filters to find customer profiles.',
    'FF2563EB',
    7
  );
  setSummaryPair(
    wsCustomers,
    4,
    1,
    2,
    'Total Customers',
    { formula: `COUNTA(B8:B${7 + customerMasterRows.length + 40})`, result: customerMasterRows.length },
    INT_FMT,
    { fillArgb: COLORS.blueSoft, valueColorArgb: COLORS.indigoDark }
  );
  wsCustomers.getRow(5).height = 6;
  wsCustomers.getRow(6).height = 6;
  addTrackerTable(
    wsCustomers,
    'Tbl_Customers',
    7,
    customerCols,
    customerMasterRows,
    40,
    'TableStyleMedium2',
    'FF2563EB'
  );

  // ==========================================================================
  // 7E. LIVE AUTO-SYNC ENGINE (_DayBookSync) -> CONSOLIDATED DAY BOOK (ZERO DOUBLE ENTRY!)
  //     Pulls EVERY transaction automatically from:
  //     Direct Cash & Bank, Sales Register, Purchase Register, Daily Expenses,
  //     Staff Salary (Paid), Loans & EMI (Total Paid), and Cheques Register (Cleared)
  // ==========================================================================
  wsSync.getRow(1).values = [
    'Seq',
    'Date',
    'VoucherNo',
    'Particulars',
    'PartyName',
    'AccountType',
    'CashIn',
    'CashOut',
    'BankIn',
    'BankOut',
    'Source',
  ];
  wsSync.getCell('A2').value = 0;

  interface SyncCachedEntry {
    date: Date | string | null;
    voucherNo: string;
    particulars: string;
    partyName: string;
    accountType: string;
    cashIn: number;
    cashOut: number;
    bankIn: number;
    bankOut: number;
    source: string;
  }

  let syncRow = 3;
  let seqCounter = 0;
  const syncedActiveEntries: SyncCachedEntry[] = [];

  const pushSyncRow = (
    formulas: {
      date: string;
      voucher: string;
      particulars: string;
      party: string;
      accountType: string;
      cashIn: string;
      cashOut: string;
      bankIn: string;
      bankOut: string;
      source: string;
    },
    cached: SyncCachedEntry | null
  ) => {
    const sr = syncRow++;
    const isActive =
      cached !== null &&
      cached.cashIn + cached.cashOut + cached.bankIn + cached.bankOut > 0;
    const seqVal = isActive ? ++seqCounter : '';
    if (isActive && cached) {
      syncedActiveEntries.push(cached);
    }

    wsSync.getCell(`A${sr}`).value = {
      formula: `IF(G${sr}+H${sr}+I${sr}+J${sr}>0,MAX($A$2:A${sr - 1})+1,"")`,
      result: seqVal,
    };
    wsSync.getCell(`B${sr}`).value = {
      formula: formulas.date,
      result: isActive && cached ? cached.date ?? '' : '',
    };
    wsSync.getCell(`C${sr}`).value = {
      formula: formulas.voucher,
      result: isActive && cached ? cached.voucherNo : '',
    };
    wsSync.getCell(`D${sr}`).value = {
      formula: formulas.particulars,
      result: isActive && cached ? cached.particulars : '',
    };
    wsSync.getCell(`E${sr}`).value = {
      formula: formulas.party,
      result: isActive && cached ? cached.partyName : '',
    };
    wsSync.getCell(`F${sr}`).value = {
      formula: formulas.accountType,
      result: isActive && cached ? cached.accountType : '',
    };
    wsSync.getCell(`G${sr}`).value = {
      formula: formulas.cashIn,
      result: isActive && cached ? cached.cashIn : 0,
    };
    wsSync.getCell(`H${sr}`).value = {
      formula: formulas.cashOut,
      result: isActive && cached ? cached.cashOut : 0,
    };
    wsSync.getCell(`I${sr}`).value = {
      formula: formulas.bankIn,
      result: isActive && cached ? cached.bankIn : 0,
    };
    wsSync.getCell(`J${sr}`).value = {
      formula: formulas.bankOut,
      result: isActive && cached ? cached.bankOut : 0,
    };
    wsSync.getCell(`K${sr}`).value = {
      formula: formulas.source,
      result: isActive && cached ? cached.source : '',
    };
  };

  // Source 1: Direct Cash & Bank (Contra / Capital / Misc)
  for (let r = dirRange.firstDataRowIdx; r <= dirRange.lastTableRowIdx; r++) {
    const idx = r - dirRange.firstDataRowIdx;
    const d = idx < directEntries.length ? directEntries[idx] : null;
    const hasAmt = `N('Direct Cash & Bank'!F${r})+N('Direct Cash & Bank'!G${r})+N('Direct Cash & Bank'!H${r})+N('Direct Cash & Bank'!I${r})>0`;
    pushSyncRow(
      {
        date: `IF(AND(${hasAmt},'Direct Cash & Bank'!A${r}<>""),'Direct Cash & Bank'!A${r},"")`,
        voucher: `IF(${hasAmt},'Direct Cash & Bank'!B${r},"")`,
        particulars: `IF(${hasAmt},'Direct Cash & Bank'!C${r},"")`,
        party: `IF(${hasAmt},'Direct Cash & Bank'!D${r},"")`,
        accountType: `IF(${hasAmt},'Direct Cash & Bank'!E${r},"")`,
        cashIn: `N('Direct Cash & Bank'!F${r})`,
        cashOut: `N('Direct Cash & Bank'!G${r})`,
        bankIn: `N('Direct Cash & Bank'!H${r})`,
        bankOut: `N('Direct Cash & Bank'!I${r})`,
        source: `IF(${hasAmt},"Direct Cash & Bank","")`,
      },
      d
        ? {
            date: toExcelDate(d.date),
            voucherNo: d.voucherNo,
            particulars: d.particulars,
            partyName: d.partyName,
            accountType: d.accountType,
            cashIn: d.cashIn,
            cashOut: d.cashOut,
            bankIn: d.bankIn,
            bankOut: d.bankOut,
            source: 'Direct Cash & Bank',
          }
        : null
    );
  }

  // Source 2: Sales Register (triggers whenever Amount Paid L > 0)
  for (let r = sRange.firstDataRowIdx; r <= sRange.lastTableRowIdx; r++) {
    const idx = r - sRange.firstDataRowIdx;
    const s = idx < sales.length ? sales[idx] : null;
    const pMode = s ? salesPaymentModes[idx] : 'Cash';
    const isCash = pMode === 'Cash';
    const hasAmt = `N('Sales Register'!L${r})>0`;
    pushSyncRow(
      {
        date: `IF(AND(${hasAmt},'Sales Register'!B${r}<>""),'Sales Register'!B${r},"")`,
        voucher: `IF(${hasAmt},'Sales Register'!A${r},"")`,
        particulars: `IF(${hasAmt},"Sales Receipt: "&'Sales Register'!E${r},"")`,
        party: `IF(${hasAmt},'Sales Register'!C${r},"")`,
        accountType: `IF(${hasAmt},"Sales","")`,
        cashIn: `IF(AND(${hasAmt},OR('Sales Register'!P${r}="Cash",'Sales Register'!P${r}="")),N('Sales Register'!L${r}),0)`,
        cashOut: '0',
        bankIn: `IF(AND(${hasAmt},'Sales Register'!P${r}<>"Cash",'Sales Register'!P${r}<>""),N('Sales Register'!L${r}),0)`,
        bankOut: '0',
        source: `IF(${hasAmt},"Auto: Sales Register","")`,
      },
      s && s.amountPaid > 0
        ? {
            date: toExcelDate(s.date),
            voucherNo: s.invoiceNo,
            particulars: `Sales Receipt: ${s.itemsDescription}`,
            partyName: s.customerName,
            accountType: 'Sales',
            cashIn: isCash ? s.amountPaid : 0,
            cashOut: 0,
            bankIn: !isCash ? s.amountPaid : 0,
            bankOut: 0,
            source: 'Auto: Sales Register',
          }
        : null
    );
  }

  // Source 3: Purchase Register (triggers whenever Amount Paid G > 0)
  for (let r = pRange.firstDataRowIdx; r <= pRange.lastTableRowIdx; r++) {
    const idx = r - pRange.firstDataRowIdx;
    const p = idx < purchases.length ? purchases[idx] : null;
    const isCash = p ? p.paymentMode === 'Cash' : true;
    const hasAmt = `N('Purchase Register'!G${r})>0`;
    pushSyncRow(
      {
        date: `IF(AND(${hasAmt},'Purchase Register'!B${r}<>""),'Purchase Register'!B${r},"")`,
        voucher: `IF(${hasAmt},'Purchase Register'!A${r},"")`,
        particulars: `IF(${hasAmt},"Purchase Payment: "&'Purchase Register'!E${r},"")`,
        party: `IF(${hasAmt},'Purchase Register'!C${r},"")`,
        accountType: `IF(${hasAmt},"Purchase","")`,
        cashIn: '0',
        cashOut: `IF(AND(${hasAmt},OR('Purchase Register'!K${r}="Cash",'Purchase Register'!K${r}="")),N('Purchase Register'!G${r}),0)`,
        bankIn: '0',
        bankOut: `IF(AND(${hasAmt},'Purchase Register'!K${r}<>"Cash",'Purchase Register'!K${r}<>""),N('Purchase Register'!G${r}),0)`,
        source: `IF(${hasAmt},"Auto: Purchase Register","")`,
      },
      p && p.amountPaid > 0
        ? {
            date: toExcelDate(p.date),
            voucherNo: p.billNo,
            particulars: `Purchase Payment: ${p.itemsDescription}`,
            partyName: p.supplierName,
            accountType: 'Purchase',
            cashIn: 0,
            cashOut: isCash ? p.amountPaid : 0,
            bankIn: 0,
            bankOut: !isCash ? p.amountPaid : 0,
            source: 'Auto: Purchase Register',
          }
        : null
    );
  }

  // Source 4: Daily Expenses (triggers whenever Amount F > 0)
  for (let r = eRange.firstDataRowIdx; r <= eRange.lastTableRowIdx; r++) {
    const idx = r - eRange.firstDataRowIdx;
    const e = idx < expenses.length ? expenses[idx] : null;
    const isCash = e ? e.paymentMode === 'Cash' : true;
    const hasAmt = `N('Daily Expenses'!F${r})>0`;
    pushSyncRow(
      {
        date: `IF(AND(${hasAmt},'Daily Expenses'!A${r}<>""),'Daily Expenses'!A${r},"")`,
        voucher: `IF(${hasAmt},'Daily Expenses'!B${r},"")`,
        particulars: `IF(${hasAmt},'Daily Expenses'!C${r}&" - "&'Daily Expenses'!D${r},"")`,
        party: `IF(${hasAmt},'Daily Expenses'!E${r},"")`,
        accountType: `IF(${hasAmt},"Expense","")`,
        cashIn: '0',
        cashOut: `IF(AND(${hasAmt},OR('Daily Expenses'!G${r}="Cash",'Daily Expenses'!G${r}="")),N('Daily Expenses'!F${r}),0)`,
        bankIn: '0',
        bankOut: `IF(AND(${hasAmt},'Daily Expenses'!G${r}<>"Cash",'Daily Expenses'!G${r}<>""),N('Daily Expenses'!F${r}),0)`,
        source: `IF(${hasAmt},"Auto: Daily Expenses","")`,
      },
      e && e.amount > 0
        ? {
            date: toExcelDate(e.date),
            voucherNo: e.voucherNo,
            particulars: `${e.category} - ${e.description}`,
            partyName: e.paidTo,
            accountType: 'Expense',
            cashIn: 0,
            cashOut: isCash ? e.amount : 0,
            bankIn: 0,
            bankOut: !isCash ? e.amount : 0,
            source: 'Auto: Daily Expenses',
          }
        : null
    );
  }

  // Source 5: Staff Salary (triggers whenever Status K = "Paid" and Net Payable J > 0)
  for (let r = salRange.firstDataRowIdx; r <= salRange.lastTableRowIdx; r++) {
    const idx = r - salRange.firstDataRowIdx;
    const st = idx < salary.length ? salary[idx] : null;
    const isCash = st ? st.paymentMode === 'Cash' : true;
    const isPaid = `AND(N('Staff Salary'!J${r})>0,'Staff Salary'!K${r}="Paid")`;
    pushSyncRow(
      {
        date: `IF(${isPaid},IF('Staff Salary'!L${r}<>"",'Staff Salary'!L${r},'Staff Salary'!D${r}),"")`,
        voucher: `IF(${isPaid},"SAL-"&'Staff Salary'!A${r},"")`,
        particulars: `IF(${isPaid},"Staff Salary ("&'Staff Salary'!F${r}&"d): "&'Staff Salary'!B${r},"")`,
        party: `IF(${isPaid},'Staff Salary'!B${r},"")`,
        accountType: `IF(${isPaid},"Salary","")`,
        cashIn: '0',
        cashOut: `IF(AND(${isPaid},OR('Staff Salary'!M${r}="Cash",'Staff Salary'!M${r}="")),N('Staff Salary'!J${r}),0)`,
        bankIn: '0',
        bankOut: `IF(AND(${isPaid},'Staff Salary'!M${r}<>"Cash",'Staff Salary'!M${r}<>""),N('Staff Salary'!J${r}),0)`,
        source: `IF(${isPaid},"Auto: Staff Salary","")`,
      },
      st && st.paymentStatus === 'Paid' && st.netPayable > 0
        ? {
            date: toExcelDate(st.paymentDate || st.monthYear),
            voucherNo: `SAL-${st.employeeId}`,
            particulars: `Staff Salary (${st.attendanceDays}d): ${st.employeeName}`,
            partyName: st.employeeName,
            accountType: 'Salary',
            cashIn: 0,
            cashOut: isCash ? st.netPayable : 0,
            bankIn: 0,
            bankOut: !isCash ? st.netPayable : 0,
            source: 'Auto: Staff Salary',
          }
        : null
    );
  }

  // Source 6: Loans & EMI (triggers whenever Total Paid H > 0)
  for (let r = lRange.firstDataRowIdx; r <= lRange.lastTableRowIdx; r++) {
    const idx = r - lRange.firstDataRowIdx;
    const l = idx < loans.length ? loans[idx] : null;
    const hasAmt = `N('Loans & EMI'!H${r})>0`;
    pushSyncRow(
      {
        date: `IF(${hasAmt},IF('Loans & EMI'!J${r}<>"",'Loans & EMI'!J${r},'Loans & EMI'!K${r}),"")`,
        voucher: `IF(${hasAmt},'Loans & EMI'!A${r},"")`,
        particulars: `IF(${hasAmt},"Loan Repayment: "&'Loans & EMI'!C${r},"")`,
        party: `IF(${hasAmt},'Loans & EMI'!B${r},"")`,
        accountType: `IF(${hasAmt},"Loan","")`,
        cashIn: '0',
        cashOut: '0',
        bankIn: '0',
        bankOut: `IF(${hasAmt},N('Loans & EMI'!H${r}),0)`,
        source: `IF(${hasAmt},"Auto: Loans & EMI","")`,
      },
      l && l.totalPaid > 0
        ? {
            date: toExcelDate(l.startDate || l.nextDueDate),
            voucherNo: l.loanNo,
            particulars: `Loan Repayment: ${l.loanType}`,
            partyName: l.lenderName,
            accountType: 'Loan',
            cashIn: 0,
            cashOut: 0,
            bankIn: 0,
            bankOut: l.totalPaid,
            source: 'Auto: Loans & EMI',
          }
        : null
    );
  }

  // Source 7: Cheques Register (triggers whenever Status H = "Cleared" and Amount G > 0)
  for (let r = cRange.firstDataRowIdx; r <= cRange.lastTableRowIdx; r++) {
    const idx = r - cRange.firstDataRowIdx;
    const c = idx < cheques.length ? cheques[idx] : null;
    const isCleared = `AND(N('Cheques Register'!G${r})>0,'Cheques Register'!H${r}="Cleared")`;
    pushSyncRow(
      {
        date: `IF(${isCleared},IF('Cheques Register'!F${r}<>"",'Cheques Register'!F${r},'Cheques Register'!E${r}),"")`,
        voucher: `IF(${isCleared},'Cheques Register'!A${r},"")`,
        particulars: `IF(${isCleared},"Cheque Cleared ("&'Cheques Register'!D${r}&"): "&'Cheques Register'!B${r},"")`,
        party: `IF(${isCleared},'Cheques Register'!C${r},"")`,
        accountType: `IF(${isCleared},IF('Cheques Register'!D${r}="Received","Customer Receipt","Vendor Payment"),"")`,
        cashIn: '0',
        cashOut: '0',
        bankIn: `IF(AND(${isCleared},'Cheques Register'!D${r}="Received"),N('Cheques Register'!G${r}),0)`,
        bankOut: `IF(AND(${isCleared},'Cheques Register'!D${r}="Issued"),N('Cheques Register'!G${r}),0)`,
        source: `IF(${isCleared},"Auto: Cheques Register","")`,
      },
      c && c.status === 'Cleared' && c.amount > 0
        ? {
            date: toExcelDate(c.clearingDate || c.dueDate || c.issueDate),
            voucherNo: c.chequeNo,
            particulars: `Cheque Cleared (${c.type}): ${c.bankName}`,
            partyName: c.partyName,
            accountType: c.type === 'Received' ? 'Customer Receipt' : 'Vendor Payment',
            cashIn: 0,
            cashOut: 0,
            bankIn: c.type === 'Received' ? c.amount : 0,
            bankOut: c.type === 'Issued' ? c.amount : 0,
            source: 'Auto: Cheques Register',
          }
        : null
    );
  }

  const syncEndRow = syncRow - 1;
  const DAYBOOK_CAPACITY = Math.max(180, syncedActiveEntries.length + 120);

  // ==========================================================================
  // 7E. CONSOLIDATED AUTO-SYNCED DAY BOOK SHEET (ZERO DOUBLE ENTRY, ZERO GAPS!)
  // ==========================================================================
  const dbCols: TrackerColumn[] = [
    { header: 'Date', width: 15, align: 'center', numFmt: DATE_FMT, isFormulaCol: true },
    { header: 'Voucher No', width: 16, align: 'center', isFormulaCol: true },
    { header: 'Particulars / Description', width: 42, align: 'left', isFormulaCol: true },
    { header: 'Party Name', width: 28, align: 'left', isFormulaCol: true },
    { header: 'Account Type', width: 20, align: 'left', isFormulaCol: true },
    { header: 'Cash In (+)', width: 17, align: 'right', numFmt: curFmt, isFormulaCol: true },
    { header: 'Cash Out (-)', width: 17, align: 'right', numFmt: curFmt, isFormulaCol: true },
    {
      header: 'Running Cash Bal',
      width: 21,
      align: 'right',
      numFmt: curFmt,
      isFormulaCol: true,
      formulaTint: COLORS.autoFormulaTint,
    },
    { header: 'Bank In (+)', width: 17, align: 'right', numFmt: curFmt, isFormulaCol: true },
    { header: 'Bank Out (-)', width: 17, align: 'right', numFmt: curFmt, isFormulaCol: true },
    {
      header: 'Running Bank Bal',
      width: 21,
      align: 'right',
      numFmt: curFmt,
      isFormulaCol: true,
      formulaTint: COLORS.autoBlueTint,
    },
    { header: 'Source Sheet', width: 24, align: 'left', isFormulaCol: true },
  ];

  setupTrackerBanner(
    wsDayBook,
    dbCols.length,
    `${company.name.toUpperCase()} — AUTO-SYNCED MASTER DAY BOOK (CASH & BANK)`,
    '100% AUTOMATIC: Enter data ONCE in Sales, Purchases, Expenses, Salary, Loans, Cheques, or Direct Cash & Bank -> Everything appears here automatically!',
    COLORS.emeraldDark,
    7
  );

  const totalCashIn = syncedActiveEntries.reduce((a, d) => a + d.cashIn, 0);
  const totalCashOut = syncedActiveEntries.reduce((a, d) => a + d.cashOut, 0);
  const closingCash = company.openingCash + totalCashIn - totalCashOut;
  const totalBankIn = syncedActiveEntries.reduce((a, d) => a + d.bankIn, 0);
  const totalBankOut = syncedActiveEntries.reduce((a, d) => a + d.bankOut, 0);
  const closingBank = company.openingBank + totalBankIn - totalBankOut;

  setSummaryPair(wsDayBook, 4, 1, 2, 'Opening Cash (Edit)', company.openingCash, curFmt, {
    isEditable: true,
    valueColorArgb: COLORS.emeraldDark,
  });
  setSummaryPair(
    wsDayBook,
    4,
    3,
    4,
    'Total Cash In (+)',
    { formula: `SUM(F8:F${TRACKER_MAX_ROW})`, result: totalCashIn },
    curFmt,
    { valueColorArgb: COLORS.emeraldText }
  );
  setSummaryPair(
    wsDayBook,
    4,
    5,
    6,
    'Total Cash Out (-)',
    { formula: `SUM(G8:G${TRACKER_MAX_ROW})`, result: totalCashOut },
    curFmt,
    { valueColorArgb: COLORS.roseText }
  );
  setSummaryPair(
    wsDayBook,
    4,
    7,
    8,
    'Closing Cash Balance',
    { formula: 'B4+D4-F4', result: closingCash },
    curFmt,
    { fillArgb: COLORS.emeraldSoft, valueColorArgb: COLORS.emeraldDark }
  );
  setSummaryPair(
    wsDayBook,
    4,
    10,
    11,
    'Total Liquidity (Cash+Bank)',
    { formula: 'H4+H5', result: closingCash + closingBank },
    curFmt,
    { fillArgb: COLORS.blueSoft, valueColorArgb: COLORS.blueDark }
  );

  setSummaryPair(wsDayBook, 5, 1, 2, 'Opening Bank (Edit)', company.openingBank, curFmt, {
    isEditable: true,
    valueColorArgb: COLORS.blueDark,
  });
  setSummaryPair(
    wsDayBook,
    5,
    3,
    4,
    'Total Bank In (+)',
    { formula: `SUM(I8:I${TRACKER_MAX_ROW})`, result: totalBankIn },
    curFmt,
    { valueColorArgb: COLORS.emeraldText }
  );
  setSummaryPair(
    wsDayBook,
    5,
    5,
    6,
    'Total Bank Out (-)',
    { formula: `SUM(J8:J${TRACKER_MAX_ROW})`, result: totalBankOut },
    curFmt,
    { valueColorArgb: COLORS.roseText }
  );
  setSummaryPair(
    wsDayBook,
    5,
    7,
    8,
    'Closing Bank Balance',
    { formula: 'B5+D5-F5', result: closingBank },
    curFmt,
    { fillArgb: COLORS.blueSoft, valueColorArgb: COLORS.blueDark }
  );
  setSummaryPair(
    wsDayBook,
    5,
    10,
    11,
    'Auto-Synced Entries',
    { formula: `IFERROR(MAX('_DayBookSync'!$A$3:$A$${syncEndRow}),0)`, result: syncedActiveEntries.length },
    INT_FMT,
    { fillArgb: COLORS.slateSub }
  );
  wsDayBook.getRow(6).height = 8;

  let runCash = company.openingCash;
  let runBank = company.openingBank;
  const dbBals: { cash: number; bank: number }[] = [];
  const dbRowsInit = syncedActiveEntries.map((row) => {
    runCash = runCash + row.cashIn - row.cashOut;
    runBank = runBank + row.bankIn - row.bankOut;
    dbBals.push({ cash: runCash, bank: runBank });
    return [
      row.date,
      row.voucherNo,
      row.particulars,
      row.partyName,
      row.accountType,
      row.cashIn,
      row.cashOut,
      runCash,
      row.bankIn,
      row.bankOut,
      runBank,
      row.source,
    ];
  });

  const dbRange = addTrackerTable(
    wsDayBook,
    'Tbl_DayBook',
    7,
    dbCols,
    dbRowsInit,
    DAYBOOK_CAPACITY - syncedActiveEntries.length,
    'TableStyleMedium7',
    COLORS.emeraldDark,
    false
  );

  for (let r = dbRange.firstDataRowIdx; r <= dbRange.lastTableRowIdx; r++) {
    const idx = r - dbRange.firstDataRowIdx;
    const entry = idx < syncedActiveEntries.length ? syncedActiveEntries[idx] : null;
    const matchExpr = `MATCH(ROW()-7,'_DayBookSync'!$A$3:$A$${syncEndRow},0)`;
    const isAlt = idx % 2 === 1;

    // Give non-balance columns clean white/zebra background while keeping formula protection LOCKED
    ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'I', 'J', 'L'].forEach((colLet) => {
      wsDayBook.getCell(`${colLet}${r}`).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isAlt ? COLORS.slateZebra : COLORS.white },
      };
    });

    wsDayBook.getCell(`A${r}`).value = {
      formula: `IFERROR(INDEX('_DayBookSync'!$B$3:$B$${syncEndRow},${matchExpr}),"")`,
      result: entry ? entry.date ?? '' : '',
    };
    wsDayBook.getCell(`B${r}`).value = {
      formula: `IFERROR(INDEX('_DayBookSync'!$C$3:$C$${syncEndRow},${matchExpr}),"")`,
      result: entry ? entry.voucherNo : '',
    };
    wsDayBook.getCell(`C${r}`).value = {
      formula: `IFERROR(INDEX('_DayBookSync'!$D$3:$D$${syncEndRow},${matchExpr}),"")`,
      result: entry ? entry.particulars : '',
    };
    wsDayBook.getCell(`D${r}`).value = {
      formula: `IFERROR(INDEX('_DayBookSync'!$E$3:$E$${syncEndRow},${matchExpr}),"")`,
      result: entry ? entry.partyName : '',
    };
    wsDayBook.getCell(`E${r}`).value = {
      formula: `IFERROR(INDEX('_DayBookSync'!$F$3:$F$${syncEndRow},${matchExpr}),"")`,
      result: entry ? entry.accountType : '',
    };
    wsDayBook.getCell(`F${r}`).value = {
      formula: `IFERROR(INDEX('_DayBookSync'!$G$3:$G$${syncEndRow},${matchExpr}),"")`,
      result: entry ? entry.cashIn : '',
    };
    wsDayBook.getCell(`G${r}`).value = {
      formula: `IFERROR(INDEX('_DayBookSync'!$H$3:$H$${syncEndRow},${matchExpr}),"")`,
      result: entry ? entry.cashOut : '',
    };
    wsDayBook.getCell(`I${r}`).value = {
      formula: `IFERROR(INDEX('_DayBookSync'!$I$3:$I$${syncEndRow},${matchExpr}),"")`,
      result: entry ? entry.bankIn : '',
    };
    wsDayBook.getCell(`J${r}`).value = {
      formula: `IFERROR(INDEX('_DayBookSync'!$J$3:$J$${syncEndRow},${matchExpr}),"")`,
      result: entry ? entry.bankOut : '',
    };
    wsDayBook.getCell(`L${r}`).value = {
      formula: `IFERROR(INDEX('_DayBookSync'!$K$3:$K$${syncEndRow},${matchExpr}),"")`,
      result: entry ? entry.source : '',
    };
    wsDayBook.getCell(`L${r}`).font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: COLORS.textMuted } };

    if (entry) {
      if (entry.cashIn > 0) {
        wsDayBook.getCell(`F${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.emeraldText } };
      }
      if (entry.cashOut > 0) {
        wsDayBook.getCell(`G${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.roseText } };
      }
      if (entry.bankIn > 0) {
        wsDayBook.getCell(`I${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.emeraldText } };
      }
      if (entry.bankOut > 0) {
        wsDayBook.getCell(`J${r}`).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.roseText } };
      }
    }

    const cashBalCell = wsDayBook.getCell(`H${r}`);
    cashBalCell.value = {
      formula: `IF(AND(A${r}="",B${r}="",C${r}=""),"",$B$4+SUM($F$8:F${r})-SUM($G$8:G${r}))`,
      result: entry ? dbBals[idx].cash : '',
    };
    cashBalCell.numFmt = curFmt;
    cashBalCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.emeraldDark } };

    const bankBalCell = wsDayBook.getCell(`K${r}`);
    bankBalCell.value = {
      formula: `IF(AND(A${r}="",B${r}="",C${r}=""),"",$B$5+SUM($I$8:I${r})-SUM($J$8:J${r}))`,
      result: entry ? dbBals[idx].bank : '',
    };
    bankBalCell.numFmt = curFmt;
    bankBalCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.blueText } };
  }

  // ==========================================================================
  // 8. MONTHLY REPORTS (LIVE SUMIFS OVER 12 ROLLING MONTHS — AUTO-UPDATES!)
  // ==========================================================================
  const monthlySummary = aggregateMonthlyFinancials(dayBook, sales, expenses);
  const monthlyByKey = new Map(monthlySummary.map((m) => [m.monthKey, m]));

  // Build 12 rolling months starting from earliest recorded month (or 4 months before today)
  const earliestKey = monthlySummary[0]?.monthKey || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const [startYear, startMonth] = earliestKey.split('-').map(Number);
  const monthPeriods: { year: number; month: number; key: string; label: string }[] = [];
  const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  for (let i = 0; i < 12; i++) {
    const d = new Date(Date.UTC(startYear, startMonth - 1 + i, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const key = `${y}-${String(m).padStart(2, '0')}`;
    monthPeriods.push({ year: y, month: m, key, label: `${MONTH_SHORT[m - 1]} ${y}` });
  }

  const monthlyCols: TrackerColumn[] = [
    { header: 'Month', width: 18, align: 'left' },
    { header: 'Sales Revenue', width: 22, align: 'right', numFmt: curFmt, isFormulaCol: true },
    { header: 'Sales MoM %', width: 18, align: 'right', numFmt: '+0.0%;-0.0%;0.0%', isFormulaCol: true },
    { header: 'Day Book Inflow', width: 22, align: 'right', numFmt: curFmt, isFormulaCol: true },
    { header: 'Day Book Outflow', width: 22, align: 'right', numFmt: curFmt, isFormulaCol: true },
    {
      header: 'Net Cash Flow',
      width: 22,
      align: 'right',
      numFmt: curFmt,
      isFormulaCol: true,
      formulaTint: COLORS.autoBlueTint,
    },
    { header: 'Daily Expenses', width: 22, align: 'right', numFmt: curFmt, isFormulaCol: true },
    {
      header: 'Net Surplus (Sales - Exp)',
      width: 28,
      align: 'right',
      numFmt: curFmt,
      isFormulaCol: true,
      formulaTint: COLORS.autoFormulaTint,
    },
  ];
  setupTrackerBanner(
    wsMonthly,
    monthlyCols.length,
    `${company.name.toUpperCase()} — LIVE 12-MONTH PERFORMANCE REPORT`,
    '100% Live SUMIFS Formulas: Automatically updates whenever you add dated entries to Day Book, Sales Register, or Daily Expenses',
    COLORS.blueDark,
    4
  );

  const monthlyRowsInit = monthPeriods.map((mp) => {
    const existing = monthlyByKey.get(mp.key);
    return [
      mp.label,
      existing?.salesRevenue ?? 0,
      null,
      existing?.dayBookInflow ?? 0,
      existing?.dayBookOutflow ?? 0,
      existing?.netCashFlow ?? 0,
      existing?.expensesTotal ?? 0,
      existing?.netSurplus ?? 0,
    ];
  });
  const mRange = addTrackerTable(
    wsMonthly,
    'Tbl_MonthlyReports',
    4,
    monthlyCols,
    monthlyRowsInit,
    0,
    'TableStyleMedium9',
    COLORS.blueDark,
    false
  );

  monthPeriods.forEach((mp, idx) => {
    const r = mRange.firstDataRowIdx + idx;
    const existing = monthlyByKey.get(mp.key);
    const startDateFn = `DATE(${mp.year},${mp.month},1)`;
    const endDateFn = `EOMONTH(${startDateFn},0)`;

    wsMonthly.getCell(`B${r}`).value = {
      formula: `SUMIFS('Sales Register'!$K$8:$K$${TRACKER_MAX_ROW},'Sales Register'!$B$8:$B$${TRACKER_MAX_ROW},">="&${startDateFn},'Sales Register'!$B$8:$B$${TRACKER_MAX_ROW},"<="&${endDateFn})`,
      result: existing?.salesRevenue ?? 0,
    };

    if (idx > 0) {
      const prevExisting = monthlyByKey.get(monthPeriods[idx - 1].key);
      const momVal =
        existing && prevExisting && prevExisting.salesRevenue > 0
          ? (existing.salesRevenue - prevExisting.salesRevenue) / prevExisting.salesRevenue
          : '';
      wsMonthly.getCell(`C${r}`).value = {
        formula: `IF(AND(B${r}>0,B${r - 1}>0),(B${r}-B${r - 1})/B${r - 1},"")`,
        result: momVal,
      };
      if (typeof momVal === 'number') {
        wsMonthly.getCell(`C${r}`).font = {
          name: 'Calibri',
          size: 10,
          bold: true,
          color: { argb: momVal >= 0 ? COLORS.emeraldText : COLORS.roseText },
        };
      }
    } else {
      wsMonthly.getCell(`C${r}`).value = '-';
      wsMonthly.getCell(`C${r}`).alignment = { vertical: 'middle', horizontal: 'center' };
    }

    wsMonthly.getCell(`D${r}`).value = {
      formula: `SUMIFS('Day Book'!$F$8:$F$${TRACKER_MAX_ROW},'Day Book'!$A$8:$A$${TRACKER_MAX_ROW},">="&${startDateFn},'Day Book'!$A$8:$A$${TRACKER_MAX_ROW},"<="&${endDateFn})+SUMIFS('Day Book'!$I$8:$I$${TRACKER_MAX_ROW},'Day Book'!$A$8:$A$${TRACKER_MAX_ROW},">="&${startDateFn},'Day Book'!$A$8:$A$${TRACKER_MAX_ROW},"<="&${endDateFn})`,
      result: existing?.dayBookInflow ?? 0,
    };

    wsMonthly.getCell(`E${r}`).value = {
      formula: `SUMIFS('Day Book'!$G$8:$G$${TRACKER_MAX_ROW},'Day Book'!$A$8:$A$${TRACKER_MAX_ROW},">="&${startDateFn},'Day Book'!$A$8:$A$${TRACKER_MAX_ROW},"<="&${endDateFn})+SUMIFS('Day Book'!$J$8:$J$${TRACKER_MAX_ROW},'Day Book'!$A$8:$A$${TRACKER_MAX_ROW},">="&${startDateFn},'Day Book'!$A$8:$A$${TRACKER_MAX_ROW},"<="&${endDateFn})`,
      result: existing?.dayBookOutflow ?? 0,
    };

    const ncf = existing?.netCashFlow ?? 0;
    wsMonthly.getCell(`F${r}`).value = { formula: `D${r}-E${r}`, result: ncf };
    wsMonthly.getCell(`F${r}`).font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: ncf >= 0 ? COLORS.blueText : COLORS.roseText },
    };

    wsMonthly.getCell(`G${r}`).value = {
      formula: `SUMIFS('Daily Expenses'!$F$8:$F$${TRACKER_MAX_ROW},'Daily Expenses'!$A$8:$A$${TRACKER_MAX_ROW},">="&${startDateFn},'Daily Expenses'!$A$8:$A$${TRACKER_MAX_ROW},"<="&${endDateFn})`,
      result: existing?.expensesTotal ?? 0,
    };

    const surp = existing?.netSurplus ?? 0;
    wsMonthly.getCell(`H${r}`).value = { formula: `B${r}-G${r}`, result: surp };
    wsMonthly.getCell(`H${r}`).font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: surp >= 0 ? COLORS.emeraldText : COLORS.roseText },
    };
  });

  const mTotalsRowIdx = mRange.lastTableRowIdx + 1;
  const sumMonthlySales = monthlySummary.reduce((a, m) => a + m.salesRevenue, 0);
  const sumMonthlyIn = monthlySummary.reduce((a, m) => a + m.dayBookInflow, 0);
  const sumMonthlyOut = monthlySummary.reduce((a, m) => a + m.dayBookOutflow, 0);
  const sumMonthlyExp = monthlySummary.reduce((a, m) => a + m.expensesTotal, 0);
  wsMonthly.getRow(mTotalsRowIdx).values = [
    '12-MONTH TOTALS',
    { formula: `SUM(B${mRange.firstDataRowIdx}:B${mRange.lastTableRowIdx})`, result: sumMonthlySales },
    '',
    { formula: `SUM(D${mRange.firstDataRowIdx}:D${mRange.lastTableRowIdx})`, result: sumMonthlyIn },
    { formula: `SUM(E${mRange.firstDataRowIdx}:E${mRange.lastTableRowIdx})`, result: sumMonthlyOut },
    { formula: `SUM(F${mRange.firstDataRowIdx}:F${mRange.lastTableRowIdx})`, result: sumMonthlyIn - sumMonthlyOut },
    { formula: `SUM(G${mRange.firstDataRowIdx}:G${mRange.lastTableRowIdx})`, result: sumMonthlyExp },
    { formula: `SUM(H${mRange.firstDataRowIdx}:H${mRange.lastTableRowIdx})`, result: sumMonthlySales - sumMonthlyExp },
  ];
  wsMonthly.getRow(mTotalsRowIdx).height = 26;
  monthlyCols.forEach((col, idx) => {
    const c = wsMonthly.getRow(mTotalsRowIdx).getCell(idx + 1);
    c.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: COLORS.textDark } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.blueSoft } };
    c.alignment = { vertical: 'middle', horizontal: col.align || 'left' };
    if (col.numFmt && c.value !== '') c.numFmt = col.numFmt;
    c.border = TOTALS_BORDER;
  });

  // ==========================================================================
  // 9. ACTIVITY HISTORY
  // ==========================================================================
  const histCols: TrackerColumn[] = [
    { header: 'Timestamp', width: 22, align: 'center' },
    { header: 'Action', width: 16, align: 'center' },
    { header: 'Module', width: 19, align: 'left' },
    { header: 'Ref / Voucher #', width: 18, align: 'center' },
    { header: 'Party / Subject', width: 28, align: 'left' },
    { header: 'Activity Details', width: 44, align: 'left' },
    { header: 'Amount', width: 17, align: 'right', numFmt: curFmt },
    { header: 'User', width: 22, align: 'left' },
  ];
  setupTrackerBanner(
    wsHistory,
    histCols.length,
    `${company.name.toUpperCase()} — ACTIVITY AUDIT TRAIL`,
    'Chronological change history exported from the accounting dashboard',
    COLORS.slateHeader,
    4
  );
  const histRowsData = history.map((h) => [
    h.timestamp,
    h.action,
    h.module,
    h.referenceNo || '-',
    h.partyOrSubject,
    h.details,
    h.amount !== undefined ? h.amount : null,
    h.user,
  ]);
  const hRange = addTrackerTable(
    wsHistory,
    'Tbl_ActivityHistory',
    4,
    histCols,
    histRowsData,
    5,
    'TableStyleMedium2',
    COLORS.slateHeader,
    false
  );
  history.forEach((h, idx) => {
    applyStatusStyle(wsHistory.getCell(`B${hRange.firstDataRowIdx + idx}`), h.action);
  });

  // ==========================================================================
  // 10. EXECUTIVE DASHBOARD (LINKED TO ALL TOP SUMMARY BARS + QUICK START GUIDE)
  // ==========================================================================
  wsDash.columns = [
    { width: 42 },
    { width: 22 },
    { width: 34 },
    { width: 4 },
    { width: 38 },
    { width: 22 },
  ];
  setupTrackerBanner(
    wsDash,
    6,
    `${company.name.toUpperCase()} — EXECUTIVE FINANCIAL DASHBOARD`,
    `${company.tagline}  |  Tax ID: ${company.taxId}  |  All totals auto-update as you enter daily rows`,
    COLORS.brandDark,
    3
  );

  const grossProfit = totalSalesVal - totalPurchasesVal;
  const netProfit = grossProfit - totalExpensesVal - totalPayrollVal;
  const netMargin = totalSalesVal > 0 ? netProfit / totalSalesVal : 0;

  // Left: Profit & Loss Statement
  wsDash.mergeCells('A4:C4');
  const plHead = wsDash.getCell('A4');
  plHead.value = 'PROFIT & LOSS STATEMENT (AUTO-CALCULATED)';
  plHead.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.white } };
  plHead.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.emeraldDark } };
  plHead.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  wsDash.getRow(4).height = 25;

  const plColHead = wsDash.getRow(5);
  plColHead.height = 22;
  ['Line Item', 'Amount', 'Linked Sheet'].forEach((text, i) => {
    const c = plColHead.getCell(i + 1);
    c.value = text;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.textDark } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateSub } };
    c.alignment = { vertical: 'middle', horizontal: i === 1 ? 'right' : 'left' };
    c.border = THIN_BORDER;
  });

  const plItems = [
    { label: 'Total Sales Revenue', formula: "'Sales Register'!B4", result: totalSalesVal, note: 'Sales Register Top Total' },
    { label: 'Less: Cost of Goods Purchased', formula: "'Purchase Register'!B4", result: totalPurchasesVal, note: 'Purchase Register Top Total' },
    { label: 'Gross Trading Profit', formula: 'B6-B7', result: grossProfit, note: 'Sales - Purchases', bold: true, fill: COLORS.slateZebra },
    { label: 'Less: Daily Operational Expenses', formula: "'Daily Expenses'!B4", result: totalExpensesVal, note: 'Daily Expenses Top Total' },
    { label: 'Less: Staff Daily Salary Payroll', formula: "'Staff Salary'!F4", result: totalPayrollVal, note: 'Staff Salary Top Total' },
    {
      label: 'NET OPERATING PROFIT',
      formula: 'B8-B9-B10',
      result: netProfit,
      note: 'Gross Profit - Expenses - Salary',
      bold: true,
      fill: netProfit >= 0 ? COLORS.emeraldSoft : COLORS.roseSoft,
    },
    { label: 'Net Operating Margin (%)', formula: 'IF(B6>0,B11/B6,0)', result: netMargin, note: 'Net Profit / Sales', bold: true, fmt: PCT_FMT },
  ];

  plItems.forEach((item, idx) => {
    const r = 6 + idx;
    const row = wsDash.getRow(r);
    row.height = item.bold ? 24 : 21;
    const c1 = row.getCell(1);
    const c2 = row.getCell(2);
    const c3 = row.getCell(3);
    c1.value = item.label;
    c2.value = { formula: item.formula, result: item.result };
    c3.value = item.note;
    c1.font = { name: 'Calibri', size: 10, bold: !!item.bold, color: { argb: COLORS.textDark } };
    c2.font = {
      name: 'Calibri',
      size: item.bold ? 11 : 10,
      bold: !!item.bold,
      color: {
        argb:
          item.label === 'NET OPERATING PROFIT'
            ? netProfit >= 0
              ? COLORS.emeraldText
              : COLORS.roseText
            : COLORS.textDark,
      },
    };
    c3.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: COLORS.textMuted } };
    c1.alignment = { vertical: 'middle', horizontal: 'left' };
    c2.alignment = { vertical: 'middle', horizontal: 'right' };
    c3.alignment = { vertical: 'middle', horizontal: 'left' };
    c2.numFmt = item.fmt || curFmt;
    [c1, c2, c3].forEach((c) => {
      c.border = item.label === 'NET OPERATING PROFIT' ? TOTALS_BORDER : THIN_BORDER;
      if (item.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: item.fill } };
    });
  });

  // Right: Cash & Liquidity Position
  wsDash.mergeCells('E4:F4');
  const liqHead = wsDash.getCell('E4');
  liqHead.value = 'LIVE CASH, BANK & DUES';
  liqHead.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.white } };
  liqHead.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.blueDark } };
  liqHead.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  wsDash.getCell('E5').value = 'Account / Balance';
  wsDash.getCell('F5').value = 'Live Balance';
  [wsDash.getCell('E5'), wsDash.getCell('F5')].forEach((c, i) => {
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.textDark } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateSub } };
    c.alignment = { vertical: 'middle', horizontal: i === 1 ? 'right' : 'left' };
    c.border = THIN_BORDER;
  });

  const liqItems = [
    { label: 'Closing Cash in Hand (Day Book)', formula: "'Day Book'!H4", result: closingCash, bold: true },
    { label: 'Closing Bank Balance (Day Book)', formula: "'Day Book'!H5", result: closingBank, bold: true },
    { label: 'TOTAL AVAILABLE LIQUIDITY', formula: 'F6+F7', result: closingCash + closingBank, bold: true, fill: COLORS.blueSoft },
    { label: 'Accounts Receivable (Sales Due)', formula: "'Sales Register'!F4", result: totalSalesDue },
    { label: 'Accounts Payable (Supplier Due)', formula: "'Purchase Register'!F4", result: totalPurchasesDue },
    { label: 'Active Loans Remaining Principal', formula: "'Loans & EMI'!H4", result: totalLoanRem },
    { label: 'Pending Received Cheques', formula: "'Cheques Register'!D4", result: pendingRecChq },
  ];

  liqItems.forEach((item, idx) => {
    const r = 6 + idx;
    const cE = wsDash.getCell(`E${r}`);
    const cF = wsDash.getCell(`F${r}`);
    cE.value = item.label;
    cF.value = { formula: item.formula, result: item.result };
    cE.font = { name: 'Calibri', size: 10, bold: !!item.bold, color: { argb: COLORS.textDark } };
    cF.font = {
      name: 'Calibri',
      size: item.bold ? 11 : 10,
      bold: !!item.bold,
      color: { argb: item.fill ? COLORS.blueText : COLORS.textDark },
    };
    cE.alignment = { vertical: 'middle', horizontal: 'left' };
    cF.alignment = { vertical: 'middle', horizontal: 'right' };
    cF.numFmt = curFmt;
    [cE, cF].forEach((c) => {
      c.border = item.fill ? TOTALS_BORDER : THIN_BORDER;
      if (item.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: item.fill } };
    });
  });

  // Link Dashboard banner dynamically to editable Company Details (B15:B20)
  wsDash.getCell('A1').value = {
    formula: 'UPPER(B15)&" — EXECUTIVE FINANCIAL DASHBOARD"',
    result: `${company.name.toUpperCase()} — EXECUTIVE FINANCIAL DASHBOARD`,
  };
  wsDash.getCell('A2').value = {
    formula: 'B16&"  |  "&B17&"  |  "&B19',
    result: `${company.tagline}  |  ${company.taxId}  |  ${company.phone}`,
  };

  // Row 14–20 Left: EDITABLE COMPANY DETAILS (ONLY UNLOCKED SECTION ON DASHBOARD)
  wsDash.mergeCells('A14:C14');
  const compHead = wsDash.getCell('A14');
  compHead.value = 'COMPANY DETAILS (EDITABLE — UNLOCKED)';
  compHead.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.white } };
  compHead.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.amberDark } };
  compHead.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  wsDash.getRow(14).height = 25;

  const companyDetailRows = [
    { label: 'Company Name', value: company.name },
    { label: 'Business Tagline', value: company.tagline },
    { label: 'Tax ID / GSTIN', value: company.taxId },
    { label: 'Business Address', value: company.address },
    { label: 'Phone Number', value: company.phone },
    { label: 'Email Address', value: company.email },
  ];

  companyDetailRows.forEach((item, idx) => {
    const r = 15 + idx;
    wsDash.getRow(r).height = 22;
    wsDash.mergeCells(`B${r}:C${r}`);
    const cLabel = wsDash.getCell(`A${r}`);
    const cVal = wsDash.getCell(`B${r}`);
    cLabel.value = item.label;
    cLabel.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.textMuted } };
    cLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateSub } };
    cLabel.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    cLabel.border = THIN_BORDER;
    cLabel.protection = { locked: true };

    cVal.value = item.value;
    cVal.font = { name: 'Calibri', size: 10, bold: idx === 0, color: { argb: COLORS.textDark } };
    cVal.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.inputYellow } };
    cVal.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    cVal.border = THIN_BORDER;
    cVal.protection = { locked: false };
    wsDash.getCell(`C${r}`).protection = { locked: false };
    wsDash.getCell(`C${r}`).border = THIN_BORDER;
  });

  // Row 14–20 Right: MASTER LISTS & PROTECTION SUMMARY (LOCKED)
  wsDash.mergeCells('E14:F14');
  const masterHead = wsDash.getCell('E14');
  masterHead.value = 'MASTER LISTS & WORKBOOK PROTECTION';
  masterHead.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.white } };
  masterHead.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
  masterHead.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const masterSummaryItems: {
    label: string;
    value: ExcelJS.CellValue;
    fmt?: string;
    align?: 'left' | 'right';
  }[] = [
    {
      label: 'Total Staff (Staff Details Sheet)',
      value: { formula: "'Staff Details'!B4", result: resolvedStaff.length },
      fmt: INT_FMT,
      align: 'right',
    },
    {
      label: 'Active Staff Members',
      value: { formula: "'Staff Details'!D4", result: resolvedStaff.length },
      fmt: INT_FMT,
      align: 'right',
    },
    {
      label: 'Total Suppliers (Suppliers Sheet)',
      value: { formula: "'Suppliers'!B4", result: resolvedSuppliers.length },
      fmt: INT_FMT,
      align: 'right',
    },
    {
      label: 'Total Supplier Billed',
      value: { formula: "'Suppliers'!F4", result: totalSupBilled },
      fmt: curFmt,
      align: 'right',
    },
    {
      label: 'Total Supplier Payable Due',
      value: { formula: "'Suppliers'!H4", result: totalSupPayable },
      fmt: curFmt,
      align: 'right',
    },
    {
      label: 'Sheet Lock Protection',
      value: 'Protected (Only Entry & Company Unlocked)',
      align: 'left',
    },
  ];

  masterSummaryItems.forEach((item, idx) => {
    const r = 15 + idx;
    const cE = wsDash.getCell(`E${r}`);
    const cF = wsDash.getCell(`F${r}`);
    cE.value = item.label;
    cF.value = item.value;
    cE.font = { name: 'Calibri', size: 10, color: { argb: COLORS.textDark } };
    cF.font = {
      name: 'Calibri',
      size: item.align === 'left' ? 9.5 : 10,
      bold: true,
      color: { argb: item.align === 'left' ? COLORS.emeraldText : COLORS.textDark },
    };
    cE.alignment = { vertical: 'middle', horizontal: 'left' };
    cF.alignment = { vertical: 'middle', horizontal: item.align || 'right' };
    if (item.fmt) cF.numFmt = item.fmt;
    [cE, cF].forEach((c) => {
      c.border = THIN_BORDER;
      c.protection = { locked: true };
    });
  });

  // Bottom Full-Width Quick Start Guide: PROTECTED TRACKER & MASTER LISTS
  wsDash.mergeCells('A22:F22');
  const guideHead = wsDash.getCell('A22');
  guideHead.value = 'HOW TO USE THIS PROTECTED EXCEL TRACKER';
  guideHead.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.white } };
  guideHead.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateHeader } };
  guideHead.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  wsDash.getRow(22).height = 25;

  const steps = [
    '1. ZERO DOUBLE ENTRY (Auto-Synced Day Book): Enter transactions ONCE in Sales Register, Purchase Register, Daily Expenses, Staff Salary, Loans & EMI, or Cheques Register — they appear automatically inside "Day Book" with live Cash & Bank balances!',
    '2. Contra & Misc Cash/Bank: For cash-to-bank deposits, owner capital, or misc receipts/payments not belonging to another register, enter them in the "Direct Cash & Bank" sheet — they also sync automatically into "Day Book".',
    '3. Master Staff & Suppliers Dropdowns: Add staff in "Staff Details" and suppliers in "Suppliers". Staff Salary auto-fills Employee ID, Designation & Daily Rate when you pick a Staff Name from the dropdown.',
    '4. Protected Sheets: All headers, totals, reports, auto-synced Day Book rows, and formula cells are LOCKED so nothing can break accidentally. Only data-entry cells, yellow Company Details above, and Opening Cash/Bank on Day Book are unlocked.',
  ];
  steps.forEach((step, idx) => {
    const r = 23 + idx;
    wsDash.mergeCells(`A${r}:F${r}`);
    const cell = wsDash.getCell(`A${r}`);
    cell.value = step;
    cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.textDark } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: idx % 2 === 0 ? COLORS.white : COLORS.slateZebra },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true };
    cell.border = THIN_BORDER;
    cell.protection = { locked: true };
    wsDash.getRow(r).height = 28;
  });

  // Apply Excel Sheet Protection to ALL sheets (keeps ONLY unlocked entry cells & company details editable)
  const allSheets = [
    wsDash,
    wsDayBook,
    wsDirectCB,
    wsMonthly,
    wsSales,
    wsPurchases,
    wsSalary,
    wsLoans,
    wsCheques,
    wsExpenses,
    wsStaffDetails,
    wsSuppliers,
    wsHistory,
    wsSync,
  ];
  for (const sheet of allSheets) {
    if (officialLogoImageId !== undefined && sheet.name !== '_DayBookSync') {
      const imageColumn = Math.max(0, sheet.columnCount - 3);
      sheet.addImage(officialLogoImageId, {
        tl: { col: imageColumn, row: 0.08 },
        ext: { width: 92, height: 34 },
      });
    }
    await protectTrackerSheet(sheet);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
}

let lastExportBlobUrl: string | null = null;

export async function exportCompleteExcelWorkbook(
  data: ExcelWorkbookData
): Promise<{ url: string; fileName: string; isServerUrl: boolean }> {
  const safeName = (data.company.name || 'RSS_Account_Ledger')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const fallbackFileName = `${safeName}_Accounts_${new Date().toISOString().slice(0, 10)}.xlsx`;

  try {
    const response = await fetch('/api/prepare-excel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (response.ok) {
      const payload = (await response.json()) as { downloadUrl?: string; fileName?: string };
      if (payload.downloadUrl) {
        const fileName = payload.fileName || fallbackFileName;
        const link = document.createElement('a');
        link.href = payload.downloadUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return { url: payload.downloadUrl, fileName, isServerUrl: true };
      }
    }
  } catch {
    // Fall back to client-side ExcelJS buffer generation below
  }

  const buffer = await buildFormattedExcelBuffer(data);
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  if (lastExportBlobUrl) {
    URL.revokeObjectURL(lastExportBlobUrl);
  }
  const url = URL.createObjectURL(blob);
  lastExportBlobUrl = url;

  const link = document.createElement('a');
  link.href = url;
  link.download = fallbackFileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return { url, fileName: fallbackFileName, isServerUrl: false };
}
