import React, { useState, useMemo } from 'react';
import { ChequeEntry } from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';
import { matchesCheque } from '../utils/searchUtils';
import {
  Plus,
  Search,
  CheckCircle,
  AlertTriangle,
  Clock,
  Trash2,
  FileCheck2,
  Calendar,
} from 'lucide-react';

interface ChequeViewProps {
  cheques: ChequeEntry[];
  onAddCheque: () => void;
  onDeleteCheque: (id: string) => void;
  onUpdateStatus: (id: string, status: 'Cleared' | 'Bounced' | 'Pending') => void;
  currency: string;
  globalSearch?: string;
}

export const ChequeView: React.FC<ChequeViewProps> = ({
  cheques,
  onAddCheque,
  onDeleteCheque,
  onUpdateStatus,
  currency,
  globalSearch = '',
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'Received' | 'Issued'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Pending' | 'Cleared' | 'Bounced'>('all');

  const filteredCheques = useMemo(() => {
    return cheques.filter((c) => {
      const matchesGlobal = matchesCheque(c, globalSearch);
      const matchesSearch = matchesCheque(c, searchTerm);
      const matchesType = typeFilter === 'all' || c.type === typeFilter;
      const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
      return matchesGlobal && matchesSearch && matchesType && matchesStatus;
    });
  }, [cheques, globalSearch, searchTerm, typeFilter, statusFilter]);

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
          <div className="relative min-w-[220px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search cheque #, bank, party..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-900 dark:text-slate-100 placeholder-slate-400"
            />
          </div>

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
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-400 font-mono text-[10px] border-b border-slate-200 dark:border-slate-700 text-center select-none">
                <th className="w-10 py-1 border-r border-slate-200 dark:border-slate-700">#</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">A: Cheque #</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">B: Bank Name</th>
                <th className="py-1 px-4 border-r border-slate-200 dark:border-slate-700 text-left">C: Party Name</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">D: Type</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">E: Issue Date</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">F: Due Date</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-slate-50 dark:bg-slate-800 font-bold">G: Cheque Amount</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-center">Clearance Status</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Clearing Date</th>
                <th className="py-1 px-4 border-r border-slate-200 dark:border-slate-700 text-left">H: Notes / PO Ref</th>
                <th className="py-1 px-2 text-center no-print">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredCheques.map((c, idx) => (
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
                  <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {c.bankName}
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {c.partyName}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span
                      className={`text-[11px] font-medium ${
                        c.type === 'Received'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {c.type === 'Received' ? 'Received (Inflow)' : 'Issued (Outflow)'}
                    </span>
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
              ))}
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
