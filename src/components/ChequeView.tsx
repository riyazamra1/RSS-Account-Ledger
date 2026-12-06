import React, { useState, useMemo, useEffect } from 'react';
import {
  ChequeEntry,
  SRI_LANKA_BANKS,
  BankMaster,
  CustomerMaster,
  SupplierMaster,
  SalesEntry,
  PurchaseEntry,
} from '../types';
import { EntityType } from '../utils/entityLinkUtils';
import { formatCurrency, formatDate } from '../utils/formatters';
import { matchesCheque } from '../utils/searchUtils';

const getNextChequeNumber = (entries: ChequeEntry[]) => {
  const highest = entries.reduce((max, entry) => {
    const match = String(entry.chequeNo || '').trim().match(/^CHQ-?(\d+)$/i);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 999);
  return `CHQ-${highest + 1}`;
};
import {
  Plus,
  Search,
  Trash2,
  Edit2,
  Landmark,
  ExternalLink,
} from 'lucide-react';

interface ChequeViewProps {
  cheques: ChequeEntry[];
  banks?: BankMaster[];
  customers?: CustomerMaster[];
  suppliers?: SupplierMaster[];
  sales?: SalesEntry[];
  purchases?: PurchaseEntry[];
  onAddCheque: () => void;
  onQuickAddCheque?: (entry: ChequeEntry) => void;
  onEditCheque?: (entry: ChequeEntry) => void;
  onUpdateCheque?: (entry: ChequeEntry) => void;
  onDeleteCheque: (id: string) => void;
  onUpdateStatus: (id: string, status: 'Cleared' | 'Bounced' | 'Pending') => void;
  onSelectEntity?: (nameOrId: string, type?: EntityType) => void;
  currency: string;
  chequeNumberPrefix?: string;
  globalSearch?: string;
}

export const ChequeView: React.FC<ChequeViewProps> = ({
  cheques,
  banks = [],
  customers = [],
  suppliers = [],
  sales = [],
  purchases = [],
  onAddCheque,
  onQuickAddCheque,
  onEditCheque,
  onUpdateCheque,
  onDeleteCheque,
  onUpdateStatus,
  onSelectEntity,
  currency,
  chequeNumberPrefix = 'CHQ-',
  globalSearch = '',
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'Received' | 'Issued'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Pending' | 'Cleared' | 'Bounced'>('all');
  const [bankFilter, setBankFilter] = useState<string>('all');

  const todayStr = new Date().toISOString().slice(0, 10);

  // Combine Sri Lanka Banks + user-configured BankMaster accounts
  const bankOptions = useMemo(() => {
    const set = new Set<string>(SRI_LANKA_BANKS);
    banks.forEach((b) => {
      if (b.bankName) set.add(b.bankName);
      if (b.accountName && b.bankName) set.add(`${b.bankName} (${b.accountName})`);
    });
    return Array.from(set);
  }, [banks]);

  // Quick Entry State inside Cheque Register Sheet
  const [qChequeNo, setQChequeNo] = useState(() => getNextChequeNumber(cheques));
  useEffect(() => {
    setQChequeNo(getNextChequeNumber(cheques));
  }, [cheques]);
  const [qBankName, setQBankName] = useState<string>(SRI_LANKA_BANKS[0]);
  const [qBankAccountId, setQBankAccountId] = useState(banks[0]?.id || '');
  const [qBranch, setQBranch] = useState('');
  const [qType, setQType] = useState<'Received' | 'Issued'>('Received');
  const [qPartyName, setQPartyName] = useState('');
  const [qPartyType, setQPartyType] = useState<'Party' | 'Own Account'>('Party');
  const [qCustomPartyMode, setQCustomPartyMode] = useState(false);
  const [qIssueDate, setQIssueDate] = useState(todayStr);
  const [qDueDate, setQDueDate] = useState(todayStr);
  const [qAmount, setQAmount] = useState<number>(0);
  const [qNotes, setQNotes] = useState('');

  useEffect(() => {
    if (banks.length > 0 && !banks.some((bank) => bank.id === qBankAccountId)) setQBankAccountId(banks[0].id);
    if (banks.length === 0) setQBankAccountId('');
  }, [banks, qBankAccountId]);

  // Separate Customer List & Supplier List so Flow Type strictly switches between them
  const customerOptions = useMemo(() => {
    const map = new Map<string, { name: string; code?: string }>();
    customers.forEach((c) => {
      if (c.name?.trim()) {
        map.set(c.name.trim().toLowerCase(), {
          name: c.name.trim(),
          code: c.customerId,
        });
      }
    });
    sales.forEach((s) => {
      if (s.customerName?.trim()) {
        const key = s.customerName.trim().toLowerCase();
        if (!map.has(key)) {
          map.set(key, { name: s.customerName.trim() });
        }
      }
    });
    cheques.forEach((c) => {
      if (c.type === 'Received' && c.partyName?.trim()) {
        const key = c.partyName.trim().toLowerCase();
        if (!map.has(key)) {
          map.set(key, { name: c.partyName.trim() });
        }
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [customers, sales, cheques]);

  const supplierOptions = useMemo(() => {
    const map = new Map<string, { name: string; code?: string }>();
    suppliers.forEach((s) => {
      if (s.name?.trim()) {
        map.set(s.name.trim().toLowerCase(), {
          name: s.name.trim(),
          code: s.supplierId,
        });
      }
    });
    purchases.forEach((p) => {
      if (p.supplierName?.trim()) {
        const key = p.supplierName.trim().toLowerCase();
        if (!map.has(key)) {
          map.set(key, { name: p.supplierName.trim() });
        }
      }
    });
    cheques.forEach((c) => {
      if (c.type === 'Issued' && c.partyName?.trim()) {
        const key = c.partyName.trim().toLowerCase();
        if (!map.has(key)) {
          map.set(key, { name: c.partyName.trim() });
        }
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [suppliers, purchases, cheques]);

  const partyOptionsForQuick = qType === 'Received' ? customerOptions : supplierOptions;

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onQuickAddCheque) {
      onAddCheque();
      return;
    }
    const amt = Number(qAmount) || 0;
    if (amt <= 0) return;
    if (banks.length > 0 && !qBankAccountId) { window.alert('Select the company bank account that will receive or pay this cheque when cleared.'); return; }
    onQuickAddCheque({
      id: `chq-${Date.now()}`,
      chequeNo: qChequeNo.trim() || getNextChequeNumber(cheques),
      bankName: qBankName || SRI_LANKA_BANKS[0],
      branch: qBranch.trim(),
      ...(qBankAccountId ? { bankAccountId: qBankAccountId } : {}),
      partyName: qPartyType === 'Own Account' ? 'Own Account' : qPartyName.trim() || (qType === 'Received' ? 'Customer' : 'Supplier'),
      partyType: qPartyType,
      type: qType,
      issueDate: qIssueDate || todayStr,
      dueDate: qDueDate || todayStr,
      amount: amt,
      status: 'Pending',
      notes: qNotes.trim(),
    });
    setQChequeNo(getNextChequeNumber([...cheques, { chequeNo: qChequeNo.trim() || getNextChequeNumber(cheques) } as ChequeEntry]));
    setQAmount(0);
    setQPartyName('');
    setQPartyType('Party');
    setQNotes('');
  };

  const filteredCheques = useMemo(() => {
    return cheques.filter((c) => {
      const matchesGlobal = matchesCheque(c, globalSearch);
      const matchesSearch = matchesCheque(c, searchTerm);
      const matchesType = typeFilter === 'all' || c.type === typeFilter;
      const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
      const matchesBank = bankFilter === 'all' || c.bankName === bankFilter;
      return matchesGlobal && matchesSearch && matchesType && matchesStatus && matchesBank;
    });
  }, [cheques, globalSearch, searchTerm, typeFilter, statusFilter, bankFilter]);

  const totalReceivedPending = cheques
    .filter((c) => c.type === 'Received' && c.status === 'Pending')
    .reduce((acc, c) => acc + c.amount, 0);

  const totalIssuedPending = cheques
    .filter((c) => c.type === 'Issued' && c.status === 'Pending')
    .reduce((acc, c) => acc + c.amount, 0);

  const totalCleared = cheques
    .filter((c) => c.status === 'Cleared')
    .reduce((acc, c) => acc + c.amount, 0);

  return (
    <div className="space-y-4">
      {/* Top Filter and Actions Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search cheque #, drawee bank, party..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-900 dark:text-slate-100 placeholder-slate-400"
            />
          </div>

          {/* Drawee Bank Name Filter Dropdown */}
          <select
            value={bankFilter}
            onChange={(e) => setBankFilter(e.target.value)}
            aria-label="Filter by Drawee Bank Name"
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-none max-w-[230px]"
          >
            <option value="all">All Drawee Banks ({bankOptions.length})</option>
            {bankOptions.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          {/* Type Filter */}
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md text-xs">
            {(['all', 'Received', 'Issued'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`px-2.5 py-1 rounded capitalize font-medium transition-colors ${
                  typeFilter === t
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {t === 'all' ? 'All Types' : t === 'Received' ? 'Received (In)' : 'Issued (Out)'}
              </button>
            ))}
          </div>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="Pending">Pending Clearance</option>
            <option value="Cleared">Cleared</option>
            <option value="Bounced">Bounced / Rejected</option>
          </select>
        </div>

        <button
          onClick={onAddCheque}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors shadow-2xs whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Record New Cheque</span>
        </button>
      </div>

      {/* Inline Quick Cheque Register Entry with Drawee Bank Name Bank List */}
      {onQuickAddCheque && (
        <form
          onSubmit={handleQuickAddSubmit}
          className="no-print bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 rounded-lg p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Landmark className="w-3.5 h-3.5 text-emerald-600" />
              <span className="font-bold text-slate-900 dark:text-slate-100">
                Quick Cheque Register Entry
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-500 dark:text-slate-400">
                Select Drawee Bank Name from Sri Lanka Bank List &amp; record cheque directly
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10 gap-2 text-xs items-end">
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                Cheque #
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={qChequeNo}
                onChange={(e) => {
                  const raw = e.target.value.toUpperCase();
                  const numberPart = raw.replace(/^CHQ-?/, '').replace(/\D/g, '');
                  setQChequeNo(`CHQ-${numberPart}`);
                }}
                className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 mb-0.5">
                Drawee Bank Name (Bank List) *
              </label>
              <select
                value={qBankName}
                onChange={(e) => setQBankName(e.target.value)}
                aria-label="Drawee Bank Name"
                className="w-full px-2.5 py-1.5 font-medium bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-800 rounded-md text-slate-900 dark:text-slate-100"
              >
                {bankOptions.map((bank) => (
                  <option key={bank} value={bank}>
                    {bank}
                  </option>
                ))}
              </select>
            </div>
            {banks.length > 0 && <div className="lg:col-span-2"><label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Company Account (for clearing)</label><select value={qBankAccountId} onChange={(e) => setQBankAccountId(e.target.value)} className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded-md"><option value="">-- Select Company Account --</option>{banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.bankName} — {bank.accountName} ({bank.accountNumber})</option>)}</select></div>}

            <div><label className="block text-[10px] font-semibold mb-0.5">Bank Branch *</label><input required value={qBranch} onChange={(e)=>setQBranch(e.target.value)} className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded-md" /></div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                Cheque Flow Type
              </label>
              <select
                value={qType}
                onChange={(e) => {
                  setQType(e.target.value as 'Received' | 'Issued');
                  setQPartyName('');
                  setQCustomPartyMode(false);
                }}
                className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
              >
                <option value="Received">Received from Customer</option>
                <option value="Issued">Issued to Supplier</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Cheque For</label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                {(['Party', 'Own Account'] as const).map((option) => (
                  <button key={option} type="button" onClick={() => { setQPartyType(option); if (option === 'Own Account') { setQPartyName('Own Account'); setQCustomPartyMode(false); } else { setQPartyName(''); } }}
                    aria-pressed={qPartyType === option}
                    className={`py-1.5 px-2 rounded text-[10px] font-bold transition-colors ${qPartyType === option ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
                    {option}
                  </button>
                ))}
              </div>
            </div>
            {qPartyType === 'Party' && <div className="lg:col-span-2">
              <div className="flex items-center justify-between mb-0.5">
                <label className="block text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                  {qType === 'Received' ? `Party Name · Customer List (${partyOptionsForQuick.length})` : `Party Name · Supplier List (${partyOptionsForQuick.length})`}
                </label>
                <button type="button" onClick={() => setQCustomPartyMode((prev) => !prev)} className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap">
                  {qCustomPartyMode ? 'Use List' : '+ Custom'}
                </button>
              </div>
              {!qCustomPartyMode ? (
                <select required value={qPartyName} onChange={(e) => setQPartyName(e.target.value)} aria-label={qType === 'Received' ? 'Party Name (Customer List)' : 'Party Name (Supplier List)'} className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-800 rounded-md text-slate-900 dark:text-slate-100 font-medium">
                  <option value="">{partyOptionsForQuick.length > 0 ? `-- Select ${qType === 'Received' ? 'Customer' : 'Supplier'} --` : `-- No ${qType === 'Received' ? 'Customers' : 'Suppliers'} Yet (+ Custom) --`}</option>
                  {partyOptionsForQuick.map((item) => <option key={item.name} value={item.name}>{item.code ? `${item.name} (${item.code})` : item.name}</option>)}
                </select>
              ) : (
                <input type="text" required placeholder={qType === 'Received' ? 'Type Customer Name...' : 'Type Supplier Name...'} value={qPartyName} onChange={(e) => setQPartyName(e.target.value)} className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100" />
              )}
            </div>}

            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                Due Date
              </label>
              <input
                type="date"
                value={qDueDate}
                onChange={(e) => setQDueDate(e.target.value)}
                className="w-full px-2 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                min="1"
                step="any"
                required
                placeholder="0.00"
                value={qAmount === 0 ? '' : qAmount}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setQAmount(e.target.value === '' ? 0 : Number(e.target.value))}
                className="w-full px-2.5 py-1.5 font-mono text-right bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <button
                type="submit"
                className="w-full px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-md transition-colors whitespace-nowrap"
              >
                + Add Cheque
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-xs">
        <div>
          <span className="text-slate-400 block text-[11px]">Pending Customer Cheques (To Deposit)</span>
          <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 text-sm">
            +{formatCurrency(totalReceivedPending, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Pending Issued Cheques (To Debit Bank)</span>
          <span className="font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400 text-sm">
            -{formatCurrency(totalIssuedPending, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Total Cleared Bank Transactions</span>
          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 text-sm">
            {formatCurrency(totalCleared, currency)}
          </span>
        </div>
      </div>

      {/* Excel Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="uppercase w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-400 font-mono text-[10px] border-b border-slate-200 dark:border-slate-700 text-center select-none">
                <th className="w-10 py-1 border-r border-slate-200 dark:border-slate-700">#</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Cheque #</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Drawee Bank Name</th>
                <th className="py-1 px-4 border-r border-slate-200 dark:border-slate-700 text-left">Party Name</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Type</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Issue Date</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Due Date</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-slate-50 dark:bg-slate-800 font-bold">Cheque Amount</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-center">Clearance Status</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Clearing Date</th>
                <th className="py-1 px-4 border-r border-slate-200 dark:border-slate-700 text-left">Notes / PO Ref</th>
                <th className="py-1 px-2 text-center no-print">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredCheques.map((c, idx) => {
                const rowBankOptions = bankOptions.includes(c.bankName)
                  ? bankOptions
                  : [c.bankName, ...bankOptions];

                return (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                  >
                    <td className="py-2.5 text-center font-mono text-[11px] text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 border-r border-slate-200 dark:border-slate-700">
                      {idx + 3}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {c.chequeNo}
                    </td>
                    <td className="py-2 px-3 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {onUpdateCheque ? (
                        <select
                          value={c.bankName}
                          onChange={(e) =>
                            onUpdateCheque({
                              ...c,
                              bankName: e.target.value,
                            })
                          }
                          aria-label="Drawee Bank Name"
                          className="px-2 py-1 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                        >
                          {rowBankOptions.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      ) : (
                        c.bankName
                      )}
                    </td>
                    <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {onUpdateCheque ? (
                        <div className="flex items-center gap-1.5">
                          <select
                            value={c.partyName}
                            onChange={(e) =>
                              onUpdateCheque({
                                ...c,
                                partyName: e.target.value,
                              })
                            }
                            aria-label={
                              c.type === 'Received'
                                ? 'Party Name (Customer List)'
                                : 'Party Name (Supplier List)'
                            }
                            className="px-2 py-1 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 max-w-[190px]"
                          >
                            {c.partyName &&
                              !(c.type === 'Received' ? customerOptions : supplierOptions).some(
                                (opt) => opt.name === c.partyName
                              ) && <option value={c.partyName}>{c.partyName}</option>}
                            {(c.type === 'Received' ? customerOptions : supplierOptions).map(
                              (opt) => (
                                <option key={opt.name} value={opt.name}>
                                  {opt.code ? `${opt.name} (${opt.code})` : opt.name}
                                </option>
                              )
                            )}
                          </select>
                          {onSelectEntity && (
                            <button
                              type="button"
                              onClick={() =>
                                onSelectEntity(
                                  c.partyName,
                                  c.type === 'Received' ? 'customer' : 'supplier'
                                )
                              }
                              className="p-1 text-slate-400 hover:text-emerald-600 rounded transition-colors"
                              title="View linked customer/supplier ledger"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ) : onSelectEntity ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectEntity(
                              c.partyName,
                              c.type === 'Received' ? 'customer' : 'supplier'
                            )
                          }
                          className="text-left hover:text-emerald-600 dark:hover:text-emerald-400 hover:underline transition-colors"
                          title="View linked customer/supplier ledger"
                        >
                          {c.partyName}
                        </button>
                      ) : (
                        c.partyName
                      )}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      {onUpdateCheque ? (
                        <select
                          value={c.type}
                          onChange={(e) =>
                            onUpdateCheque({
                              ...c,
                              type: e.target.value as 'Received' | 'Issued',
                            })
                          }
                          aria-label="Cheque Flow Type"
                          className={`px-2 py-1 text-[11px] font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded ${
                            c.type === 'Received'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          <option value="Received">Received (Customer)</option>
                          <option value="Issued">Issued (Supplier)</option>
                        </select>
                      ) : (
                        <span
                          className={`text-[11px] font-medium ${
                            c.type === 'Received'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {c.type === 'Received' ? 'Received (Inflow)' : 'Issued (Outflow)'}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDate(c.issueDate)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                      {formatDate(c.dueDate)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatCurrency(c.amount, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`text-[11px] font-semibold ${
                          c.status === 'Cleared'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : c.status === 'Pending'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {c.clearingDate ? formatDate(c.clearingDate) : '-'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 max-w-xs truncate" title={c.notes}>
                      {c.notes || '-'}
                    </td>
                    <td className="py-2.5 px-2 text-center whitespace-nowrap no-print">
                      <div className="flex items-center justify-center gap-1">
                        {c.status === 'Pending' && (
                          <>
                            <button
                              onClick={() => onUpdateStatus(c.id, 'Cleared')}
                              className="px-1.5 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 rounded hover:bg-emerald-100"
                              title="Mark Cleared"
                            >
                              Clear
                            </button>
                            <button
                              onClick={() => onUpdateStatus(c.id, 'Bounced')}
                              className="px-1.5 py-0.5 text-[10px] font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 rounded hover:bg-rose-100"
                              title="Mark Bounced"
                            >
                              Bounce
                            </button>
                          </>
                        )}
                        {onEditCheque && (
                          <button
                            onClick={() => onEditCheque(c)}
                            className="p-1 text-slate-400 hover:text-blue-600 rounded transition-colors"
                            title="Edit cheque"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => onDeleteCheque(c.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                          title="Delete cheque"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>

            <tfoot>
              <tr className="bg-slate-100 dark:bg-slate-800 font-bold border-t-2 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100">
                <td className="py-2.5 text-center font-mono text-[11px] text-slate-400">∑</td>
                <td colSpan={6} className="py-2.5 px-3">
                  TOTAL VALUE (=SUM(G3:G{filteredCheques.length + 2}))
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 bg-slate-200/50 dark:bg-slate-700/50">
                  {formatCurrency(filteredCheques.reduce((acc, c) => acc + c.amount, 0), currency)}
                </td>
                <td colSpan={4} className="py-2.5 px-3 text-slate-400 font-normal italic">
                  Formula Verified
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
