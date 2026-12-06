import React, { useMemo, useState } from 'react';
import { Printer, X, CheckSquare, Square } from 'lucide-react';
import { CompanyProfile, SheetTab } from '../types';
import { RSSLogo } from './RSSLogo';
import { formatCurrency } from '../utils/formatters';

type Row = Record<string, unknown>;

interface SheetPrintPreviewProps {
  activeTab: SheetTab;
  company: CompanyProfile;
  currency: string;
  data: {
    dayBook: Row[];
    sales: Row[];
    purchases: Row[];
    customers: Row[];
    suppliers: Row[];
    staff: Row[];
    banks: Row[];
    salary: Row[];
    staffLoans: Row[];
    loans: Row[];
    cheques: Row[];
    expenses: Row[];
    history: Row[];
    expenseBudgets: Record<string, number>;
    globalSearch: string;
  };
  onClose: () => void;
}

const TITLES: Partial<Record<SheetTab, string>> = {
  dashboard: 'Dashboard & Profit and Loss',
  reports: 'Financial Reports',
  directory: 'Linked Profiles',
  daybook: 'Day Book',
  sales: 'Sales Register',
  purchases: 'Purchases',
  customers: 'Customers Master',
  suppliers: 'Suppliers Master',
  staff: 'Staff Directory',
  banks: 'Bank Accounts',
  salary: 'Staff Salary',
  staff_loans: 'Staff Loans',
  loans: 'Loans & EMI',
  cheques: 'Cheques Register',
  expenses: 'Daily Expenses',
  budgeting: 'Budgeting',
  history: 'Activity History',
};

const LABELS: Record<string, string> = {
  date: 'DATE', voucherNo: 'VOUCHER NO', invoiceNo: 'INVOICE NO', billNo: 'BILL NO',
  customerName: 'CUSTOMER', supplierName: 'SUPPLIER', employeeName: 'EMPLOYEE',
  employeeId: 'EMPLOYEE ID', particulars: 'PARTICULARS', partyName: 'PARTY NAME',
  transactionDetails: 'TRANSACTION DETAILS', cashIn: 'CASH IN', cashOut: 'CASH OUT',
  cashBalance: 'CASH BALANCE', bankIn: 'BANK IN', bankOut: 'BANK OUT',
  bankBalance: 'BANK BALANCE', remarks: 'REMARKS', totalAmount: 'TOTAL AMOUNT',
  amountPaid: 'AMOUNT PAID', balanceDue: 'BALANCE DUE', paymentStatus: 'PAYMENT STATUS',
  mobileNumber: 'MOBILE', address: 'ADDRESS', email: 'EMAIL', accountName: 'ACCOUNT NAME',
  bankName: 'BANK', accountNumber: 'ACCOUNT NUMBER', branch: 'BRANCH',
  accountType: 'ACCOUNT TYPE', openingBalance: 'OPENING BALANCE', name: 'NAME',
  designation: 'DESIGNATION', dailyRate: 'DAILY RATE', monthYear: 'MONTH',
  attendanceDays: 'ATTENDANCE DAYS', baseSalary: 'BASE SALARY', overtimeBonus: 'OVERTIME',
  advanceDeductions: 'ADVANCE DEDUCTIONS', loanDeductions: 'LOAN DEDUCTIONS',
  netPayable: 'NET PAYABLE', paymentDate: 'PAYMENT DATE', loanId: 'LOAN ID',
  loanAmount: 'LOAN AMOUNT', totalRepaid: 'TOTAL REPAID', balanceRemaining: 'BALANCE REMAINING',
  lenderName: 'LENDER', loanType: 'LOAN TYPE', principalAmount: 'PRINCIPAL',
  interestRateAnnual: 'INTEREST RATE', tenureMonths: 'TENURE (MONTHS)', monthlyEMI: 'MONTHLY EMI',
  totalPaid: 'TOTAL PAID', remainingPrincipal: 'REMAINING PRINCIPAL', startDate: 'START DATE',
  nextDueDate: 'NEXT DUE DATE', chequeNo: 'CHEQUE NO', partyType: 'PARTY TYPE',
  type: 'TYPE', issueDate: 'ISSUE DATE', dueDate: 'DUE DATE', amount: 'AMOUNT',
  status: 'STATUS', clearingDate: 'CLEARING DATE', category: 'CATEGORY',
  description: 'DESCRIPTION', paidTo: 'PAID TO', approvedBy: 'APPROVED BY',
  customerId: 'CUSTOMER ID', supplierId: 'SUPPLIER ID',
  action: 'ACTION', module: 'MODULE', referenceNo: 'REFERENCE', partyOrSubject: 'PARTY / SUBJECT',
  details: 'DETAILS', user: 'USER', timestamp: 'DATE & TIME', limit: 'BUDGET',
  actual: 'ACTUAL', remaining: 'REMAINING', percent: 'USED (%)', voucherCount: 'VOUCHERS',
  paymentMode: 'PAYMENT MODE', itemsDescription: 'ITEMS / DETAILS', quantity: 'QUANTITY',
  unitPrice: 'UNIT PRICE', subtotal: 'SUBTOTAL', taxPercent: 'TAX (%)', taxAmount: 'TAX AMOUNT',
  totalCashIn: 'TOTAL CASH IN', totalCashOut: 'TOTAL CASH OUT',
};

