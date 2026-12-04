import React, { useState, useMemo, useEffect } from 'react';
import {
  LinkedEntityProfile,
  EntityType,
} from '../utils/entityLinkUtils';
import { formatCurrency, formatDate } from '../utils/formatters';
import { EntityStatementPdfPayload } from '../utils/pdfExporter';
import { SheetTab } from '../types';
import { DEFAULT_APP_LOGO_URL } from './RSSLogo';
import {
  Search,
  Users,
  ShoppingCart,
  Package,
  Landmark,
  Contact,
  Printer,
  Plus,
  Wallet,
  BookOpen,
  FileCheck2,
  History,
  ArrowUpRight,
} from 'lucide-react';

interface LinkedProfilesViewProps {
  profiles: LinkedEntityProfile[];
  selectedProfileKey: string | null;
  onSelectProfileKey: (key: string | null) => void;
  currency: string;
  globalSearch?: string;
  onQuickAddSalary: (staffId: string) => void;
  onQuickNavigate: (tab: SheetTab) => void;
  onOpenAddModal: (tab: SheetTab) => void;
  onPrintEntityStatement: (payload: EntityStatementPdfPayload) => void;
}

const TYPE_META: Record<
  EntityType,
  { label: string; short: string; color: string; bg: string }
> = {
  staff: {
    label: 'Staff Members',
    short: 'Staff',
    color: 'text-emerald-700 dark:text-emerald-400',
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
  },
  customer: {
    label: 'Customers',
    short: 'Customer',
    color: 'text-blue-700 dark:text-blue-400',
    bg: 'bg-blue-50 dark:bg-blue-950/40',
  },
  supplier: {
    label: 'Suppliers',
    short: 'Supplier',
    color: 'text-amber-700 dark:text-amber-400',
    bg: 'bg-amber-50 dark:bg-amber-950/40',
  },
  lender: {
    label: 'Lenders & Banks',
    short: 'Lender',
    color: 'text-rose-700 dark:text-rose-400',
    bg: 'bg-rose-50 dark:bg-rose-950/40',
  },
  party: {
    label: 'Other Parties',
    short: 'Party',
    color: 'text-slate-700 dark:text-slate-300',
    bg: 'bg-slate-100 dark:bg-slate-800',
  },
};

