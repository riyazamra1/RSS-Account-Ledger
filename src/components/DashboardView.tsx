import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import {
  CompanyProfile,
  DayBookEntry,
  SalesEntry,
  PurchaseEntry,
  StaffSalaryEntry,
  LoanEntry,
  ChequeEntry,
  BankMaster,
  DailyExpenseEntry,
  SheetTab,
} from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';
import {
  matchesDayBook,
  matchesSales,
  matchesExpense,
} from '../utils/searchUtils';
import {
  aggregateMonthlyFinancials,
  aggregateExpenseCategories,
} from '../utils/monthlyReportUtils';
import {
  Wallet,
  Building2,
  TrendingUp,
  TrendingDown,
  ArrowRight,
  BarChart3,
  Printer,
  Receipt,
} from 'lucide-react';
import { ExecutiveReportPdfPayload } from '../utils/pdfExporter';

interface DashboardViewProps {
  company: CompanyProfile;
  dayBook: DayBookEntry[];
  sales: SalesEntry[];
  purchases: PurchaseEntry[];
  salary: StaffSalaryEntry[];
  loans: LoanEntry[];
  cheques: ChequeEntry[];
  banks: BankMaster[];
  expenses: DailyExpenseEntry[];
  onNavigateTab: (tab: SheetTab) => void;
  onOpenAddModal: (tab?: SheetTab) => void;
  onPrintSummary?: (report: ExecutiveReportPdfPayload) => void;
  currency: string;
  globalSearch?: string;
}

const CHART_PALETTE = [
  '#059669',
  '#2563eb',
  '#d97706',
  '#e11d48',
  '#0d9488',
  '#7c3aed',
  '#475569',
];

function formatCompactTick(value: number, currency: string): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  const prefix = currency.length > 1 && !currency.endsWith(' ') ? `${currency} ` : currency;
  if (abs >= 1_000_000) return `${sign}${prefix}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${prefix}${(abs / 1_000).toFixed(0)}k`;
  return `${sign}${prefix}${abs}`;
}

interface SimpleChartTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
  }>;
  currency: string;
}

