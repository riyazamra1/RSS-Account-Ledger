import React, { useState, useMemo, useEffect } from 'react';
import {
  CompanyProfile,
  DayBookEntry,
  StaffMember,
  CustomerMaster,
  SupplierMaster,
  BankMaster,
  SRI_LANKA_BANKS,
  PaymentMode,
} from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';
import { matchesDayBook } from '../utils/searchUtils';
import {
  Plus,
  Search,
  Filter,
  Printer,
  Trash2,
  Edit2,
  Calendar,
  CheckCircle,
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
} from 'lucide-react';

import { DayBookReportPdfPayload } from '../utils/pdfExporter';
import { EntityType } from '../utils/entityLinkUtils';
import { RSSLogo } from './RSSLogo';
import {
  GlobalDateRange,
  isDateRangeActive,
  matchesDayBookDate,
  formatDateRangeLabel,
} from '../utils/dateRangeUtils';

interface DayBookViewProps {
  company: CompanyProfile;
  dayBook: DayBookEntry[];
  staffList?: StaffMember[];
  customers?: CustomerMaster[];
  suppliers?: SupplierMaster[];
  banks?: BankMaster[];
  onAddEntry: () => void;
  onQuickAddEntry: (entry: DayBookEntry) => void;
  onEditEntry?: (entry: DayBookEntry) => void;
  onDeleteEntry: (id: string) => void;
  onPrintVoucher: (entry: DayBookEntry) => void;
  onPrintReport?: (report: DayBookReportPdfPayload) => void;
  currency: string;
  globalSearch?: string;
  globalDateRange?: GlobalDateRange;
  onSelectEntity?: (nameOrId: string, type?: EntityType) => void;
}

