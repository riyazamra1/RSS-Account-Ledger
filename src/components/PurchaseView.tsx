import React, { useState, useMemo } from 'react';
import { PurchaseEntry } from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';
import { matchesPurchase } from '../utils/searchUtils';
import { EntityType } from '../utils/entityLinkUtils';
import {
  Plus,
  Search,
  Printer,
  Trash2,
  CheckCircle,
  Clock,
  Package,
  Edit2,
} from 'lucide-react';

interface PurchaseViewProps {
  purchases: PurchaseEntry[];
  onAddPurchase: () => void;
  onEditPurchase?: (entry: PurchaseEntry) => void;
  onDeletePurchase: (id: string) => void;
  onUpdatePayment: (id: string, newPaidAmount: number) => void;
  onPrintPurchaseBill?: (entry: PurchaseEntry) => void;
  currency: string;
  globalSearch?: string;
  onSelectEntity?: (nameOrId: string, type?: EntityType) => void;
}

export const PurchaseView: React.FC<PurchaseViewProps> = ({
  purchases,
  onAddPurchase,
  onEditPurchase,
  onDeletePurchase,
  onUpdatePayment,
  onPrintPurchaseBill,
  currency,
  globalSearch = '',
  onSelectEntity,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Paid' | 'Partial' | 'Unpaid'>('all');

  const filteredPurchases = useMemo(() => {
    return purchases.filter((p) => {
      const matchesGlobal = matchesPurchase(p, globalSearch);
      const matchesSearch = matchesPurchase(p, searchTerm);
      const matchesStatus = statusFilter === 'all' || p.paymentStatus === statusFilter;
      return matchesGlobal && matchesSearch && matchesStatus;
    });
  }, [purchases, globalSearch, searchTerm, statusFilter]);

  const totalPurchases = filteredPurchases.reduce((acc, p) => acc + p.totalAmount, 0);
  const totalPaid = filteredPurchases.reduce((acc, p) => acc + p.amountPaid, 0);
  const totalPayables = filteredPurchases.reduce((acc, p) => acc + p.balanceDue, 0);

  return (
    <div className="space-y-4">
      {/* Top Filter and Actions Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[240px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search bill #, supplier name, category..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-900 dark:text-slate-100 placeholder-slate-400"
            />
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md text-xs">
            {(['all', 'Paid', 'Partial', 'Unpaid'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded capitalize font-medium transition-colors ${
                  statusFilter === st
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {st === 'all' ? 'All Purchases' : st}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={onAddPurchase}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors shadow-2xs whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Supplier Purchase</span>
        </button>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-xs">
        <div>
          <span className="text-slate-400 block text-[11px]">Total Supplier Bills (COGS)</span>
          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 text-sm">
            {formatCurrency(totalPurchases, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Total Supplier Payments Released</span>
          <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 text-sm">
            {formatCurrency(totalPaid, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Accounts Payable (Balance Due)</span>
          <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400 text-sm">
            {formatCurrency(totalPayables, currency)}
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
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Bill / PO #</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Date</th>
                <th className="py-1 px-4 border-r border-slate-200 dark:border-slate-700 text-left">Supplier / Vendor</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Category</th>
                <th className="py-1 px-4 border-r border-slate-200 dark:border-slate-700 text-left">Goods / Description</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">Bill Amount</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-emerald-50/40 dark:bg-emerald-950/20">Amount Paid</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-rose-50/40 dark:bg-rose-950/20 font-bold">Balance Due (=F-G)</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-center">Status</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Due Date</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Payment Mode</th>
                <th className="py-1 px-2 text-center no-print">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPurchases.map((p, idx) => (
                <tr
                  key={p.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                >
                  <td className="py-2.5 text-center font-mono text-[11px] text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 border-r border-slate-200 dark:border-slate-700">
                    {idx + 3}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {p.billNo}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatDate(p.date)}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {onSelectEntity ? (
                      <button
                        type="button"
                        onClick={() => onSelectEntity(p.supplierName, 'supplier')}
                        className="hover:text-emerald-600 dark:hover:text-emerald-400 hover:underline text-left font-medium"
                        title="Open auto-linked supplier profile"
                      >
                        {p.supplierName}
                      </button>
                    ) : (
                      p.supplierName
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {p.category}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 max-w-xs truncate" title={p.itemsDescription}>
                    {p.itemsDescription}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatCurrency(p.totalAmount, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
                    {formatCurrency(p.amountPaid, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400" title={`=F${idx+3}-G${idx+3}`}>
                    {formatCurrency(p.balanceDue, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    <span
                      className={`text-[11px] font-semibold ${
                        p.paymentStatus === 'Paid'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : p.paymentStatus === 'Partial'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {p.paymentStatus}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatDate(p.dueDate)}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {p.paymentMode}
                  </td>
                  <td className="py-2.5 px-2 text-center whitespace-nowrap no-print">
                    <div className="flex items-center justify-center gap-1">
                      {p.balanceDue > 0 && (
                        <button
                          onClick={() => onEditPurchase ? onEditPurchase(p) : onUpdatePayment(p.id, p.totalAmount)}
                          className="px-1.5 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 rounded hover:bg-emerald-100"
                          title="Settle full bill"
                        >
                          Mark Paid
                        </button>
                      )}
                      {onEditPurchase && (
                        <button
                          onClick={() => onEditPurchase(p)}
                          className="p-1 text-slate-400 hover:text-blue-600 rounded transition-colors"
                          title="Edit purchase bill"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onPrintPurchaseBill && (
                        <button
                          onClick={() => onPrintPurchaseBill(p)}
                          className="p-1 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 rounded transition-colors"
                          title="Print / Save Purchase Voucher as PDF"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => onDeletePurchase(p.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                        title="Delete purchase"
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
                <td colSpan={5} className="py-2.5 px-3">
                  TOTALS (=SUM FORMULAS)
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(totalPurchases, currency)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600">
                  {formatCurrency(totalPaid, currency)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600 bg-rose-50/50 dark:bg-rose-950/30">
                  {formatCurrency(totalPayables, currency)}
                </td>
                <td colSpan={4} className="py-2.5 px-3 text-slate-400 font-normal italic">
                  Formula Audited
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