export const LinkedProfilesView: React.FC<LinkedProfilesViewProps> = ({
  profiles,
  selectedProfileKey,
  onSelectProfileKey,
  currency,
  globalSearch = '',
  onQuickAddSalary,
  onQuickNavigate,
  onOpenAddModal,
  onPrintEntityStatement,
}) => {
  const [typeFilter, setTypeFilter] = useState<'all' | EntityType>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredProfiles = useMemo(() => {
    const q = (searchTerm || globalSearch).trim().toLowerCase();
    return profiles.filter((p) => {
      const matchesType = typeFilter === 'all' || p.type === typeFilter;
      const matchesQuery =
        !q ||
        p.displayName.toLowerCase().includes(q) ||
        (p.codeOrId && p.codeOrId.toLowerCase().includes(q)) ||
        p.subtitle.toLowerCase().includes(q);
      return matchesType && matchesQuery;
    });
  }, [profiles, typeFilter, searchTerm, globalSearch]);

  // Auto-select first matching profile if none selected
  const activeProfile = useMemo(() => {
    if (selectedProfileKey) {
      const found = profiles.find((p) => p.key === selectedProfileKey);
      if (found) return found;
    }
    return filteredProfiles[0] || null;
  }, [profiles, filteredProfiles, selectedProfileKey]);

  useEffect(() => {
    if (!selectedProfileKey && filteredProfiles.length > 0) {
      onSelectProfileKey(filteredProfiles[0].key);
    }
  }, [selectedProfileKey, filteredProfiles, onSelectProfileKey]);

  const counts = useMemo(() => {
    return {
      all: profiles.length,
      staff: profiles.filter((p) => p.type === 'staff').length,
      customer: profiles.filter((p) => p.type === 'customer').length,
      supplier: profiles.filter((p) => p.type === 'supplier').length,
      lender: profiles.filter((p) => p.type === 'lender').length,
      party: profiles.filter((p) => p.type === 'party').length,
    };
  }, [profiles]);

  if (profiles.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-12 text-center space-y-4">
        <div className="w-12 h-12 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 mx-auto flex items-center justify-center text-emerald-600 dark:text-emerald-400">
          <Contact className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-lg mx-auto">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Linked Profiles Directory is Ready
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            As soon as you add a Staff Member, Customer invoice, Supplier purchase, Loan, or Day Book entry, RSS Account Ledger automatically links their ID, position, salary, loans, balances, total paid, cheques, and full transaction history here.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <button
            onClick={() => onOpenAddModal('salary')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md whitespace-nowrap"
          >
            + Add Staff / Salary
          </button>
          <button
            onClick={() => onOpenAddModal('sales')}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md whitespace-nowrap"
          >
            + Add Customer Sale
          </button>
          <button
            onClick={() => onOpenAddModal('purchases')}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md whitespace-nowrap"
          >
            + Add Supplier Purchase
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Type Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Contact className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Auto-Linked Entity Profiles (Staff · Customers · Suppliers · Parties)
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Select any Staff member, Customer, Supplier, or Lender to inspect their complete auto-linked ID, position, salary, loans, balances, total paid, and Day Book ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'staff', label: `Staff (${counts.staff})` },
              { id: 'customer', label: `Customers (${counts.customer})` },
              { id: 'supplier', label: `Suppliers (${counts.supplier})` },
              { id: 'lender', label: `Lenders (${counts.lender})` },
              { id: 'party', label: `Others (${counts.party})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                typeFilter === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Searchable Entity Selector List */}
        <aside className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="p-3 border-b border-slate-200 dark:border-slate-800">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Select staff (e.g. Riyaz), customer, supplier..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="max-h-[640px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {filteredProfiles.map((p) => {
              const isSelected = activeProfile?.key === p.key;
              const meta = TYPE_META[p.type];
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => onSelectProfileKey(p.key)}
                  className={`w-full text-left px-3.5 py-3 transition-colors flex items-start justify-between gap-3 ${
                    isSelected
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {p.type === 'customer' && (
                      <img
                        src={p.profileImageUrl || DEFAULT_APP_LOGO_URL}
                        alt={p.displayName}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = DEFAULT_APP_LOGO_URL;
                        }}
                        className="w-9 h-7 rounded object-contain bg-white border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-slate-900 dark:text-slate-100 truncate">
                          {p.displayName}
                        </span>
                        {p.codeOrId && (
                          <span className="font-mono text-[10px] text-slate-500">
                            {p.codeOrId}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {p.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${meta.color}`}>
                      {meta.short}
                    </span>
                    <div className="font-mono tabular-nums text-[11px] font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                      {p.type === 'staff'
                        ? p.loanBalance > 0
                          ? `Loan: ${formatCurrency(p.loanBalance, currency)}`
                          : `Paid: ${formatCurrency(p.totalPaid, currency)}`
                        : p.outstandingBalance > 0
                        ? `Due: ${formatCurrency(p.outstandingBalance, currency)}`
                        : formatCurrency(p.totalPaid, currency)}
                    </div>
                  </div>
                </button>
              );
            })}
            {filteredProfiles.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-400">
                No matching staff, customer, supplier, or party found.
              </div>
            )}
          </div>
        </aside>

        {/* Right: Complete Auto-Linked Detail Dossier */}
        <div className="lg:col-span-8 space-y-4">
          {activeProfile ? (
            <>
              {/* Entity Identity Banner */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-[11px] font-bold uppercase tracking-wider ${TYPE_META[activeProfile.type].color}`}>
                        {TYPE_META[activeProfile.type].short} Profile
                      </span>
                      {activeProfile.codeOrId && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                            ID: {activeProfile.codeOrId}
                          </span>
                        </>
                      )}
                      {activeProfile.dailyRate !== undefined && activeProfile.dailyRate > 0 && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(activeProfile.dailyRate, currency)} / day
                          </span>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {activeProfile.type === 'customer' && (
                        <img
                          src={activeProfile.profileImageUrl || DEFAULT_APP_LOGO_URL}
                          alt={activeProfile.displayName}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = DEFAULT_APP_LOGO_URL;
                          }}
                          className="w-12 h-9 rounded-lg object-contain bg-white border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
                        />
                      )}
                      <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        {activeProfile.displayName}
                      </h2>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activeProfile.subtitle}
                      {activeProfile.defaultPaymentMode
                        ? ` · Default Mode: ${activeProfile.defaultPaymentMode}`
                        : ''}
                      {' · '}
                      {activeProfile.totalTransactionsCount} linked records across workbook
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {activeProfile.type === 'staff' && activeProfile.codeOrId && (
                      <>
                        <button
                          type="button"
                          onClick={() => onQuickAddSalary(activeProfile.codeOrId!)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Log Salary</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickNavigate('staff_loans')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md whitespace-nowrap"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>Staff Loans</span>
                        </button>
                      </>
                    )}
                    {activeProfile.type === 'customer' && (
                      <button
                        type="button"
                        onClick={() => onOpenAddModal('sales')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>New Invoice</span>
                      </button>
                    )}
                    {activeProfile.type === 'supplier' && (
                      <button
                        type="button"
                        onClick={() => onOpenAddModal('purchases')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>New Purchase</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onPrintEntityStatement({
                          profile: activeProfile,
                          asOfDate: new Date().toISOString().slice(0, 10),
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5 text-slate-500" />
                      <span>Print A4 Statement</span>
                    </button>
                  </div>
                </div>

                {/* Auto-Linked Financial KPI Cards */}
                {activeProfile.type === 'staff' && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">Total Salary Paid</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(activeProfile.totalPaid, currency)}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-0.5 tabular-nums">
                        {activeProfile.totalDaysWorked} days worked
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">Pending Salary</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-amber-600 dark:text-amber-400">
                        {formatCurrency(activeProfile.outstandingBalance, currency)}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-0.5 tabular-nums">
                        Earned: {formatCurrency(activeProfile.totalBilledOrEarned, currency)}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">Staff Loan Balance</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-rose-600 dark:text-rose-400">
                        {formatCurrency(activeProfile.loanBalance, currency)}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-0.5 tabular-nums">
                        Issued: {formatCurrency(activeProfile.loanIssued, currency)}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">Loan Repaid / Deducted</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-blue-700 dark:text-blue-400">
                        {formatCurrency(activeProfile.loanRepaid, currency)}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-0.5 tabular-nums">
                        Adv Ded: {formatCurrency(activeProfile.totalAdvanceDeductions, currency)}
                      </span>
                    </div>
                  </div>
                )}

                {activeProfile.type === 'customer' && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">Total Sales Billed</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-slate-900 dark:text-slate-100">
                        {formatCurrency(activeProfile.totalBilledOrEarned, currency)}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">
                        {activeProfile.salesRecords.length} invoices
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">Total Paid / Collected</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(activeProfile.totalPaid, currency)}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">Receivable Balance Due</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-amber-600 dark:text-amber-400">
                        {formatCurrency(activeProfile.outstandingBalance, currency)}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">Pending Cheques</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-blue-700 dark:text-blue-400">
                        {formatCurrency(activeProfile.pendingChequesAmount, currency)}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">
                        {activeProfile.pendingChequesCount} uncleared
                      </span>
                    </div>
                  </div>
                )}

                {activeProfile.type === 'supplier' && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">Total Purchased</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-slate-900 dark:text-slate-100">
                        {formatCurrency(activeProfile.totalBilledOrEarned, currency)}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">
                        {activeProfile.purchaseRecords.length} bills
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">Total Paid</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(activeProfile.totalPaid, currency)}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">Payable Balance Due</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-rose-600 dark:text-rose-400">
                        {formatCurrency(activeProfile.outstandingBalance, currency)}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">Day Book Outflow</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-slate-800 dark:text-slate-200">
                        {formatCurrency(activeProfile.dayBookOutflow, currency)}
                      </span>
                    </div>
                  </div>
                )}

                {(activeProfile.type === 'lender' || activeProfile.type === 'party') && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">
                        {activeProfile.type === 'lender' ? 'Sanctioned Principal' : 'Total Inflow'}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-sm text-slate-900 dark:text-slate-100">
                        {formatCurrency(activeProfile.totalBilledOrEarned, currency)}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">
                        {activeProfile.type === 'lender' ? 'Total Repaid' : 'Total Outflow'}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-sm text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(activeProfile.totalPaid, currency)}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                      <span className="text-[11px] text-slate-500 block">
                        {activeProfile.type === 'lender' ? 'Remaining Principal' : 'Net Balance'}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-sm text-rose-600 dark:text-rose-400">
                        {formatCurrency(activeProfile.outstandingBalance, currency)}
                      </span>
                    </div>
                  </div>
                )}
              </section>

              {/* Linked Staff Salary Ledger */}
              {activeProfile.salaryRecords.length > 0 && (
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-emerald-600" />
                      Linked Salary Payouts ({activeProfile.salaryRecords.length})
                    </span>
                    <button
                      onClick={() => onQuickNavigate('salary')}
                      className="text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Salary Sheet</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="py-2 px-3">Period</th>
                          <th className="py-2 px-3 text-right">Days</th>
                          <th className="py-2 px-3 text-right">Earned</th>
                          <th className="py-2 px-3 text-right">Bonus</th>
                          <th className="py-2 px-3 text-right">Adv Ded</th>
                          <th className="py-2 px-3 text-right">Loan Ded</th>
                          <th className="py-2 px-3 text-right">Net Payable</th>
                          <th className="py-2 px-3 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                        {activeProfile.salaryRecords.map((s) => (
                          <tr key={s.id}>
                            <td className="py-2 px-3">{s.monthYear}</td>
                            <td className="py-2 px-3 text-right">{s.attendanceDays}</td>
                            <td className="py-2 px-3 text-right">{formatCurrency(s.baseSalary, currency)}</td>
                            <td className="py-2 px-3 text-right text-emerald-600">
                              +{formatCurrency(s.overtimeBonus, currency)}
                            </td>
                            <td className="py-2 px-3 text-right text-rose-600">
                              -{formatCurrency(s.advanceDeductions, currency)}
                            </td>
                            <td className="py-2 px-3 text-right text-amber-600">
                              -{formatCurrency(s.loanDeductions || 0, currency)}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-slate-900 dark:text-slate-100">
                              {formatCurrency(s.netPayable, currency)}
                            </td>
                            <td className="py-2 px-3 text-center font-sans font-semibold">
                              <span
                                className={
                                  s.paymentStatus === 'Paid' ? 'text-emerald-600' : 'text-rose-600'
                                }
                              >
                                {s.paymentStatus}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Linked Staff Loans */}
              {activeProfile.staffLoanRecords.length > 0 && (
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5 text-rose-600" />
                      Linked Staff Loans ({activeProfile.staffLoanRecords.length})
                    </span>
                    <button
                      onClick={() => onQuickNavigate('staff_loans')}
                      className="text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Staff Loans</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="py-2 px-3">Loan ID</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Notes</th>
                          <th className="py-2 px-3 text-right">Loan Amount</th>
                          <th className="py-2 px-3 text-right">Repaid</th>
                          <th className="py-2 px-3 text-right">Balance</th>
                          <th className="py-2 px-3 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                        {activeProfile.staffLoanRecords.map((l) => (
                          <tr key={l.id}>
                            <td className="py-2 px-3 font-semibold">{l.loanId}</td>
                            <td className="py-2 px-3">{formatDate(l.date)}</td>
                            <td className="py-2 px-3 font-sans">{l.notes}</td>
                            <td className="py-2 px-3 text-right">{formatCurrency(l.loanAmount, currency)}</td>
                            <td className="py-2 px-3 text-right text-emerald-600">
                              {formatCurrency(l.totalRepaid, currency)}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-rose-600">
                              {formatCurrency(l.balanceRemaining, currency)}
                            </td>
                            <td className="py-2 px-3 text-center font-sans font-semibold">
                              {l.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Linked Sales Invoices */}
              {activeProfile.salesRecords.length > 0 && (
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <ShoppingCart className="w-3.5 h-3.5 text-blue-600" />
                      Linked Sales Invoices ({activeProfile.salesRecords.length})
                    </span>
                    <button
                      onClick={() => onQuickNavigate('sales')}
                      className="text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Sales</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="py-2 px-3">Invoice #</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Items</th>
                          <th className="py-2 px-3 text-right">Total</th>
                          <th className="py-2 px-3 text-right">Paid</th>
                          <th className="py-2 px-3 text-right">Balance Due</th>
                          <th className="py-2 px-3 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                        {activeProfile.salesRecords.map((s) => (
                          <tr key={s.id}>
                            <td className="py-2 px-3 font-semibold">{s.invoiceNo}</td>
                            <td className="py-2 px-3">{formatDate(s.date)}</td>
                            <td className="py-2 px-3 font-sans truncate max-w-xs">{s.itemsDescription}</td>
                            <td className="py-2 px-3 text-right">{formatCurrency(s.totalAmount, currency)}</td>
                            <td className="py-2 px-3 text-right text-emerald-600">
                              {formatCurrency(s.amountPaid, currency)}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-amber-600">
                              {formatCurrency(s.balanceDue, currency)}
                            </td>
                            <td className="py-2 px-3 text-center font-sans font-semibold">
                              {s.paymentStatus}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Linked Supplier Purchases */}
              {activeProfile.purchaseRecords.length > 0 && (
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5 text-amber-600" />
                      Linked Purchase Bills ({activeProfile.purchaseRecords.length})
                    </span>
                    <button
                      onClick={() => onQuickNavigate('purchases')}
                      className="text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Purchases</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="py-2 px-3">Bill #</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Stock / Goods</th>
                          <th className="py-2 px-3 text-right">Bill Total</th>
                          <th className="py-2 px-3 text-right">Paid</th>
                          <th className="py-2 px-3 text-right">Payable Due</th>
                          <th className="py-2 px-3 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                        {activeProfile.purchaseRecords.map((b) => (
                          <tr key={b.id}>
                            <td className="py-2 px-3 font-semibold">{b.billNo}</td>
                            <td className="py-2 px-3">{formatDate(b.date)}</td>
                            <td className="py-2 px-3 font-sans truncate max-w-xs">{b.itemsDescription}</td>
                            <td className="py-2 px-3 text-right">{formatCurrency(b.totalAmount, currency)}</td>
                            <td className="py-2 px-3 text-right text-emerald-600">
                              {formatCurrency(b.amountPaid, currency)}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-rose-600">
                              {formatCurrency(b.balanceDue, currency)}
                            </td>
                            <td className="py-2 px-3 text-center font-sans font-semibold">
                              {b.paymentStatus}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Linked Day Book Vouchers */}
              {activeProfile.dayBookRecords.length > 0 && (
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                      Linked Day Book Vouchers ({activeProfile.dayBookRecords.length})
                    </span>
                    <button
                      onClick={() => onQuickNavigate('daybook')}
                      className="text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Day Book</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Voucher</th>
                          <th className="py-2 px-3">Particulars</th>
                          <th className="py-2 px-3 text-right">Cash In</th>
                          <th className="py-2 px-3 text-right">Cash Out</th>
                          <th className="py-2 px-3 text-right">Bank In</th>
                          <th className="py-2 px-3 text-right">Bank Out</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                        {activeProfile.dayBookRecords.map((d) => (
                          <tr key={d.id}>
                            <td className="py-2 px-3 whitespace-nowrap">{formatDate(d.date)}</td>
                            <td className="py-2 px-3 font-semibold whitespace-nowrap">{d.voucherNo}</td>
                            <td className="py-2 px-3 font-sans truncate max-w-xs">{d.particulars}</td>
                            <td className="py-2 px-3 text-right text-emerald-600">
                              {d.cashIn > 0 ? formatCurrency(d.cashIn, currency) : '—'}
                            </td>
                            <td className="py-2 px-3 text-right text-rose-600">
                              {d.cashOut > 0 ? formatCurrency(d.cashOut, currency) : '—'}
                            </td>
                            <td className="py-2 px-3 text-right text-emerald-600">
                              {d.bankIn > 0 ? formatCurrency(d.bankIn, currency) : '—'}
                            </td>
                            <td className="py-2 px-3 text-right text-rose-600">
                              {d.bankOut > 0 ? formatCurrency(d.bankOut, currency) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Linked Cheques & Activity Audit Trail */}
              {activeProfile.chequeRecords.length > 0 && (
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <FileCheck2 className="w-3.5 h-3.5 text-blue-600" />
                    Linked Cheques ({activeProfile.chequeRecords.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="py-2 px-3">Cheque #</th>
                          <th className="py-2 px-3">Bank</th>
                          <th className="py-2 px-3">Type</th>
                          <th className="py-2 px-3">Due Date</th>
                          <th className="py-2 px-3 text-right">Amount</th>
                          <th className="py-2 px-3 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                        {activeProfile.chequeRecords.map((c) => (
                          <tr key={c.id}>
                            <td className="py-2 px-3 font-semibold">{c.chequeNo}</td>
                            <td className="py-2 px-3 font-sans">{c.bankName}</td>
                            <td className="py-2 px-3 font-sans">{c.type}</td>
                            <td className="py-2 px-3">{formatDate(c.dueDate)}</td>
                            <td className="py-2 px-3 text-right font-bold">{formatCurrency(c.amount, currency)}</td>
                            <td className="py-2 px-3 text-center font-sans font-semibold">{c.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {activeProfile.historyRecords.length > 0 && (
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-slate-500" />
                    Audit Trail for {activeProfile.displayName} ({activeProfile.historyRecords.length})
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {activeProfile.historyRecords.slice(0, 10).map((h) => (
                      <div key={h.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] text-slate-500 mr-2">{h.timestamp}</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{h.details}</span>
                        </div>
                        <span className="text-[11px] text-slate-500 font-medium whitespace-nowrap">
                          By: {h.user}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center text-xs text-slate-400">
              Select a profile on the left to inspect all linked details.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