export const DayBookView: React.FC<DayBookViewProps> = ({
  company,
  dayBook,
  staffList = [],
  customers = [],
  suppliers = [],
  banks = [],
  onAddEntry,
  onQuickAddEntry,
  onEditEntry,
  onDeleteEntry,
  onPrintVoucher,
  onPrintReport,
  currency,
  globalSearch = '',
  globalDateRange,
  onSelectEntity,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [accountTypeFilter, setAccountTypeFilter] = useState<string>('all');
  const [transactionDetailsFilter, setTransactionDetailsFilter] = useState<string>('all');
  const [isPrintPreview, setIsPrintPreview] = useState(false);
  const [printOrientation, setPrintOrientation] = useState<'portrait' | 'landscape'>('landscape');
  const [hiddenPrintColumns, setHiddenPrintColumns] = useState<string[]>([]);
  const [companyDetailsToShow, setCompanyDetailsToShow] = useState({ logo: true, name: true, tagline: true, address: true, phone: true, email: true, taxId: true });
  const companyDetailOptions = [
    { key: 'logo', label: 'Logo' }, { key: 'name', label: 'Company name' },
    { key: 'tagline', label: 'Tagline' }, { key: 'address', label: 'Address' },
    { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' },
    { key: 'taxId', label: 'Tax / Registration ID' },
  ] as const;
  const printColumns = [
    { id: 'date', label: 'DATE' }, { id: 'voucher', label: 'VOUCHER' },
    { id: 'particulars', label: 'PARTICULARS' }, { id: 'party', label: 'PARTY NAME' },
    { id: 'details', label: 'TRANSACTION DETAILS' }, { id: 'cash-in', label: 'CASH IN' },
    { id: 'cash-out', label: 'CASH OUT' }, { id: 'cash-balance', label: 'CASH BAL' },
    { id: 'bank-in', label: 'BANK IN' }, { id: 'bank-out', label: 'BANK OUT' },
    { id: 'bank-balance', label: 'BANK BAL' }, { id: 'remarks', label: 'REMARKS' },
  ];
  const visiblePrintColumns = printColumns.filter((column) => !hiddenPrintColumns.includes(column.id));
  const printHiddenClass = hiddenPrintColumns.map((id) => 'print-hide-' + id).join(' ');

  // Inline Quick Daily Entry State (defaults to today + Cash mode)
  const todayIso = new Date().toISOString().slice(0, 10);
  const [qDate, setQDate] = useState(todayIso);
  const [qVoucher, setQVoucher] = useState(`VR-${2610 + dayBook.length}`);
  const [qParticulars, setQParticulars] = useState('');
  const [qTransactionDetails, setQTransactionDetails] = useState('');
  const [qParty, setQParty] = useState('');
  const [qType, setQType] = useState<DayBookEntry['accountType']>('Sales');
  const [qPaymentMode, setQPaymentMode] = useState<PaymentMode>('Cash');
  const [qDirection, setQDirection] = useState<'In' | 'Out'>('In');
  const [qAmount, setQAmount] = useState('');
  const [qBankAccountId, setQBankAccountId] = useState(banks[0]?.id || '');
  const [qChequeNo, setQChequeNo] = useState('');
  const [qChequeBank, setQChequeBank] = useState<string>(SRI_LANKA_BANKS[0]);
  const [qChequeBranch, setQChequeBranch] = useState('');
  const [qChequeDate, setQChequeDate] = useState(todayIso);
  const [qChequeParty, setQChequeParty] = useState('');
  const [qRemarks, setQRemarks] = useState('');

  // Keep the quick-entry bank selector in sync when bank accounts load or change.
  useEffect(() => {
    if (banks.length === 0) {
      setQBankAccountId('');
      return;
    }
    if (!banks.some((bank) => bank.id === qBankAccountId)) {
      setQBankAccountId(banks[0].id);
    }
  }, [banks, qBankAccountId]);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(qAmount) || 0;
    if (amount <= 0) { window.alert('Enter an amount greater than zero.'); return; }
    if (!qParticulars.trim()) { window.alert('Enter particulars / description.'); return; }
    const selectedQuickBank = banks.find((bank) => bank.id === qBankAccountId);
    const isBank = qPaymentMode === 'Bank Transfer' || qPaymentMode === 'UPI / Online';
    if ((isBank || qPaymentMode === 'Cheque') && !selectedQuickBank) { window.alert('Add and select a company bank account before recording this payment.'); return; }
    if (qPaymentMode === 'Cheque' && (!qChequeNo.trim() || !qChequeBranch.trim() || !(qChequeParty.trim() || qParty.trim()))) { window.alert('Enter cheque number, bank branch, and party / own account.'); return; }
    const incoming = qDirection === 'In';
    const chequeDetails = qPaymentMode === 'Cheque' ? {
      chequeNo: qChequeNo.trim(), bankName: qChequeBank, branch: qChequeBranch.trim(),
      chequeDate: qChequeDate || qDate || todayIso, partyName: qChequeParty.trim() || qParty.trim(),
      amount, ...(selectedQuickBank ? { bankAccountId: selectedQuickBank.id } : {}),
    } : undefined;
    onQuickAddEntry({
      id: `db-${Date.now()}`, date: qDate || todayIso,
      voucherNo: qVoucher.trim() || `VR-${2610 + dayBook.length + 1}`,
      particulars: qParticulars.trim(),
      transactionDetails: qTransactionDetails.trim() || ({ Salary: 'Staff Salary', Expense: 'Expenses', 'Customer Receipt': 'Customer Payment', 'Vendor Payment': 'Supplier Payment', Sales: 'Sales Entry', Purchase: 'Purchase Entry', Loan: 'Loan / EMI', 'Contra (Cash/Bank)': 'Cash / Bank Transfer', 'Capital/Misc': 'Capital / Miscellaneous' } as Record<DayBookEntry['accountType'], string>)[qType],
      partyName: qParty.trim() || qChequeParty.trim() || 'Cash Party', accountType: qType,
      cashIn: qPaymentMode === 'Cash' && incoming ? amount : 0,
      cashOut: qPaymentMode === 'Cash' && !incoming ? amount : 0,
      bankIn: isBank && incoming ? amount : 0, bankOut: isBank && !incoming ? amount : 0,
      ...(selectedQuickBank && (isBank || qPaymentMode === 'Cheque') ? { bankAccountId: selectedQuickBank.id, bankAccountName: `${selectedQuickBank.bankName} - ${selectedQuickBank.accountName}` } : {}),
      paymentMode: qPaymentMode, paymentDirection: incoming ? 'In' : 'Out', ...(chequeDetails ? { chequeDetails } : {}),
      remarks: qRemarks.trim() || 'Daily Day Book entry',
    });
    const matchNum = qVoucher.match(/^(.*?)(\d+)$/);
    setQVoucher(matchNum ? `${matchNum[1]}${Number(matchNum[2]) + 1}` : `VR-${2610 + dayBook.length + 2}`);
    setQParticulars(''); setQTransactionDetails(''); setQParty(''); setQAmount('');
    setQBankAccountId(banks[0]?.id || ''); setQChequeNo(''); setQChequeBranch(''); setQChequeParty(''); setQRemarks('');
  };

  // Use the registered bank accounts' opening balances when accounts exist.
  const openingBankBalance = banks.length > 0
    ? banks.reduce((total, bank) => total + (Number(bank.openingBalance) || 0), 0)
    : Number(company.openingBank) || 0;

  // Compute running balances chronologically
  const enrichedEntries = useMemo(() => {
    let runningCash = company.openingCash;
    let runningBank = openingBankBalance;

    return dayBook.map((entry, index) => {
      runningCash = runningCash + entry.cashIn - entry.cashOut;
      runningBank = runningBank + entry.bankIn - entry.bankOut;

      return {
        ...entry,
        rowNumber: index + 3, // row 1 title, row 2 headers, row 3 opening
        calculatedCashBal: runningCash,
        calculatedBankBal: runningBank,
      };
    });
  }, [dayBook, company.openingCash, openingBankBalance]);

  // Filtered view (global date range + local date pill + search + account type)
  const filteredEntries = useMemo(() => {
    return enrichedEntries.filter((item) => {
      const matchesGlobal = matchesDayBook(item, globalSearch);
      const matchesGlobalDate = matchesDayBookDate(item, globalDateRange);
      const matchesSearch = matchesDayBook(item, searchTerm);
      const matchesType = accountTypeFilter === 'all' || item.accountType === accountTypeFilter;
      const defaultDetails = ({ Salary: 'Staff Salary', Expense: 'Expenses', 'Customer Receipt': 'Customer Payment', 'Vendor Payment': 'Supplier Payment', Sales: 'Sales Entry', Purchase: 'Purchase Entry', Loan: 'Loan / EMI', 'Contra (Cash/Bank)': 'Cash / Bank Transfer', 'Capital/Misc': 'Capital / Miscellaneous' } as Record<DayBookEntry['accountType'], string>)[item.accountType];
      const detailsText = (item.transactionDetails || defaultDetails).toLowerCase();
      const matchesDetails = transactionDetailsFilter === 'all' || detailsText.includes(transactionDetailsFilter.toLowerCase());

      let matchesDate = true;
      const todayStr = new Date().toISOString().slice(0, 10);
      if (customStartDate || customEndDate) {
        const rangeStart = customStartDate && customEndDate
          ? (customStartDate <= customEndDate ? customStartDate : customEndDate)
          : customStartDate;
        const rangeEnd = customStartDate && customEndDate
          ? (customStartDate <= customEndDate ? customEndDate : customStartDate)
          : customEndDate;
        matchesDate = (!rangeStart || item.date >= rangeStart) && (!rangeEnd || item.date <= rangeEnd);
      } else if (dateFilter === 'today') {
        matchesDate = item.date === todayStr;
      } else if (dateFilter === 'week') {
        const itemDate = new Date(item.date).getTime();
        const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        matchesDate = itemDate >= oneWeekAgo;
      } else if (dateFilter === 'month') {
        matchesDate = item.date.startsWith(todayStr.slice(0, 7));
      }

      return matchesGlobal && matchesGlobalDate && matchesSearch && matchesType && matchesDetails && matchesDate;
    });
  }, [enrichedEntries, globalSearch, globalDateRange, searchTerm, accountTypeFilter, transactionDetailsFilter, dateFilter, customStartDate, customEndDate]);

  // Aggregate totals
  const totalCashIn = filteredEntries.reduce((acc, e) => acc + e.cashIn, 0);
  const totalCashOut = filteredEntries.reduce((acc, e) => acc + e.cashOut, 0);
  const totalBankIn = filteredEntries.reduce((acc, e) => acc + e.bankIn, 0);
  const totalBankOut = filteredEntries.reduce((acc, e) => acc + e.bankOut, 0);

  const hasGlobalDate = isDateRangeActive(globalDateRange);
  const finalCashBalance =
    hasGlobalDate
      ? filteredEntries.length > 0
        ? filteredEntries[filteredEntries.length - 1].calculatedCashBal
        : company.openingCash
      : enrichedEntries.length > 0
      ? enrichedEntries[enrichedEntries.length - 1].calculatedCashBal
      : company.openingCash;
  const finalBankBalance =
    hasGlobalDate
      ? filteredEntries.length > 0
        ? filteredEntries[filteredEntries.length - 1].calculatedBankBal
        : openingBankBalance
      : enrichedEntries.length > 0
      ? enrichedEntries[enrichedEntries.length - 1].calculatedBankBal
      : openingBankBalance;

  if (isPrintPreview) {
    return (
      <div className={`daybook-print-root daybook-print-${printOrientation} ${printHiddenClass} bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-4 sm:p-8 space-y-6 shadow-2xl`}>
        <style>{`
          /* Screen preview mirrors the selected physical A4 sheet dimensions. */
          .daybook-print-root { width: min(100%, ${printOrientation === 'landscape' ? '297mm' : '210mm'}); min-height: ${printOrientation === 'landscape' ? '210mm' : '297mm'}; max-width: none; box-sizing: border-box; margin-left: auto; margin-right: auto; }
          .daybook-print-root .daybook-print-table-wrap { width: 100%; }
          @page { size: A4 ${printOrientation}; margin: ${printOrientation === 'landscape' ? '6mm' : '8mm'}; }
          @media print {
            html, body { width: 100% !important; height: auto !important; margin: 0 !important; padding: 0 !important; background: #fff !important; }
            body * { visibility: hidden !important; }
            .daybook-print-root, .daybook-print-root * { visibility: visible !important; }
            .daybook-print-root { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; min-height: 0 !important; max-width: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; background: #fff !important; color: #111 !important; }
            .daybook-print-root .no-print { display: none !important; }
            .daybook-print-table-wrap { overflow: visible !important; border: 0 !important; }
            .daybook-print-table { width: 100% !important; min-width: 0 !important; table-layout: fixed !important; border-collapse: collapse !important; font-size: ${printOrientation === 'landscape' ? '7pt' : '5.5pt'} !important; }
            .daybook-print-table th, .daybook-print-table td { padding: 2.2pt 2pt !important; white-space: normal !important; overflow-wrap: anywhere !important; }
            .daybook-print-root h1 { font-size: 14pt !important; }
            .daybook-print-root, .daybook-print-root * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          }
          ${printColumns.map((column, index) => hiddenPrintColumns.includes(column.id)
            ? '.daybook-print-root.print-hide-' + column.id + ' .daybook-print-table tr > *:nth-child(' + (index + 1) + ') { display: none !important; }'
            : '').join('\n')}
        `}</style>
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 no-print">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Day Book — Dedicated A4 Print Preview Mode
            </h2>
            <p className="text-xs text-slate-500">
              Clean A4 printer-friendly grid representation of filtered records (sidebars and headers hidden).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">A4</label>
            <select aria-label="Print page orientation" value={printOrientation}
              onChange={(event) => setPrintOrientation(event.target.value as 'portrait' | 'landscape')}
              className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100">
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs"
            >
              <Printer className="w-4 h-4" />
              <span>Print A4 / Save PDF</span>
            </button>
            <button
              onClick={() => setIsPrintPreview(false)}
              className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg"
            >
              Exit Preview
            </button>
          </div>
        </div>

        <div className="no-print rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">PRINT COLUMNS</h3>
              <p className="text-[11px] text-slate-500">Uncheck columns to hide them from the preview and printed PDF.</p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setHiddenPrintColumns([])} className="text-[11px] font-semibold text-emerald-700 hover:underline">SHOW ALL</button>
              <button type="button" onClick={() => setHiddenPrintColumns(printColumns.map((column) => column.id))} className="text-[11px] font-semibold text-slate-600 hover:underline">HIDE ALL</button>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {printColumns.map((column) => (
              <label key={column.id} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                <input type="checkbox" checked={!hiddenPrintColumns.includes(column.id)}
                  onChange={(event) => setHiddenPrintColumns((current) => event.target.checked
                    ? current.filter((id) => id !== column.id)
                    : [...current, column.id])}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" />
                {column.label}
              </label>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">Showing {visiblePrintColumns.length} of {printColumns.length} columns.</p>
        </div>

        <div className="no-print rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2">
          <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">COMPANY DETAILS</h3>
          <p className="text-[11px] text-slate-500">Choose which company details appear in this preview and its printed PDF.</p>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {companyDetailOptions.map((option) => (
              <label key={option.key} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                <input type="checkbox" checked={companyDetailsToShow[option.key]}
                  onChange={(event) => setCompanyDetailsToShow((current) => ({ ...current, [option.key]: event.target.checked }))}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" />
                {option.label}
              </label>
            ))}
          </div>
        </div>

        {/* Printable Sheet Header */}
        <div className="text-center space-y-1 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-center gap-3">
            {companyDetailsToShow.logo && <RSSLogo size={36} customLogoUrl={company.logoDataUrl} />}
            {companyDetailsToShow.name && <h1 className="text-xl font-bold uppercase text-slate-900 dark:text-slate-100 tracking-wider">{company.name}</h1>}
          </div>
          {companyDetailsToShow.tagline && <p className="text-xs text-slate-500">{company.tagline || 'Day Book & Running Cash/Bank Ledger'}</p>}
          {companyDetailsToShow.address && company.address && <p className="text-xs text-slate-500">{company.address}</p>}
          <div className="text-[11px] text-slate-500">
            {companyDetailsToShow.phone && company.phone ? `Phone: ${company.phone}` : ''}
            {companyDetailsToShow.phone && company.phone && companyDetailsToShow.email && company.email ? ' · ' : ''}
            {companyDetailsToShow.email && company.email ? `Email: ${company.email}` : ''}
            {companyDetailsToShow.taxId && company.taxId ? ` · Tax / Registration ID: ${company.taxId}` : ''}
          </div>
          <div className="text-[11px] text-slate-500 font-mono mt-1">
            Generated: {new Date().toLocaleString()} · Filter: {accountTypeFilter} · Records: {filteredEntries.length}
          </div>
        </div>

        {/* Printable Grid Table */}
        <div className="daybook-print-table-wrap overflow-x-auto border border-slate-300 dark:border-slate-700 rounded-lg">
          <table className="daybook-print-table uppercase w-full table-fixed text-left border-collapse text-[10px]">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-b border-slate-400 dark:border-slate-600 font-bold uppercase tracking-wide">
                <th className="border border-slate-300 dark:border-slate-600 px-1.5 py-2 align-middle py-2.5 px-3">DATE</th>
                <th className="border border-slate-300 dark:border-slate-600 px-1.5 py-2 align-middle py-2.5 px-3">VOUCHER</th>
                <th className="border border-slate-300 dark:border-slate-600 px-1.5 py-2 align-middle py-2.5 px-3">PARTICULARS</th>
                <th className="border border-slate-300 dark:border-slate-600 px-1.5 py-2 align-middle py-2.5 px-3">PARTY NAME</th>
                <th className="border border-slate-300 dark:border-slate-600 px-1.5 py-2 align-middle py-2.5 px-3">TRANSACTION DETAILS</th>
                <th className="border border-slate-300 dark:border-slate-600 px-1.5 py-2 align-middle py-2.5 px-3 text-right">CASH IN</th>
                <th className="border border-slate-300 dark:border-slate-600 px-1.5 py-2 align-middle py-2.5 px-3 text-right">CASH OUT</th>
                <th className="border border-slate-300 dark:border-slate-600 px-1.5 py-2 align-middle py-2.5 px-3 text-right font-bold bg-slate-200/50">CASH BAL</th>
                <th className="border border-slate-300 dark:border-slate-600 px-1.5 py-2 align-middle py-2.5 px-3 text-right">BANK IN</th>
                <th className="border border-slate-300 dark:border-slate-600 px-1.5 py-2 align-middle py-2.5 px-3 text-right">BANK OUT</th>
                <th className="border border-slate-300 dark:border-slate-600 px-1.5 py-2 align-middle py-2.5 px-3 text-right font-bold bg-slate-200/50">BANK BAL</th>
                <th className="border border-slate-300 dark:border-slate-600 px-1.5 py-2 align-middle py-2.5 px-3">REMARKS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono text-[9px]">
              <tr className="bg-slate-50/60 dark:bg-slate-800/40 font-semibold">
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3">-</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3">OPENING</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3">Opening Reserves</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3">-</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3">-</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3">-</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-right">-</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-right">-</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-right font-bold">{formatCurrency(company.openingCash, currency)}</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-right">-</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-right">-</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-right font-bold">{formatCurrency(openingBankBalance, currency)}</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-slate-400">System Opening</td>
              </tr>
              {filteredEntries.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3">{formatDate(row.date)}</td>
                  <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 font-semibold">{row.voucherNo}</td>
                  <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 font-sans">{row.particulars}</td>
                  <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 font-sans">{row.partyName}</td>
                  <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 font-sans">{row.transactionDetails || ({ Salary: 'Staff Salary', Expense: 'Expenses', 'Customer Receipt': 'Customer Payment', 'Vendor Payment': 'Supplier Payment', Sales: 'Sales Entry', Purchase: 'Purchase Entry', Loan: 'Loan / EMI', 'Contra (Cash/Bank)': 'Cash / Bank Transfer', 'Capital/Misc': 'Capital / Miscellaneous' } as Record<DayBookEntry['accountType'], string>)[row.accountType]}</td>
                  <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-right text-emerald-600">{row.cashIn > 0 ? formatCurrency(row.cashIn, currency) : '-'}</td>
                  <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-right text-rose-600">{row.cashOut > 0 ? formatCurrency(row.cashOut, currency) : '-'}</td>
                  <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-right font-bold bg-slate-50">{formatCurrency(row.calculatedCashBal, currency)}</td>
                  <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-right text-emerald-600">{row.bankIn > 0 ? formatCurrency(row.bankIn, currency) : '-'}</td>
                  <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-right text-rose-600">{row.bankOut > 0 ? formatCurrency(row.bankOut, currency) : '-'}</td>
                  <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-right font-bold bg-slate-50">{formatCurrency(row.calculatedBankBal, currency)}</td>
                  <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2 px-3 text-slate-500 font-sans">{row.remarks || '-'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 dark:bg-slate-800 font-bold border-t-2 border-slate-300">
                <td className="py-2.5 px-3">TOTAL / CLOSING BALANCES</td>
                <td className="py-2.5 px-3"></td>
                <td className="py-2.5 px-3"></td>
                <td className="py-2.5 px-3"></td>
                <td className="py-2.5 px-3"></td>
                <td className="py-2.5 px-3"></td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2.5 px-3 text-right text-emerald-600">{formatCurrency(totalCashIn, currency)}</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2.5 px-3 text-right text-rose-600">{formatCurrency(totalCashOut, currency)}</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2.5 px-3 text-right font-bold bg-slate-200">{formatCurrency(finalCashBalance, currency)}</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2.5 px-3 text-right text-emerald-600">{formatCurrency(totalBankIn, currency)}</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2.5 px-3 text-right text-rose-600">{formatCurrency(totalBankOut, currency)}</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2.5 px-3 text-right font-bold bg-slate-200">{formatCurrency(finalBankBalance, currency)}</td>
                <td className="border border-slate-300 dark:border-slate-600 align-middle break-words py-2.5 px-3"></td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="text-center text-[10px] text-slate-500 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="font-semibold">Razeen Smart Solution</div>
          <div>www.rssledger.shop | www.rssapps.net</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Controls Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          {/* Search */}
          <div className="relative min-w-[220px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search voucher, party, remarks..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-900 dark:text-slate-100 placeholder-slate-400"
            />
          </div>

          {/* Date Filter Segmented Buttons */}
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md text-xs">
            {(['all', 'today', 'week', 'month'] as const).map((period) => (
              <button
                key={period}
                onClick={() => setDateFilter(period)}
                className={`px-2.5 py-1 rounded capitalize font-medium transition-colors ${
                  dateFilter === period
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {period === 'all' ? 'All Dates' : period === 'week' ? 'Past 7 Days' : period === 'month' ? 'This Month' : 'Today'}
              </button>
            ))}
          </div>

          {/* Custom Date Range */}
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1.5 bg-slate-50 dark:bg-slate-800">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <label className="flex items-center gap-1 text-[11px] text-slate-500">
              From
              <input
                type="date"
                aria-label="Filter from date"
                value={customStartDate}
                onChange={(e) => {
                  setCustomStartDate(e.target.value);
                  setDateFilter('all');
                }}
                className="min-w-0 w-[128px] bg-transparent text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-1 text-[11px] text-slate-500">
              To
              <input
                type="date"
                aria-label="Filter to date"
                value={customEndDate}
                onChange={(e) => {
                  setCustomEndDate(e.target.value);
                  setDateFilter('all');
                }}
                className="min-w-0 w-[128px] bg-transparent text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
              />
            </label>
            {(customStartDate || customEndDate) && (
              <button
                type="button"
                onClick={() => {
                  setCustomStartDate('');
                  setCustomEndDate('');
                }}
                className="text-[11px] font-medium text-rose-600 hover:text-rose-700"
                title="Clear custom date filter"
              >
                Clear
              </button>
            )}
          </div>

          {/* Account Type Filter */}
          <select
            value={accountTypeFilter}
            onChange={(e) => setAccountTypeFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="all">All Account Types</option>
            <option value="Sales">Sales</option>
            <option value="Purchase">Purchase</option>
            <option value="Customer Receipt">Customer Receipt</option>
            <option value="Vendor Payment">Vendor Payment</option>
            <option value="Expense">Daily Expense</option>
            <option value="Salary">Staff Salary</option>
            <option value="Loan">Loan EMI</option>
            <option value="Contra (Cash/Bank)">Contra (Cash / Bank)</option>
          </select>
          <select
            value={transactionDetailsFilter}
            onChange={(e) => setTransactionDetailsFilter(e.target.value)}
            aria-label="Filter transaction details"
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="all">All Transaction Details</option>
            <option value="Staff Salary">Staff Salary</option>
            <option value="Expenses">Expenses</option>
            <option value="Customer Payment">Customer Payments</option>
            <option value="Supplier Payment">Supplier Payments</option>
            <option value="Sales Entry">Sales Entries</option>
            <option value="Purchase Entry">Purchase Entries</option>
            <option value="Loan">Loans / EMI</option>
            <option value="Cheque">Cheque Transactions</option>
            <option value="Cash / Bank Transfer">Cash / Bank Transfers</option>
            <option value="Capital / Miscellaneous">Capital / Miscellaneous</option>
          </select>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          {onPrintReport && (
            <button
              type="button"
              onClick={() => {
                const dateLabel =
                  dateFilter === 'all'
                    ? 'All Dates'
                    : dateFilter === 'today'
                    ? 'Today'
                    : dateFilter === 'week'
                    ? 'Past 7 Days'
                    : 'This Month';
                const typeLabel =
                  accountTypeFilter === 'all' ? 'All Types' : accountTypeFilter;
                const rangePrefix = hasGlobalDate
                  ? `${formatDateRangeLabel(globalDateRange)} · `
                  : '';
                onPrintReport({
                  filterSummary: `${rangePrefix}${dateLabel} · ${typeLabel}`,
                  openingCash: company.openingCash,
                  openingBank: openingBankBalance,
                  closingCash: finalCashBalance,
                  closingBank: finalBankBalance,
                  totalCashIn,
                  totalCashOut,
                  totalBankIn,
                  totalBankOut,
                  rows: filteredEntries,
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
              title="Preview, Print, or Save Day Book Statement as PDF"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Print / PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsPrintPreview(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap shadow-xs"
            title="Open dedicated print preview mode"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Preview</span>
          </button>
          <button
            onClick={onAddEntry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors shadow-2xs whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Day Book Entry</span>
          </button>
        </div>
      </div>

      {/* Opening & Closing Balance Quick Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-xs">
        <div>
          <span className="text-slate-400 block text-[11px]">Opening Cash in Hand</span>
          <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
            {formatCurrency(company.openingCash, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Opening Bank Balance</span>
          <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
            {formatCurrency(openingBankBalance, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Current Closing Cash</span>
          <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
            {formatCurrency(finalCashBalance, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Current Closing Bank</span>
          <span className="font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400">
            {formatCurrency(finalBankBalance, currency)}
          </span>
        </div>
      </div>

      {/* Inline Quick Daily Day Book Entry Form */}
      <form
        onSubmit={handleQuickSubmit}
        className="no-print bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 rounded-lg p-3.5 space-y-2.5"
      >
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-900 dark:text-slate-100">
              Quick Daily Day Book Entry
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-500 dark:text-slate-400">
              Type your daily Cash/Bank entry and press Enter to add directly to the ledger
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-10 gap-2 text-xs">
          <input
            type="date"
            value={qDate}
            onChange={(e) => setQDate(e.target.value)}
            aria-label="Entry Date"
            className="px-2 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
            required
          />
          <input
            type="text"
            value={qVoucher}
            onChange={(e) => setQVoucher(e.target.value)}
            placeholder="Voucher #"
            aria-label="Voucher Number"
            className="px-2 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={qParticulars}
            onChange={(e) => setQParticulars(e.target.value)}
            placeholder="Particulars / Description *"
            aria-label="Particulars"
            className="sm:col-span-2 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder-slate-400"
            required
          />
          <input type="text" value={qTransactionDetails} onChange={(e) => setQTransactionDetails(e.target.value)} placeholder="Transaction details (e.g. Staff Salary)" aria-label="Transaction details" className="sm:col-span-2 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder-slate-400" />
          <select
            value={qType}
            onChange={(e) => {
              const nextType = e.target.value as DayBookEntry['accountType'];
              setQType(nextType);
              setQDirection(['Sales', 'Customer Receipt', 'Capital/Misc'].includes(nextType) ? 'In' : 'Out');
              setQParty('');
            }}
            aria-label="Account Type"
            className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 font-medium"
          >
            <option value="Sales">Sales</option>
            <option value="Customer Receipt">Customer Receipt</option>
            <option value="Purchase">Purchase</option>
            <option value="Vendor Payment">Vendor Payment</option>
            <option value="Expense">Expense</option>
            <option value="Salary">Salary</option>
            <option value="Loan">Loan</option>
            <option value="Contra (Cash/Bank)">Contra</option>
            <option value="Capital/Misc">Capital/Misc</option>
          </select>
          {qType === 'Salary' && staffList.length > 0 ? (
            <select
              value={qParty}
              onChange={(e) => {
                const val = e.target.value;
                setQParty(val);
                if (val && !qParticulars) {
                  setQParticulars(`Salary payment - ${val}`);
                }
              }}
              aria-label="Select Staff Member"
              className="px-2 py-1.5 bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 rounded-md text-slate-900 dark:text-slate-100 font-medium"
            >
              <option value="">-- Select Staff ({staffList.length}) --</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.employeeName}>
                  {s.employeeName} ({s.employeeId})
                </option>
              ))}
            </select>
          ) : (qType === 'Sales' || qType === 'Customer Receipt') && customers.length > 0 ? (
            <select
              value={qParty}
              onChange={(e) => {
                const val = e.target.value;
                setQParty(val);
                if (val && !qParticulars) {
                  setQParticulars(`${qType} - ${val}`);
                }
              }}
              aria-label="Select Customer"
              className="px-2 py-1.5 bg-blue-50/50 dark:bg-blue-950/30 border border-blue-300 dark:border-blue-800 rounded-md text-slate-900 dark:text-slate-100 font-medium"
            >
              <option value="">-- Select Customer ({customers.length}) --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name} {c.customerId ? `(${c.customerId})` : ''}
                </option>
              ))}
            </select>
          ) : (qType === 'Purchase' || qType === 'Vendor Payment') && suppliers.length > 0 ? (
            <select
              value={qParty}
              onChange={(e) => {
                const val = e.target.value;
                setQParty(val);
                if (val && !qParticulars) {
                  setQParticulars(`${qType} - ${val}`);
                }
              }}
              aria-label="Select Supplier"
              className="px-2 py-1.5 bg-amber-50/50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-md text-slate-900 dark:text-slate-100 font-medium"
            >
              <option value="">-- Select Supplier ({suppliers.length}) --</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name} {s.supplierId ? `(${s.supplierId})` : ''}
                </option>
              ))}
            </select>
          ) : qType === 'Loan' || qType === 'Contra (Cash/Bank)' ? (
            <select
              value={qParty}
              onChange={(e) => {
                const val = e.target.value;
                setQParty(val);
                if (val && !qParticulars) {
                  setQParticulars(`${qType} - ${val}`);
                }
              }}
              aria-label="Select Bank"
              className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 font-medium"
            >
              <option value="">-- Select Bank --</option>
              {banks.map((b) => (
                <option key={b.id} value={`${b.bankName} (${b.accountName})`}>
                  {b.bankName} ({b.accountName})
                </option>
              ))}
              {SRI_LANKA_BANKS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={qParty}
              onChange={(e) => setQParty(e.target.value)}
              placeholder={
                qType === 'Salary'
                  ? 'Staff Name'
                  : qType === 'Sales' || qType === 'Customer Receipt'
                  ? 'Customer Name'
                  : qType === 'Purchase' || qType === 'Vendor Payment'
                  ? 'Supplier Name'
                  : 'Party / Payee'
              }
              aria-label="Party Name"
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder-slate-400"
            />
          )}
          <select value={qDirection} onChange={(e) => setQDirection(e.target.value as 'In' | 'Out')} aria-label="Payment direction" className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"><option value="In">Money In / Received</option><option value="Out">Money Out / Paid</option></select>
          <select value={qPaymentMode} onChange={(e) => setQPaymentMode(e.target.value as PaymentMode)} aria-label="Payment mode" className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"><option value="Cash">Cash</option><option value="Bank Transfer">Bank Transfer</option><option value="UPI / Online">UPI / Online</option><option value="Cheque">Cheque</option></select>
          <input type="number" min="0.01" step="any" required value={qAmount} onChange={(e) => setQAmount(e.target.value)} placeholder={`Amount (${currency})`} aria-label="Payment amount" className="px-2 py-1.5 font-mono tabular-nums text-right bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100" />
          {(qPaymentMode === 'Bank Transfer' || qPaymentMode === 'UPI / Online' || qPaymentMode === 'Cheque') && <select required value={qBankAccountId} onChange={(e) => setQBankAccountId(e.target.value)} aria-label="Company bank account" className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"><option value="">-- Select Company Bank Account --</option>{banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.bankName} — {bank.accountName} ({bank.accountNumber})</option>)}</select>}
          {qPaymentMode === 'Cheque' && <><input required value={qChequeNo} onChange={(e) => setQChequeNo(e.target.value)} placeholder="Cheque Number" aria-label="Cheque number" className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md" /><select value={qChequeBank} onChange={(e) => setQChequeBank(e.target.value)} aria-label="Cheque bank" className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md">{SRI_LANKA_BANKS.map((bank) => <option key={bank} value={bank}>{bank}</option>)}</select><input required value={qChequeBranch} onChange={(e) => setQChequeBranch(e.target.value)} placeholder="Cheque Branch" aria-label="Cheque branch" className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md" /><input type="date" required value={qChequeDate} onChange={(e) => setQChequeDate(e.target.value)} aria-label="Cheque date" className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md" /><input required value={qChequeParty} onChange={(e) => setQChequeParty(e.target.value)} placeholder="Cheque Party / Own Account" aria-label="Cheque party or own account" className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md" /></>}
          <button type="submit" className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-md transition-colors whitespace-nowrap">Add Entry</button>
        </div>
      </form>

      {/* Spreadsheet Grid Container */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="uppercase w-full text-left border-collapse text-xs">
            {}
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 font-semibold text-[10px] uppercase tracking-wide border-b border-slate-300 dark:border-slate-600 text-center select-none">
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle w-10 py-1 border-r border-slate-200 dark:border-slate-700">#</th>
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">DATE</th>
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">VOUCHER #</th>
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle py-1 px-4 border-r border-slate-200 dark:border-slate-700 text-left">PARTICULARS</th>
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">PARTY NAME</th>
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">TRANSACTION DETAILS</th>
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-emerald-50/50 dark:bg-emerald-950/20">CASH IN</th>
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-rose-50/50 dark:bg-rose-950/20">CASH OUT</th>
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-slate-100 dark:bg-slate-800 font-bold">CASH BALANCE</th>
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-emerald-50/50 dark:bg-emerald-950/20">BANK IN</th>
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-rose-50/50 dark:bg-rose-950/20">BANK OUT</th>
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-slate-100 dark:bg-slate-800 font-bold">BANK BALANCE</th>
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">REMARKS</th>
                <th className="border-r border-b border-slate-300 dark:border-slate-600 align-middle py-1 px-2 text-center no-print">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {/* Row 2: Opening Balance Row */}
              <tr className="bg-slate-50/60 dark:bg-slate-800/40 text-slate-600 dark:text-slate-300 italic">
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 text-center font-mono text-[11px] text-slate-400 bg-slate-100/60 dark:bg-slate-800/80 border-r border-slate-200 dark:border-slate-700">
                  2
                </td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 font-mono">-</td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 font-mono font-medium text-slate-800 dark:text-slate-200">OPENING</td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-4 font-semibold text-slate-800 dark:text-slate-200">
                  Opening Cash & Bank Reserves
                </td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3">{company.name}</td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3">Capital</td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-right font-mono tabular-nums text-slate-400">-</td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-right font-mono tabular-nums text-slate-400">-</td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/50">
                  {formatCurrency(company.openingCash, currency)}
                </td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-right font-mono tabular-nums text-slate-400">-</td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-right font-mono tabular-nums text-slate-400">-</td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/50">
                  {formatCurrency(openingBankBalance, currency)}
                </td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-slate-500">Initial Setup</td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-2 text-center text-slate-400 no-print">-</td>
              </tr>

              {/* Data Rows */}
              {filteredEntries.map((row) => (
                <tr
                  key={row.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                >
                  <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 text-center font-mono text-[11px] text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 border-r border-slate-200 dark:border-slate-700">
                    {row.rowNumber}
                  </td>
                  <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatDate(row.date)}
                  </td>
                  <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {row.voucherNo}
                  </td>
                  <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-4 text-slate-900 dark:text-slate-100 max-w-xs truncate" title={row.particulars}>
                    {row.particulars}
                  </td>
                  <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {onSelectEntity && row.partyName ? (
                      <button
                        type="button"
                        onClick={() => onSelectEntity(row.partyName)}
                        className="hover:text-emerald-600 dark:hover:text-emerald-400 hover:underline text-left"
                        title="Open full auto-linked profile"
                      >
                        {row.partyName}
                      </button>
                    ) : (
                      row.partyName
                    )}
                  </td>
                  <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {row.accountType}
                  </td>
                  {/* Cash In */}
                  <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-medium whitespace-nowrap">
                    {row.cashIn > 0 ? formatCurrency(row.cashIn, currency) : '-'}
                  </td>
                  {/* Cash Out */}
                  <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 font-medium whitespace-nowrap">
                    {row.cashOut > 0 ? formatCurrency(row.cashOut, currency) : '-'}
                  </td>
                  {/* Running Cash Balance */}
                  <td
                    className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 bg-slate-50/70 dark:bg-slate-800/40 whitespace-nowrap"
                  >
                    {formatCurrency(row.calculatedCashBal, currency)}
                  </td>
                  {/* Bank In */}
                  <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-medium whitespace-nowrap">
                    {row.bankIn > 0 ? formatCurrency(row.bankIn, currency) : '-'}
                  </td>
                  {/* Bank Out */}
                  <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 font-medium whitespace-nowrap">
                    {row.bankOut > 0 ? formatCurrency(row.bankOut, currency) : '-'}
                  </td>
                  {/* Running Bank Balance */}
                  <td
                    className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 bg-slate-50/70 dark:bg-slate-800/40 whitespace-nowrap"
                  >
                    {formatCurrency(row.calculatedBankBal, currency)}
                  </td>
                  {/* Remarks */}
                  <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-3 text-slate-500 max-w-xs truncate" title={row.remarks}>
                    {row.remarks || '-'}
                  </td>
                  {/* Actions */}
                  <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2 px-2 text-center whitespace-nowrap no-print">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        onClick={() => onPrintVoucher(row)}
                        className="p-1 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 rounded transition-colors"
                        title="Print / Save Voucher as PDF"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      {onEditEntry && (
                        <button
                          onClick={() => onEditEntry(row)}
                          className="p-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded transition-colors"
                          title="Edit entry"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => onDeleteEntry(row.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                        title="Delete entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {filteredEntries.length === 0 && (
                <tr>
                  <td colSpan={14} className="py-8 text-center text-slate-400">
                    No transactions match your search/filter criteria.
                  </td>
                </tr>
              )}
            </tbody>

            {/* Total Summary Row */}
            <tfoot>
              <tr className="bg-slate-100 dark:bg-slate-800 font-bold border-t-2 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100">
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2.5 text-center font-mono text-[11px] text-slate-400">∑</td>
                <td colSpan={5} className="py-2.5 px-3">
                  TOTAL INFLOWS, OUTFLOWS & BALANCES
                </td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600">
                  {formatCurrency(totalCashIn, currency)}
                </td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2.5 px-3 text-right font-mono tabular-nums text-rose-600">
                  {formatCurrency(totalCashOut, currency)}
                </td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 bg-slate-200/60 dark:bg-slate-700/60">
                  {formatCurrency(finalCashBalance, currency)}
                </td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600">
                  {formatCurrency(totalBankIn, currency)}
                </td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2.5 px-3 text-right font-mono tabular-nums text-rose-600">
                  {formatCurrency(totalBankOut, currency)}
                </td>
                <td className="border-r border-b border-slate-200 dark:border-slate-700 align-middle py-2.5 px-3 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400 bg-slate-200/60 dark:bg-slate-700/60">
                  {formatCurrency(finalBankBalance, currency)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