const ChartTooltip: React.FC<SimpleChartTooltipProps> = ({
  active,
  label,
  payload,
  currency,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg p-3 text-xs min-w-[185px]">
      {label && (
        <div className="font-bold text-slate-900 dark:text-slate-100 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800">
          {label}
        </div>
      )}
      <div className="space-y-1 font-mono tabular-nums">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="font-sans text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || '#64748b' }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {formatCurrency(Number(entry.value) || 0, currency)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  company,
  dayBook,
  sales,
  purchases,
  salary,
  loans,
  cheques,
  banks,
  expenses,
  onNavigateTab,
  onOpenAddModal,
  onPrintSummary,
  currency,
  globalSearch = '',
}) => {
  const [selectedBalance, setSelectedBalance] = useState<'cash' | 'banks' | 'total' | 'receivablesPayables' | 'expenses' | 'cheques' | null>(null);

  // Core Ledger Calculations
  const totalCashIn = dayBook.reduce((acc, d) => acc + d.cashIn, 0);
  const totalCashOut = dayBook.reduce((acc, d) => acc + d.cashOut, 0);
  const currentCash = company.openingCash + totalCashIn - totalCashOut;

  const includedBanks = banks.filter((bank) => bank.includeInMainBalance !== false);
  const includedBankIds = new Set(includedBanks.map((bank) => bank.id));
  const includedBankTransactions = dayBook.filter((entry) => !entry.bankAccountId || includedBankIds.has(entry.bankAccountId));
  const totalBankIn = includedBankTransactions.reduce((acc, entry) => acc + (Number(entry.bankIn) || 0), 0);
  const totalBankOut = includedBankTransactions.reduce((acc, entry) => acc + (Number(entry.bankOut) || 0), 0);
  const includedBankAccountBalance = includedBanks.reduce((total, bank) => total + (Number(bank.openingBalance) || 0), 0);
  const openingBankBalance = banks.length > 0 ? includedBankAccountBalance : Number(company.openingBank) || 0;
  const dashboardBankBalance = openingBankBalance + totalBankIn - totalBankOut;
  const currentBank = dashboardBankBalance;

  const totalSalesRevenue = sales.reduce((acc, s) => acc + s.totalAmount, 0);
  const totalSalesReceived = sales.reduce((acc, s) => acc + s.amountPaid, 0);
  const totalReceivables = sales.reduce((acc, s) => acc + s.balanceDue, 0);

  const totalPurchasesCost = purchases.reduce((acc, p) => acc + p.totalAmount, 0);
  const totalPurchasesPaid = purchases.reduce((acc, p) => acc + p.amountPaid, 0);
  const totalPayables = purchases.reduce((acc, p) => acc + p.balanceDue, 0);

  const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);
  const totalSalary = salary.reduce((acc, s) => acc + s.netPayable, 0);
  const totalSalaryPaid = salary
    .filter((s) => s.paymentStatus === 'Paid')
    .reduce((acc, s) => acc + s.netPayable, 0);
  const totalSalaryPending = salary
    .filter((s) => s.paymentStatus === 'Pending')
    .reduce((acc, s) => acc + s.netPayable, 0);

  const totalLoansOutstanding = loans.reduce((acc, l) => acc + l.remainingPrincipal, 0);
  const monthlyEMITotal = loans.reduce((acc, l) => acc + l.monthlyEMI, 0);

  // Profitability formula: Total Sales - Purchases - Expenses - Salary
  const grossProfit = totalSalesRevenue - totalPurchasesCost;
  const netProfit = grossProfit - totalExpenses - totalSalary;

  // Pending cheques
  const pendingReceivedCheques = cheques.filter(
    (c) => c.type === 'Received' && c.status === 'Pending' && !c.usedForPayment
  );
  const pendingIssuedCheques = cheques.filter(
    (c) => (c.type === 'Issued' || c.usedForPayment) && c.status === 'Pending'
  );
  const totalPendingReceived = pendingReceivedCheques.reduce((acc, c) => acc + c.amount, 0);
  const totalPendingIssued = pendingIssuedCheques.reduce((acc, c) => acc + c.amount, 0);
  const totalReceivedChequeBalance = cheques.filter((c) => c.type === 'Received' && !c.usedForPayment && c.status !== 'Cancelled').reduce((acc, c) => acc + c.amount, 0);
  const totalIssuedChequeBalance = cheques.filter((c) => (c.type === 'Issued' || c.usedForPayment) && c.status !== 'Cancelled').reduce((acc, c) => acc + c.amount, 0);
  const allChequeBalance = totalReceivedChequeBalance + totalIssuedChequeBalance;
  const pendingChequeBalance = totalPendingReceived + totalPendingIssued;

  // Chart Datasets
  const monthlyData = useMemo(() => {
    const db = globalSearch.trim()
      ? dayBook.filter((item) => matchesDayBook(item, globalSearch))
      : dayBook;
    const sl = globalSearch.trim()
      ? sales.filter((item) => matchesSales(item, globalSearch))
      : sales;
    const ex = globalSearch.trim()
      ? expenses.filter((item) => matchesExpense(item, globalSearch))
      : expenses;
    return aggregateMonthlyFinancials(db, sl, ex);
  }, [dayBook, sales, expenses, globalSearch]);

  const expenseCategories = useMemo(() => {
    const ex = globalSearch.trim()
      ? expenses.filter((item) => matchesExpense(item, globalSearch))
      : expenses;
    return aggregateExpenseCategories(ex);
  }, [expenses, globalSearch]);

  const settlementChartData = useMemo(
    () => [
      {
        name: 'Sales',
        Settled: totalSalesReceived,
        Pending: totalReceivables,
      },
      {
        name: 'Purchases',
        Settled: totalPurchasesPaid,
        Pending: totalPayables,
      },
      {
        name: 'Staff Salary',
        Settled: totalSalaryPaid,
        Pending: totalSalaryPending,
      },
    ],
    [
      totalSalesReceived,
      totalReceivables,
      totalPurchasesPaid,
      totalPayables,
      totalSalaryPaid,
      totalSalaryPending,
    ]
  );

  const profitBreakdownData = useMemo(
    () => [
      { name: 'Sales Revenue', amount: totalSalesRevenue, fill: '#059669' },
      { name: 'Purchases (COGS)', amount: totalPurchasesCost, fill: '#2563eb' },
      { name: 'Staff Salary', amount: totalSalary, fill: '#d97706' },
      { name: 'Daily Expenses', amount: totalExpenses, fill: '#e11d48' },
      {
        name: 'Net Profit',
        amount: Math.max(0, netProfit),
        fill: '#0d9488',
      },
    ],
    [totalSalesRevenue, totalPurchasesCost, totalSalary, totalExpenses, netProfit]
  );

  return (
    <div className="space-y-6">
      {/* Top Banner Notice */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
              {company.name} Financial Dashboard
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onPrintSummary && (
            <button
              type="button"
              onClick={() =>
                onPrintSummary({
                  asOfDate: new Date().toISOString().slice(0, 10),
                  openingCash: company.openingCash,
                  openingBank: openingBankBalance,
                  currentCash,
                  currentBank,
                  totalSalesRevenue,
                  totalSalesReceived,
                  totalReceivables,
                  totalPurchasesCost,
                  totalPurchasesPaid,
                  totalPayables,
                  totalSalary,
                  totalSalaryPaid,
                  totalSalaryPending,
                  totalExpenses,
                  totalLoansOutstanding,
                  monthlyEMITotal,
                  pendingReceivedCheques: totalPendingReceived,
                  pendingIssuedCheques: totalPendingIssued,
                  grossProfit,
                  netProfit,
                  expenseCategories,
                })
              }
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              title="Preview, Print, or Save Executive Financial Summary as PDF"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Print / PDF</span>
            </button>
          )}
          <button
            onClick={() => onNavigateTab('reports')}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <BarChart3 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Monthly Reports</span>
          </button>
          <button
            onClick={() => onOpenAddModal('daybook')}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
          >
            Record Day Transaction
          </button>
        </div>
      </div>

      {/* KPI Financial Summary — exactly two rows on desktop */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {([
          { key: 'cash', label: 'Cash Balance', value: currentCash, icon: Wallet, color: 'text-emerald-600 dark:text-emerald-400', hint: `In: +${formatCurrency(totalCashIn, currency)} · Out: -${formatCurrency(totalCashOut, currency)}` },
          { key: 'banks', label: 'Banks Balance', value: dashboardBankBalance, icon: Building2, color: 'text-blue-600 dark:text-blue-400', hint: `Bank In: +${formatCurrency(totalBankIn, currency)} · Bank Out: -${formatCurrency(totalBankOut, currency)}` },
          { key: 'total', label: 'Total Balance', value: currentCash + dashboardBankBalance, icon: Wallet, color: 'text-slate-700 dark:text-slate-200', hint: 'Cash Balance + Banks Balance' },
          { key: 'receivablesPayables', label: 'Accounts Receivable Details | Accounts Payable Details', value: totalReceivables + totalPayables, icon: TrendingUp, color: 'text-amber-600 dark:text-amber-400', hint: `Receivable: ${formatCurrency(totalReceivables, currency)} · Payable: ${formatCurrency(totalPayables, currency)}` },
          { key: 'expenses', label: 'Total Expenses', value: totalExpenses, icon: Receipt, color: 'text-rose-600 dark:text-rose-400', hint: `Recorded expenses: ${expenses.length}` },
          { key: 'cheques', label: 'All Cheque Balance', value: allChequeBalance, icon: Building2, color: 'text-indigo-600 dark:text-indigo-400', hint: `Pending Cheque Balance: ${formatCurrency(pendingChequeBalance, currency)}` },
        ] as const).map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.key} type="button" onClick={() => setSelectedBalance(item.key)} className="w-full text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 hover:border-emerald-400 dark:hover:border-emerald-600 hover:shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500" aria-label={`View ${item.label} details`}>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                <span className="font-semibold">{item.label}</span>
                <Icon className={`w-4 h-4 ${item.color}`} />
              </div>
              <div className={`min-w-0 w-full min-h-8 flex items-center text-lg sm:text-xl leading-tight font-bold font-mono tabular-nums tracking-tight break-all ${item.color}`}>{formatCurrency(item.value, currency)}</div>
              <div className="mt-2 min-h-8 text-[11px] leading-4 text-slate-500 dark:text-slate-400 font-mono tabular-nums break-words">{item.hint}</div>
              <div className="mt-3 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">View full details →</div>
            </button>
          );
        })}
      </div>

      {selectedBalance && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedBalance(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="balance-detail-title" className="w-full max-w-5xl max-h-[90vh] overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col">
            <header className="flex items-center justify-between gap-4 p-5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 id="balance-detail-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {selectedBalance === 'cash' ? 'Cash Balance Details' : selectedBalance === 'banks' ? 'Banks Balance Details' : selectedBalance === 'total' ? 'Total Balance Details' : selectedBalance === 'receivablesPayables' ? 'Accounts Receivable Details | Accounts Payable Details' : selectedBalance === 'expenses' ? 'Total Expenses Details' : 'Cheque Balance Details'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Current ledger balances and supporting transactions</p>
              </div>
              <button type="button" onClick={() => setSelectedBalance(null)} className="px-3 py-2 text-sm rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700">Close</button>
            </header>
            <div className="overflow-auto p-4 sm:p-5 space-y-5">
              {(selectedBalance === 'cash' || selectedBalance === 'total') && (
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">Cash Balance</h3><strong className="font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(currentCash, currency)}</strong></div>
                  <div className="text-xs text-slate-500">Opening: {formatCurrency(company.openingCash, currency)} · Cash In: {formatCurrency(totalCashIn, currency)} · Cash Out: {formatCurrency(totalCashOut, currency)}</div>
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg"><table className="uppercase w-full text-xs text-left min-w-[700px]"><thead className="bg-slate-50 dark:bg-slate-800 text-slate-500"><tr><th className="p-3">Date</th><th className="p-3">Voucher</th><th className="p-3">Particulars</th><th className="p-3">Party</th><th className="p-3 text-right">Cash In</th><th className="p-3 text-right">Cash Out</th><th className="p-3 text-right">Balance</th></tr></thead><tbody className="divide-y divide-slate-100 dark:divide-slate-800"><tr className="bg-slate-50/70 dark:bg-slate-800/40"><td className="p-3">—</td><td className="p-3 font-mono">OPENING</td><td className="p-3">Opening cash balance</td><td className="p-3">—</td><td className="p-3 text-right">—</td><td className="p-3 text-right">—</td><td className="p-3 text-right font-mono">{formatCurrency(company.openingCash, currency)}</td></tr>{[...dayBook].filter((entry) => (Number(entry.cashIn) || 0) !== 0 || (Number(entry.cashOut) || 0) !== 0).sort((a,b) => a.date.localeCompare(b.date)).map((entry, index, rows) => { const balance = Number(company.openingCash || 0) + rows.slice(0,index+1).reduce((sum,row) => sum + (Number(row.cashIn)||0) - (Number(row.cashOut)||0),0); return <tr key={entry.id}><td className="p-3 whitespace-nowrap">{formatDate(entry.date)}</td><td className="p-3 font-mono">{entry.voucherNo}</td><td className="p-3">{entry.transactionDetails || entry.particulars}</td><td className="p-3">{entry.partyName || '—'}</td><td className="p-3 text-right text-emerald-600">{Number(entry.cashIn) ? formatCurrency(entry.cashIn,currency) : '—'}</td><td className="p-3 text-right text-rose-600">{Number(entry.cashOut) ? formatCurrency(entry.cashOut,currency) : '—'}</td><td className="p-3 text-right font-mono font-semibold">{formatCurrency(balance,currency)}</td></tr>; })}</tbody></table></div>
                </section>
              )}
              {(selectedBalance === 'banks' || selectedBalance === 'total') && (
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">Individual Bank Account Balances</h3><strong className="font-mono text-blue-700 dark:text-blue-400">{formatCurrency(dashboardBankBalance, currency)}</strong></div>
                  {banks.length === 0 ? <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800 text-sm text-slate-500">No bank accounts registered. Legacy opening bank balance: {formatCurrency(Number(company.openingBank)||0,currency)}</div> : <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{banks.map((bank) => { const linked = dayBook.filter((entry) => entry.bankAccountId === bank.id || (!entry.bankAccountId && entry.bankAccountName && entry.bankAccountName === bank.accountName)); const inTotal = linked.reduce((sum,entry) => sum + (Number(entry.bankIn)||0),0); const outTotal = linked.reduce((sum,entry) => sum + (Number(entry.bankOut)||0),0); const balance = (Number(bank.openingBalance)||0) + inTotal - outTotal; return <div key={bank.id} className="border border-slate-200 dark:border-slate-700 rounded-xl p-4"><div className="flex items-start justify-between gap-3"><div><div className="font-semibold text-sm text-slate-900 dark:text-slate-100">{bank.accountName}</div><div className="text-xs text-slate-500">{bank.bankName} · {bank.accountNumber}</div><div className="text-[11px] text-slate-400 mt-1">{bank.branch || 'Branch not specified'} · {bank.accountType}</div></div><strong className="font-mono text-sm text-blue-700 dark:text-blue-400">{formatCurrency(balance,currency)}</strong></div><div className="mt-3 text-[11px] text-slate-500">Opening {formatCurrency(bank.openingBalance,currency)} · In {formatCurrency(inTotal,currency)} · Out {formatCurrency(outTotal,currency)}</div><div className="mt-1 text-[10px]">{bank.includeInMainBalance === false ? <span className="text-amber-600">Excluded from dashboard total</span> : <span className="text-emerald-600">Included in dashboard total</span>}</div></div>; })}</div>}
                  {dayBook.some((entry) => (Number(entry.bankIn)||0)!==0 || (Number(entry.bankOut)||0)!==0) && <div className="text-xs text-slate-500">Bank transactions are included in the dashboard total. Transactions without a matching bank account are reflected in the total but cannot be assigned to an individual account.</div>}
                </section>
              )}
              {selectedBalance === 'total' && <div className="flex flex-wrap justify-between gap-2 border-t border-slate-200 dark:border-slate-700 pt-4 font-bold"><span>Total Cash + Banks</span><span className="font-mono">{formatCurrency(currentCash + dashboardBankBalance,currency)}</span></div>}
              {selectedBalance === 'receivablesPayables' && <section className="space-y-3"><div className="flex justify-between gap-2"><h3 className="font-semibold text-sm">Outstanding Customer Balances</h3><strong className="font-mono text-amber-600">{formatCurrency(totalReceivables,currency)}</strong></div><div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg"><table className="uppercase w-full min-w-[700px] text-xs text-left"><thead className="bg-slate-50 dark:bg-slate-800 text-slate-500"><tr><th className="p-3">Invoice</th><th className="p-3">Date</th><th className="p-3">Customer</th><th className="p-3 text-right">Total</th><th className="p-3 text-right">Received</th><th className="p-3 text-right">Balance Due</th><th className="p-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100 dark:divide-slate-800">{sales.filter((entry) => Number(entry.balanceDue)>0).map((entry) => <tr key={entry.id}><td className="p-3 font-mono">{entry.invoiceNo}</td><td className="p-3 whitespace-nowrap">{formatDate(entry.date)}</td><td className="p-3">{entry.customerName}</td><td className="p-3 text-right">{formatCurrency(entry.totalAmount,currency)}</td><td className="p-3 text-right">{formatCurrency(entry.amountPaid,currency)}</td><td className="p-3 text-right font-semibold text-amber-600">{formatCurrency(entry.balanceDue,currency)}</td><td className="p-3">{entry.paymentStatus}</td></tr>)}</tbody></table></div></section>}
              {selectedBalance === 'receivablesPayables' && <section className="space-y-3"><div className="flex justify-between gap-2"><h3 className="font-semibold text-sm">Outstanding Supplier Balances</h3><strong className="font-mono text-rose-600">{formatCurrency(totalPayables,currency)}</strong></div><div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg"><table className="uppercase w-full min-w-[700px] text-xs text-left"><thead className="bg-slate-50 dark:bg-slate-800 text-slate-500"><tr><th className="p-3">Bill</th><th className="p-3">Date</th><th className="p-3">Supplier</th><th className="p-3 text-right">Total</th><th className="p-3 text-right">Paid</th><th className="p-3 text-right">Balance Due</th><th className="p-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100 dark:divide-slate-800">{purchases.filter((entry) => Number(entry.balanceDue)>0).map((entry) => <tr key={entry.id}><td className="p-3 font-mono">{entry.billNo}</td><td className="p-3 whitespace-nowrap">{formatDate(entry.date)}</td><td className="p-3">{entry.supplierName}</td><td className="p-3 text-right">{formatCurrency(entry.totalAmount,currency)}</td><td className="p-3 text-right">{formatCurrency(entry.amountPaid,currency)}</td><td className="p-3 text-right font-semibold text-rose-600">{formatCurrency(entry.balanceDue,currency)}</td><td className="p-3">{entry.paymentStatus}</td></tr>)}</tbody></table></div></section>}
              {selectedBalance === 'cheques' && (
                <section className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/20 p-4">
                      <div className="text-xs text-slate-500 dark:text-slate-400">All Cheque Balance</div>
                      <strong className="mt-1 block font-mono text-lg text-indigo-700 dark:text-indigo-300">{formatCurrency(allChequeBalance, currency)}</strong>
                    </div>
                    <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20 p-4">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Pending Cheque Balance</div>
                      <strong className="mt-1 block font-mono text-lg text-amber-700 dark:text-amber-300">{formatCurrency(pendingChequeBalance, currency)}</strong>
                    </div>
                  </div>
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="uppercase w-full min-w-[850px] text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500"><tr><th className="p-3">Cheque #</th><th className="p-3">Party</th><th className="p-3">Party / Own</th><th className="p-3">Direction</th><th className="p-3">Due Date</th><th className="p-3 text-right">Amount</th><th className="p-3">Status</th></tr></thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {cheques.length === 0 ? <tr><td colSpan={7} className="p-5 text-center text-slate-400">No cheques recorded.</td></tr> : cheques.map((cheque) => (
                          <tr key={cheque.id}>
                            <td className="p-3 font-mono">{cheque.chequeNo}</td>
                            <td className="p-3">{cheque.partyName || '—'}</td>
                            <td className="p-3">{cheque.partyType || 'Party'}</td>
                            <td className="p-3">{cheque.usedForPayment ? 'Issued (Payment)' : cheque.type === 'Received' ? 'Received' : 'Issued'}</td>
                            <td className="p-3 whitespace-nowrap">{formatDate(cheque.dueDate)}</td>
                            <td className="p-3 text-right font-mono">{formatCurrency(cheque.amount, currency)}</td>
                            <td className="p-3">{cheque.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
              {selectedBalance === 'expenses' && (
                <section className="space-y-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <h3 className="font-semibold text-sm">Recorded Daily Expenses</h3>
                    <strong className="font-mono text-rose-600">{formatCurrency(totalExpenses, currency)}</strong>
                  </div>
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="uppercase w-full min-w-[850px] text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                        <tr><th className="p-3">Date</th><th className="p-3">Voucher</th><th className="p-3">Category</th><th className="p-3">Description</th><th className="p-3">Paid To</th><th className="p-3 text-right">Amount</th><th className="p-3">Payment Mode</th><th className="p-3">Approved By</th></tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {expenses.length === 0 ? <tr><td colSpan={8} className="p-5 text-center text-slate-400">No expenses recorded.</td></tr> : expenses.map((entry) => (
                          <tr key={entry.id}>
                            <td className="p-3 whitespace-nowrap">{formatDate(entry.date)}</td><td className="p-3 font-mono">{entry.voucherNo}</td><td className="p-3">{entry.category}</td><td className="p-3">{entry.description}</td><td className="p-3">{entry.paidTo}</td><td className="p-3 text-right font-mono">{formatCurrency(entry.amount, currency)}</td><td className="p-3">{entry.paymentMode}</td><td className="p-3">{entry.approvedBy}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
          </section>
        </div>
      )}

      {/* ALL CHARTS VISUAL ANALYTICS SECTION */}
      {/* Chart 1: Full-Width Month-over-Month Performance Trend (Focal Anchor) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Month-over-Month Financial Performance Trend
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Monthly Sales Revenue vs Daily Expenses with Day Book Net Cash Flow curve
            </p>
          </div>
          <button
            onClick={() => onNavigateTab('reports')}
            className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <span>Open Full Monthly Reports</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {monthlyData.length === 0 ? (
          <div className="h-[260px] flex items-center justify-center text-xs text-slate-400">
            No transactions match the current filter to plot monthly trends.
          </div>
        ) : (
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={monthlyData}
                margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" opacity={0.7} />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(val) => formatCompactTick(Number(val), currency)}
                  tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'ui-monospace, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={66}
                />
                <Tooltip content={<ChartTooltip currency={currency} />} />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                <ReferenceLine y={0} stroke="#94a3b8" strokeWidth={1} />
                <Bar
                  dataKey="salesRevenue"
                  name="Sales Revenue"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={38}
                />
                <Bar
                  dataKey="expensesTotal"
                  name="Daily Expenses"
                  fill="#e11d48"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={38}
                />
                <Line
                  type="monotone"
                  dataKey="netCashFlow"
                  name="Net Cash Flow"
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  dot={{ r: 4, strokeWidth: 2, fill: '#ffffff' }}
                  activeDot={{ r: 6 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Charts 2 & 3: Day Book Cash Flow Trend + Expense Category Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Chart 2: Day Book Inflows vs Outflows */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Day Book Cash & Bank Flow
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Monthly total inflows versus outflows across Cash and Bank accounts
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('daybook')}
              className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Day Book</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={monthlyData}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="dashInflowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="dashOutflowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#d97706" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#d97706" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" opacity={0.7} />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(val) => formatCompactTick(Number(val), currency)}
                  tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'ui-monospace, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={62}
                />
                <Tooltip content={<ChartTooltip currency={currency} />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="dayBookInflow"
                  name="Total Inflows"
                  stroke="#059669"
                  strokeWidth={2}
                  fill="url(#dashInflowGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="dayBookOutflow"
                  name="Total Outflows"
                  stroke="#d97706"
                  strokeWidth={2}
                  fill="url(#dashOutflowGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Chart 3: Operating Expense Category Mix (Donut Chart) */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Expense Breakdown by Category
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Share of total operational overhead ({formatCurrency(totalExpenses, currency)})
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('expenses')}
              className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Expenses</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {expenseCategories.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-xs text-slate-400">
              No expenses recorded yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseCategories}
                      dataKey="amount"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={84}
                      paddingAngle={2}
                    >
                      {expenseCategories.map((entry, idx) => (
                        <Cell
                          key={entry.category}
                          fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip currency={currency} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2 text-xs">
                {expenseCategories.slice(0, 6).map((cat, idx) => (
                  <div
                    key={cat.category}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{
                          backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length],
                        }}
                      />
                      <span className="truncate">{cat.category}</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                      {cat.sharePercent.toFixed(0)}% · {formatCurrency(cat.amount, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Charts 4 & 5: Settlement Status + Profit & Cost Composition */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Chart 4: Settled vs Pending across Sales, Purchases, Salary */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Collection & Settlement Status
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Paid versus outstanding balances across Sales, Purchases, and Staff Salary
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('sales')}
              className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Sales</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={settlementChartData}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" opacity={0.7} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(val) => formatCompactTick(Number(val), currency)}
                  tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'ui-monospace, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={62}
                />
                <Tooltip content={<ChartTooltip currency={currency} />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="Settled"
                  name="Paid / Collected"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={44}
                />
                <Bar
                  dataKey="Pending"
                  name="Balance Due / Pending"
                  fill="#d97706"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={44}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Chart 5: Revenue, Cost & Net Profit Comparison */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Revenue, Cost & Operating Profit
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Cumulative P&L components across all active accounting ledgers
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
              Net: {formatCurrency(netProfit, currency)}
            </span>
          </div>

          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={profitBreakdownData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" opacity={0.7} />
                <XAxis
                  type="number"
                  tickFormatter={(val) => formatCompactTick(Number(val), currency)}
                  tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'ui-monospace, monospace' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                  width={116}
                />
                <Tooltip content={<ChartTooltip currency={currency} />} />
                <Bar dataKey="amount" name="Amount" radius={[0, 4, 4, 0]} maxBarSize={24}>
                  {profitBreakdownData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Operational Breakdown Row: Net Profit & Loss, Cheques, Loans & Payroll */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Profit & Loss Calculation Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
              Net Operating Profit & Loss
            </h3>
            <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
              =Sales - COGS - Exp - Sal
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Sales Invoiced (Revenue)</span>
              <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                +{formatCurrency(totalSalesRevenue, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Goods Purchases (COGS)</span>
              <span className="font-mono tabular-nums font-medium text-rose-600 dark:text-rose-400">
                -{formatCurrency(totalPurchasesCost, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Gross Trading Margin</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {formatCurrency(grossProfit, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Daily Operational Expenses</span>
              <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                -{formatCurrency(totalExpenses, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Staff Payroll (Daily Wages)</span>
              <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                -{formatCurrency(totalSalary, currency)}
              </span>
            </div>

            <div className="pt-2 flex items-center justify-between text-sm">
              <span className="font-bold text-slate-900 dark:text-slate-100">Estimated Net Profit</span>
              <span
                className={`font-mono tabular-nums font-bold text-base ${
                  netProfit >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatCurrency(netProfit, currency)}
              </span>
            </div>
          </div>
        </div>

        {/* Cheques In Clearing Pipeline */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
              Cheques & Clearing Pipeline
            </h3>
            <button
              onClick={() => onNavigateTab('cheques')}
              className="text-xs text-emerald-600 hover:text-emerald-700 flex items-center gap-1 font-medium"
            >
              <span>View All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 p-3"><p className="text-[11px] text-slate-600 dark:text-slate-300">Total Received Cheques</p><p className="mt-1 text-sm font-bold font-mono text-emerald-700 dark:text-emerald-300">{formatCurrency(totalReceivedChequeBalance, currency)}</p></div>
              <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 p-3"><p className="text-[11px] text-slate-600 dark:text-slate-300">Total Issued Cheques</p><p className="mt-1 text-sm font-bold font-mono text-amber-700 dark:text-amber-300">{formatCurrency(totalIssuedChequeBalance, currency)}</p></div>
            </div>
            <div className="py-2.5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Pending Received Cheques
                </span>
                <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(totalPendingReceived, currency)}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {pendingReceivedCheques.length} cheque(s) awaiting presentation for deposit.
              </p>
            </div>

            <div className="py-2.5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Pending Issued Cheques
                </span>
                <span className="font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                  {formatCurrency(totalPendingIssued, currency)}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {pendingIssuedCheques.length} issued cheque(s) pending bank clearance.
              </p>
            </div>

            <div className="pt-1 flex items-center justify-between text-xs text-slate-500">
              <span>Next Cheque Due Date:</span>
              <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                {pendingIssuedCheques[0]?.dueDate ? formatDate(pendingIssuedCheques[0].dueDate) : 'None pending'}
              </span>
            </div>
          </div>
        </div>

        {/* Liabilities & Payroll Commitments */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
              Loans & Salary Commitments
            </h3>
            <span className="text-xs text-slate-400 font-mono">Monthly Burn</span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="py-2.5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Active Loans Principal
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                  {formatCurrency(totalLoansOutstanding, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Monthly Total EMI:</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {formatCurrency(monthlyEMITotal, currency)}/mo
                </span>
              </div>
            </div>

            <div className="py-2.5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Staff Salary Total
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                  {formatCurrency(totalSalary, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Pending Payout:</span>
                <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                  {formatCurrency(totalSalaryPending, currency)}
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between">
              <button
                onClick={() => onNavigateTab('loans')}
                className="text-xs text-slate-600 dark:text-slate-300 hover:text-emerald-600 flex items-center gap-1 font-medium"
              >
                <span>Loan Details</span>
                <ArrowRight className="w-3 h-3" />
              </button>
              <button
                onClick={() => onNavigateTab('salary')}
                className="text-xs text-slate-600 dark:text-slate-300 hover:text-emerald-600 flex items-center gap-1 font-medium"
              >
                <span>Payroll Register</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Day Book Entries Spreadsheet Preview */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
              Recent Day Book Ledger Entries
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Chronological daily log of cash and bank movements with running balances
            </p>
          </div>
          <button
            onClick={() => onNavigateTab('daybook')}
            className="text-xs text-emerald-600 hover:text-emerald-700 font-medium flex items-center gap-1"
          >
            <span>Open Full Day Book</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="uppercase w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold">
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-3">Voucher #</th>
                <th className="py-2.5 px-4">Particulars</th>
                <th className="py-2.5 px-4">Party</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3 text-right">Cash In</th>
                <th className="py-2.5 px-3 text-right">Cash Out</th>
                <th className="py-2.5 px-3 text-right">Bank In</th>
                <th className="py-2.5 px-3 text-right">Bank Out</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(() => {
                const matchingRecent = globalSearch.trim()
                  ? dayBook.filter((row) => matchesDayBook(row, globalSearch))
                  : dayBook.slice(-5);

                if (matchingRecent.length === 0) {
                  return (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-slate-400">
                        No Day Book entries match &ldquo;{globalSearch.trim()}&rdquo;.
                      </td>
                    </tr>
                  );
                }

                return matchingRecent.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDate(row.date)}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {row.voucherNo}
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 dark:text-slate-100 max-w-xs truncate">
                      {row.particulars}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {row.partyName}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                      {row.accountType}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 font-medium">
                      {row.cashIn > 0 ? formatCurrency(row.cashIn, currency) : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600 font-medium">
                      {row.cashOut > 0 ? formatCurrency(row.cashOut, currency) : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 font-medium">
                      {row.bankIn > 0 ? formatCurrency(row.bankIn, currency) : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600 font-medium">
                      {row.bankOut > 0 ? formatCurrency(row.bankOut, currency) : '-'}
                    </td>
                  </tr>
                ));
              })()}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