const formatLabel = (key: string) => LABELS[key] || key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim().toUpperCase();

const textValue = (value: unknown, currency: string, key: string): string => {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') {
    const money = /amount|balance|cash|bank|salary|paid|principal|emi|budget|actual|remaining|subtotal|tax|rate/i.test(key);
    return money ? formatCurrency(value, currency) : value.toLocaleString('en-US');
  }
  if (typeof value === 'object') return '';
  return String(value);
};

const SUM_KEYS = new Set([
  'cashIn','cashOut','bankIn','bankOut','totalAmount','amountPaid','balanceDue',
  'openingBalance','baseSalary','overtimeBonus','advanceDeductions','loanDeductions',
  'netPayable','loanAmount','totalRepaid','balanceRemaining','principalAmount',
  'monthlyEMI','totalPaid','remainingPrincipal','amount','limit','actual','remaining',
  'subtotal','taxAmount','totalCashIn','totalCashOut','amount','paid','balance'
]);

export const SheetPrintPreview: React.FC<SheetPrintPreviewProps> = ({
  activeTab, company, currency, data, onClose,
}) => {
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('landscape');
  const [showEmptyColumns, setShowEmptyColumns] = useState(false);
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);
  const [companyDetails, setCompanyDetails] = useState({
    logo: true, name: true, tagline: true, address: true, phone: true, email: true, taxId: true,
  });

  const rawRows = useMemo<Row[]>(() => {
    const rows = (items: Row[]) => items;
    switch (activeTab) {
      case 'daybook': {
        const ordered = [...data.dayBook].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
        let cash = Number(company.openingCash || 0);
        let bank = Number(company.openingBank || 0);
        return ordered.map((entry) => {
          cash += Number(entry.cashIn || 0) - Number(entry.cashOut || 0);
          bank += Number(entry.bankIn || 0) - Number(entry.bankOut || 0);
          return { ...entry, cashBalance: cash, bankBalance: bank };
        });
      }
      case 'sales': return rows(data.sales);
      case 'purchases': return rows(data.purchases);
      case 'customers': return rows(data.customers);
      case 'suppliers': return rows(data.suppliers);
      case 'staff': return rows(data.staff);
      case 'banks': return rows(data.banks);
      case 'salary': return rows(data.salary);
      case 'staff_loans': return rows(data.staffLoans);
      case 'loans': return rows(data.loans);
      case 'cheques': return rows(data.cheques);
      case 'expenses': return rows(data.expenses);
      case 'history': return rows(data.history);
      case 'budgeting':
        return Object.entries(data.expenseBudgets).map(([category, limit]) => ({ category, limit }));
      case 'directory':
        return [
          ...data.customers.map((r) => ({ profileType: 'Customer', profileId: r.customerId, name: r.name, mobileNumber: r.mobileNumber, address: r.address, email: r.email })),
          ...data.suppliers.map((r) => ({ profileType: 'Supplier', profileId: r.supplierId, name: r.name, mobileNumber: r.mobileNumber, address: r.address, email: r.email })),
          ...data.staff.map((r) => ({ profileType: 'Staff', profileId: r.employeeId, name: r.employeeName, mobileNumber: r.mobileNumber, designation: r.designation })),
        ];
      case 'dashboard':
        return [
          { metric: 'Opening Cash', value: company.openingCash },
          { metric: 'Opening Bank', value: company.openingBank },
          { metric: 'Sales Revenue', value: data.sales.reduce((n, r) => n + Number(r.totalAmount || 0), 0) },
          { metric: 'Sales Received', value: data.sales.reduce((n, r) => n + Number(r.amountPaid || 0), 0) },
          { metric: 'Sales Receivables', value: data.sales.reduce((n, r) => n + Number(r.balanceDue || 0), 0) },
          { metric: 'Purchases', value: data.purchases.reduce((n, r) => n + Number(r.totalAmount || 0), 0) },
          { metric: 'Salary Payable', value: data.salary.reduce((n, r) => n + Number(r.netPayable || 0), 0) },
          { metric: 'Daily Expenses', value: data.expenses.reduce((n, r) => n + Number(r.amount || 0), 0) },
          { metric: 'Active Loans', value: data.loans.filter((r) => r.status !== 'Closed').reduce((n, r) => n + Number(r.remainingPrincipal || 0), 0) },
        ];
      case 'reports':
        return [
          ...data.sales.map((r) => ({ module: 'Sales', date: r.date, referenceNo: r.invoiceNo, party: r.customerName, amount: r.totalAmount, paid: r.amountPaid, balance: r.balanceDue })),
          ...data.purchases.map((r) => ({ module: 'Purchases', date: r.date, referenceNo: r.billNo, party: r.supplierName, amount: r.totalAmount, paid: r.amountPaid, balance: r.balanceDue })),
          ...data.expenses.map((r) => ({ module: 'Expenses', date: r.date, referenceNo: r.voucherNo, party: r.paidTo, amount: r.amount })),
          ...data.salary.map((r) => ({ module: 'Salary', date: r.paymentDate, referenceNo: r.employeeId, party: r.employeeName, amount: r.netPayable, status: r.paymentStatus })),
        ];
      default: return [];
    }
  }, [activeTab, company.openingCash, company.openingBank, data]);

  const filteredRows = useMemo(() => {
    const query = data.globalSearch.trim().toLowerCase();
    if (!query) return rawRows;
    return rawRows.filter((row) => Object.values(row).some((value) =>
      value !== null && value !== undefined && String(value).toLowerCase().includes(query)
    ));
  }, [rawRows, data.globalSearch]);

  const allKeys = useMemo(() => {
    const keys: string[] = [];
    filteredRows.forEach((row) => Object.keys(row).forEach((key) => {
      if (!keys.includes(key) && key !== 'id' && key !== 'chequeDetails' && key !== 'profileImageUrl' && key !== 'logoUrl') keys.push(key);
    }));
    return keys;
  }, [filteredRows]);

  const visibleColumns = allKeys.filter((key) =>
    !hiddenColumns.includes(key) && (showEmptyColumns || filteredRows.some((row) => row[key] !== null && row[key] !== undefined && row[key] !== ''))
  );

  const totals = useMemo(() => {
    const result: Record<string, number> = {};
    visibleColumns.forEach((key) => {
      if (SUM_KEYS.has(key)) result[key] = filteredRows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0);
    });
    if (activeTab === 'daybook' && rawRows.length > 0) {
      const lastEntry = rawRows[rawRows.length - 1];
      if (visibleColumns.includes('cashBalance')) result.cashBalance = Number(lastEntry.cashBalance || 0);
      if (visibleColumns.includes('bankBalance')) result.bankBalance = Number(lastEntry.bankBalance || 0);
    }
    return result;
  }, [activeTab, visibleColumns, filteredRows, rawRows]);

  const companyOptions = [
    ['logo', 'Logo'], ['name', 'Company name'], ['tagline', 'Tagline'],
    ['address', 'Address'], ['phone', 'Phone'], ['email', 'Email'], ['taxId', 'Tax / Registration ID'],
  ] as const;

  const handlePrint = () => window.print();

  return (
    <div className="sheet-print-overlay fixed inset-0 z-[90] bg-slate-950/70 p-2 sm:p-5 overflow-y-auto">
      <style>{`
        @page { size: A4 ${orientation}; margin: 9mm; }
        @media print {
          body { visibility: hidden !important; background: #fff !important; }
          .sheet-print-overlay, .sheet-print-overlay * { visibility: visible !important; }
          .sheet-print-overlay { position: fixed !important; inset: 0 !important; padding: 0 !important; overflow: visible !important; background: #fff !important; }
          .sheet-print-controls { display: none !important; }
          .sheet-print-paper { width: 100% !important; max-width: none !important; min-height: 0 !important; border: 0 !important; box-shadow: none !important; padding: 0 !important; }
          .sheet-print-table-wrap { overflow: visible !important; }
          .sheet-print-table { min-width: 0 !important; width: 100% !important; table-layout: auto !important; }
          .sheet-print-table th, .sheet-print-table td { white-space: normal !important; overflow-wrap: anywhere !important; }
          .sheet-print-footer { position: fixed; bottom: 0; left: 0; right: 0; }
        }
      `}</style>
      <div className="sheet-print-paper max-w-[1400px] mx-auto bg-white text-slate-900 rounded-xl shadow-2xl p-4 sm:p-7 space-y-4">
        <div className="sheet-print-controls flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="font-bold text-base">Print Preview — {TITLES[activeTab] || activeTab}</h2>
            <p className="text-xs text-slate-500">A4 layout · {filteredRows.length} records · Empty columns hidden by default</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={orientation} onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')} className="border rounded-md px-2 py-1.5 text-xs bg-white">
              <option value="landscape">A4 Landscape</option><option value="portrait">A4 Portrait</option>
            </select>
            <button type="button" onClick={handlePrint} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-emerald-600 text-white text-xs font-bold"><Printer className="w-4 h-4" /> Print / Save PDF</button>
            <button type="button" onClick={onClose} className="p-2 rounded-md border text-slate-600" aria-label="Close print preview"><X className="w-4 h-4" /></button>
          </div>
        </div>

        <section className="sheet-print-controls border rounded-lg border-slate-200 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2"><h3 className="text-xs font-bold">PRINT COLUMNS</h3><div className="flex gap-3 text-[11px] font-semibold"><button type="button" onClick={() => setHiddenColumns([])}>SHOW ALL</button><button type="button" onClick={() => setHiddenColumns(allKeys)}>HIDE ALL</button></div></div>
          <label className="inline-flex items-center gap-2 text-xs"><input type="checkbox" checked={showEmptyColumns} onChange={(e) => setShowEmptyColumns(e.target.checked)} /> Show empty columns</label>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {allKeys.map((key) => <label key={key} className="inline-flex items-center gap-1.5 text-[11px]"><input type="checkbox" checked={!hiddenColumns.includes(key)} onChange={(e) => setHiddenColumns((current) => e.target.checked ? current.filter((v) => v !== key) : [...current, key])} />{formatLabel(key)}</label>)}
          </div>
        </section>

        <section className="sheet-print-controls border rounded-lg border-slate-200 p-3 space-y-2">
          <h3 className="text-xs font-bold">COMPANY DETAILS</h3>
          <p className="text-[11px] text-slate-500">These selections apply to this preview and its printed or saved PDF.</p>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {companyOptions.map(([key, label]) => <label key={key} className="inline-flex items-center gap-1.5 text-[11px]"><input type="checkbox" checked={companyDetails[key]} onChange={(e) => setCompanyDetails((current) => ({ ...current, [key]: e.target.checked }))} />{label}</label>)}
          </div>
        </section>

        <header className="text-center border-b-2 border-slate-800 pb-3 space-y-1">
          <div className="flex items-center justify-center gap-3">
            {companyDetails.logo && <RSSLogo size={42} customLogoUrl={company.logoDataUrl} />}
            {companyDetails.name && <h1 className="text-xl font-bold uppercase tracking-wide">{company.name}</h1>}
          </div>
          {companyDetails.tagline && company.tagline && <p className="text-xs text-slate-600">{company.tagline}</p>}
          {companyDetails.address && company.address && <p className="text-xs text-slate-600">{company.address}</p>}
          <p className="text-[11px] text-slate-600">
            {companyDetails.phone && company.phone ? `Phone: ${company.phone}` : ''}
            {companyDetails.phone && company.phone && companyDetails.email && company.email ? ' · ' : ''}
            {companyDetails.email && company.email ? `Email: ${company.email}` : ''}
            {companyDetails.taxId && company.taxId ? ` · Tax / Registration ID: ${company.taxId}` : ''}
          </p>
          <h2 className="font-bold text-sm pt-2">{TITLES[activeTab] || activeTab}</h2>
          <p className="text-[10px] text-slate-500">Generated: {new Date().toLocaleString()}</p>
        </header>

        <div className="sheet-print-table-wrap overflow-x-auto">
          <table className="sheet-print-table w-full border-collapse text-[10px]">
            <thead><tr>{visibleColumns.map((key) => <th key={key} className="border border-slate-300 bg-slate-100 px-2 py-2 text-left font-bold">{formatLabel(key)}</th>)}</tr></thead>
            <tbody>
              {filteredRows.map((row, index) => <tr key={String(row.id || row.referenceNo || row.voucherNo || index)}>{visibleColumns.map((key) => <td key={key} className="border border-slate-300 px-2 py-1.5 align-top">{textValue(row[key], currency, key) || '—'}</td>)}</tr>)}
              {filteredRows.length === 0 && <tr><td colSpan={Math.max(visibleColumns.length, 1)} className="border border-slate-300 p-5 text-center text-slate-500">No records available for this sheet.</td></tr>}
            </tbody>
            {Object.keys(totals).length > 0 && <tfoot><tr>{visibleColumns.map((key, index) => <td key={key} className="border border-slate-300 bg-slate-100 px-2 py-2 font-bold">{index === 0 ? (activeTab === 'daybook' ? 'TOTAL / CLOSING' : 'TOTAL') : totals[key] !== undefined ? formatCurrency(totals[key], currency) : ''}</td>)}</tr></tfoot>}
          </table>
        </div>

        <footer className="sheet-print-footer border-t border-slate-300 pt-2 flex items-center justify-between gap-3 text-[10px] text-slate-600">
          <div className="flex items-center gap-2"><img src={`${import.meta.env.BASE_URL}assets/razeen_smart_solution_logo.png`} alt="Razeen Smart Solution" className="h-7 w-auto max-w-[90px] object-contain" /><strong>Razeen Smart Solution</strong></div>
          <span>www.rssledger.shop | www.rssapps.net</span>
        </footer>
      </div>
    </div>
  );
};
