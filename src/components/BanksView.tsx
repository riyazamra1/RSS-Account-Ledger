import React, { useMemo, useState } from 'react';
import { BankMaster, DayBookEntry, SRI_LANKA_BANKS } from '../types';
import { Landmark, Plus, Search, Edit2, Trash2, X, Building2, Check, CreditCard } from 'lucide-react';

interface BanksViewProps {
  banks: BankMaster[];
  dayBook: DayBookEntry[];
  onAddBank: (bank: Omit<BankMaster, 'id'>) => void;
  onUpdateBank: (bank: BankMaster) => void;
  onDeleteBank: (id: string) => void;
  currency: string;
  canEditOpeningBalance: boolean;
}

export const BanksView: React.FC<BanksViewProps> = ({
  banks,
  dayBook,
  onAddBank,
  onUpdateBank,
  onDeleteBank,
  currency,
  canEditOpeningBalance,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBankFilter, setSelectedBankFilter] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBank, setEditingBank] = useState<BankMaster | null>(null);
  const [selectedBankId, setSelectedBankId] = useState<string | null>(null);
  const selectedBank = useMemo(() => banks.find((bank) => bank.id === selectedBankId) || null, [banks, selectedBankId]);
  const selectedBankTransactions = useMemo(
    () => selectedBank
      ? dayBook.filter((entry) => entry.bankAccountId === selectedBank.id).slice()
          .sort((a, b) => a.date.localeCompare(b.date) || a.voucherNo.localeCompare(b.voucherNo))
      : [],
    [dayBook, selectedBank]
  );
  // Form state
  const [accountName, setAccountName] = useState('');
  const [bankName, setBankName] = useState<string>(SRI_LANKA_BANKS[0]);
  const [accountNumber, setAccountNumber] = useState('');
  const [branch, setBranch] = useState('');
  const [accountType, setAccountType] = useState<'Current' | 'Savings' | 'Fixed Deposit' | 'Overdraft'>('Current');
  const [openingBalance, setOpeningBalance] = useState<number>(0);
  const [includeInMainBalance, setIncludeInMainBalance] = useState(true);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const filteredBanks = banks.filter((b) => {
    const matchesSearch =
      b.accountName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.bankName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.accountNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.branch.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesBank = selectedBankFilter === 'all' || b.bankName === selectedBankFilter;
    return matchesSearch && matchesBank;
  });

  const getCurrentBankBalance = (bank: BankMaster) =>
    (Number(bank.openingBalance) || 0) + dayBook
      .filter((entry) => entry.bankAccountId === bank.id)
      .reduce((balance, entry) => balance + (Number(entry.bankIn) || 0) - (Number(entry.bankOut) || 0), 0);

  const includedBankIds = new Set(banks.filter((bank) => bank.includeInMainBalance !== false).map((bank) => bank.id));
  const includedBankTransactions = dayBook.filter((entry) => !entry.bankAccountId || includedBankIds.has(entry.bankAccountId));
  const totalBankBalance = banks.filter((bank) => bank.includeInMainBalance !== false)
    .reduce((total, bank) => total + (Number(bank.openingBalance) || 0), 0)
    + includedBankTransactions.reduce((total, entry) => total + (Number(entry.bankIn) || 0) - (Number(entry.bankOut) || 0), 0);

  const handleOpenAdd = () => {
    setEditingBank(null);
    setAccountName('');
    setBankName(SRI_LANKA_BANKS[0]);
    setAccountNumber('');
    setBranch('');
    setAccountType('Current');
    setOpeningBalance(0);
    setIncludeInMainBalance(true);
    setNotes('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (b: BankMaster) => {
    setEditingBank(b);
    setAccountName(b.accountName);
    setBankName(b.bankName);
    setAccountNumber(b.accountNumber);
    setBranch(b.branch);
    setAccountType(b.accountType);
    setOpeningBalance(b.openingBalance);
    setIncludeInMainBalance(b.includeInMainBalance !== false);
    setNotes(b.notes || '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountName.trim() || !accountNumber.trim()) {
      setFormError('Account Name and Account Number are required.');
      return;
    }
    if (!/^\d+$/.test(accountNumber.trim())) {
      setFormError('Account Number must contain numbers only.');
      return;
    }

    if (editingBank) {
      onUpdateBank({
        ...editingBank,
        accountName: accountName.trim(),
        bankName,
        accountNumber: accountNumber.trim(),
        branch: branch.trim(),
        accountType,
        openingBalance: canEditOpeningBalance ? (Number(openingBalance) || 0) : editingBank.openingBalance,
        includeInMainBalance,
        notes: notes.trim(),
      });
    } else {
      onAddBank({
        accountName: accountName.trim(),
        bankName,
        accountNumber: accountNumber.trim(),
        branch: branch.trim(),
        accountType,
        openingBalance: canEditOpeningBalance ? (Number(openingBalance) || 0) : 0,
        includeInMainBalance,
        notes: notes.trim(),
      });
    }
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Summary */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center text-blue-600 dark:text-blue-400">
            <Landmark className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Bank Accounts & Local Banks Directory
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Manage corporate bank accounts across Sri Lanka financial institutions.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-right">
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">Included in Dashboard Total</span>
            <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {currency} {totalBankBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Bank Account</span>
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search accounts, bank name, branch..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={selectedBankFilter}
            onChange={(e) => setSelectedBankFilter(e.target.value)}
            className="w-full sm:w-64 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">All Sri Lanka Banks ({SRI_LANKA_BANKS.length})</option>
            {SRI_LANKA_BANKS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Banks Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                <th className="py-3 px-4">Account Name</th>
                <th className="py-3 px-4">Bank Institution</th>
                <th className="py-3 px-4">Account Number</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4 text-right">Current Balance</th>
                <th className="py-3 px-4 text-center">Dashboard Total</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filteredBanks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    <Building2 className="w-10 h-10 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                    No bank accounts found. Click "Add Bank Account" to register a corporate account.
                  </td>
                </tr>
              ) : (
                filteredBanks.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                      <button type="button" onClick={() => setSelectedBankId(selectedBankId === b.id ? null : b.id)} className="text-left hover:text-blue-600 dark:hover:text-blue-400 hover:underline" title="View transactions for this bank account">
                        {b.accountName}
                      </button>
                      {b.notes && (
                        <span className="block text-xs font-normal text-slate-500 dark:text-slate-400 truncate max-w-xs">
                          {b.notes}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300 font-medium">
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 rounded-md text-xs font-semibold">
                        <Landmark className="w-3.5 h-3.5" />
                        {b.bankName}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-800 dark:text-slate-200">
                      {b.accountNumber}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                      {b.branch || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {b.accountType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-slate-100">
                      {currency} {getCurrentBankBalance(b).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <input type="checkbox" checked={b.includeInMainBalance !== false} onChange={(e) => onUpdateBank({ ...b, includeInMainBalance: e.target.checked })} />
                        {b.includeInMainBalance === false ? 'Excluded' : 'Included'}
                      </label>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(b)}
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-lg transition-colors"
                          title="Edit Bank Account"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteBank(b.id)}
                          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors"
                          title="Delete Bank Account"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedBank && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100">{selectedBank.bankName} — {selectedBank.accountName}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Account {selectedBank.accountNumber} · {selectedBank.accountType}</p>
            </div>
            <button type="button" onClick={() => setSelectedBankId(null)} className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100" aria-label="Close bank transactions"><X className="w-4 h-4" /></button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Voucher</th><th className="px-4 py-3">Particulars</th><th className="px-4 py-3">Party</th><th className="px-4 py-3 text-right">Bank In</th><th className="px-4 py-3 text-right">Bank Out</th><th className="px-4 py-3 text-right">Balance</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                <tr className="bg-slate-50/70 dark:bg-slate-800/40">
                  <td className="px-4 py-3">—</td><td className="px-4 py-3 font-mono">OPENING</td><td className="px-4 py-3">Opening balance</td><td className="px-4 py-3">—</td><td className="px-4 py-3 text-right">—</td><td className="px-4 py-3 text-right">—</td>
                  <td className="px-4 py-3 text-right font-mono">{currency} {Number(selectedBank.openingBalance || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                {selectedBankTransactions.map((entry, index) => {
                  const balance = selectedBank.openingBalance + selectedBankTransactions.slice(0, index + 1)
                    .reduce((sum, item) => sum + (Number(item.bankIn) || 0) - (Number(item.bankOut) || 0), 0);
                  return (
                    <tr key={entry.id}>
                      <td className="px-4 py-3 whitespace-nowrap">{entry.date}</td><td className="px-4 py-3 font-mono">{entry.voucherNo}</td><td className="px-4 py-3">{entry.particulars}</td><td className="px-4 py-3">{entry.partyName}</td>
                      <td className="px-4 py-3 text-right font-mono text-emerald-600">{Number(entry.bankIn) > 0 ? Number(entry.bankIn).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}</td>
                      <td className="px-4 py-3 text-right font-mono text-rose-600">{Number(entry.bankOut) > 0 ? Number(entry.bankOut).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold">{currency} {balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                  );
                })}
                {selectedBankTransactions.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No daybook transactions are linked to this bank account yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add / Edit Bank Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80">
              <div className="flex items-center gap-2">
                <Landmark className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {editingBank ? 'Edit Bank Account' : 'Add New Bank Account'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 text-xs font-semibold text-rose-700 bg-rose-50 dark:bg-rose-950/60 rounded-lg border border-rose-200 dark:border-rose-800">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Account Name / Description *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Main Operating Account"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Bank Institution (Sri Lanka) *
                  </label>
                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  >
                    {SRI_LANKA_BANKS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Account Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 0012345678"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Branch Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Colombo Fort Branch"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Account Type
                  </label>
                  <select
                    value={accountType}
                    onChange={(e: any) => setAccountType(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="Current">Current Account</option>
                    <option value="Savings">Savings Account</option>
                    <option value="Fixed Deposit">Fixed Deposit</option>
                    <option value="Overdraft">Overdraft Account</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Opening Balance ({currency})
                  </label>
                  {canEditOpeningBalance ? (
                    <input
                      type="number"
                      step="any"
                      value={openingBalance === 0 ? '' : openingBalance}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setOpeningBalance(e.target.value === '' ? 0 : parseFloat(e.target.value))}
                      placeholder="0.00"
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 font-mono focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    />
                  ) : (
                    <div className="w-full px-3 py-2 text-sm bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-mono">
                      {currency} {(Number(editingBank?.openingBalance ?? 0)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      <span className="block text-[10px] text-slate-500">Only Admin can change this value</span>
                    </div>
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input type="checkbox" checked={includeInMainBalance} onChange={(e) => setIncludeInMainBalance(e.target.checked)} />
                Include this account balance in the Dashboard total
              </label>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Notes / Remarks
                </label>
                <textarea
                  rows={2}
                  placeholder="Optional notes regarding signatories, interest rates, etc."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors"
                >
                  {editingBank ? 'Save Changes' : 'Add Bank Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
