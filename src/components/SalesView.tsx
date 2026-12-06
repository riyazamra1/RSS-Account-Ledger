import React, { useState, useMemo } from 'react';
import { SalesEntry } from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';
import { matchesSales } from '../utils/searchUtils';
import { EntityType } from '../utils/entityLinkUtils';
import {
  Plus,
  Search,
  Printer,
  Trash2,
  CheckCircle,
  AlertCircle,
  Clock,
  ArrowUpRight,
  Edit2,
} from 'lucide-react';

interface SalesViewProps {
  sales: SalesEntry[];
  onAddSales: () => void;
  onEditSales?: (entry: SalesEntry) => void;
  onDeleteSales: (id: string) => void;
  onUpdatePayment: (id: string, newPaidAmount: number) => void;
  onPrintInvoice: (entry: SalesEntry) => void;
  currency: string;
  globalSearch?: string;
  onSelectEntity?: (nameOrId: string, type?: EntityType) => void;
}

export const SalesView: React.FC<SalesViewProps> = ({
  sales,
  onAddSales,
  onEditSales,
  onDeleteSales,
  onUpdatePayment,
  onPrintInvoice,
  currency,
  globalSearch = '',
  onSelectEntity,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Paid' | 'Partial' | 'Unpaid'>('all');

  const filteredSales = useMemo(() => {
    return sales.filter((s) => {
      const matchesGlobal = matchesSales(s, globalSearch);
      const matchesSearch = matchesSales(s, searchTerm);
      const matchesStatus = statusFilter === 'all' || s.paymentStatus === statusFilter;
      return matchesGlobal && matchesSearch && matchesStatus;
    });
  }, [sales, globalSearch, searchTerm, statusFilter]);

  // Aggregates
  const totalInvoiced = filteredSales.reduce((acc, s) => acc + s.totalAmount, 0);
  const totalCollected = filteredSales.reduce((acc, s) => acc + s.amountPaid, 0);
  const totalReceivables = filteredSales.reduce((acc, s) => acc + s.balanceDue, 0);

  return (
    <div className="space-y-4">
      {/* Top Filter and Actions Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[240px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search invoice #, customer name, items..."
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
                {st === 'all' ? 'All Invoices' : st}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={onAddSales}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors shadow-2xs whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Sales Invoice</span>
        </button>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-xs">
        <div>
          <span className="text-slate-400 block text-[11px]">Total Billed Revenue</span>
          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 text-sm">
            {formatCurrency(totalInvoiced, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Total Payments Collected</span>
          <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 text-sm">
            {formatCurrency(totalCollected, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Customer Balance Outstanding Due</span>
          <span className="font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400 text-sm">
            {formatCurrency(totalReceivables, currency)}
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
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Invoice #</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Date</th>
                <th className="py-1 px-4 border-r border-slate-200 dark:border-slate-700 text-left">Customer</th>
                <th className="py-1 px-4 border-r border-slate-200 dark:border-slate-700 text-left">Goods / Items</th>
                <th className="py-1 px-2 border-r border-slate-200 dark:border-slate-700 text-right">Qty</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">Unit Price</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">Subtotal (=E*F)</th>
                <th className="py-1 px-2 border-r border-slate-200 dark:border-slate-700 text-right">Tax %</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">Total (=G+Tax)</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-emerald-50/40 dark:bg-emerald-950/20">Paid Amount</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-amber-50/40 dark:bg-amber-950/20 font-bold">Balance Due (=I-J)</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-center">Status</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Due Date</th>
                <th className="py-1 px-2 text-center no-print">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredSales.map((item, idx) => (
                <tr
                  key={item.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                >
                  <td className="py-2.5 text-center font-mono text-[11px] text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 border-r border-slate-200 dark:border-slate-700">
                    {idx + 3}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {item.invoiceNo}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatDate(item.date)}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {onSelectEntity ? (
                      <button
                        type="button"
                        onClick={() => onSelectEntity(item.customerName, 'customer')}
                        className="hover:text-emerald-600 dark:hover:text-emerald-400 hover:underline text-left font-medium"
                        title="Open auto-linked customer profile"
                      >
                        {item.customerName}
                      </button>
                    ) : (
                      <div>{item.customerName}</div>
                    )}
                    <div className="text-[10px] text-slate-400 font-normal">{item.contactNo}</div>
                  </td>
                  <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 max-w-xs truncate" title={item.itemsDescription}>
                    {item.itemsDescription}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {item.quantity}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {formatCurrency(item.unitPrice, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300" title={`=E${idx+3}*F${idx+3}`}>
                    {formatCurrency(item.subtotal, currency)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-500">
                    {item.taxPercent}%
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatCurrency(item.totalAmount, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
                    {formatCurrency(item.amountPaid, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400" title={`=J${idx+3}-K${idx+3}`}>
                    {formatCurrency(item.balanceDue, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    <span
                      className={`text-[11px] font-semibold ${
                        item.paymentStatus === 'Paid'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : item.paymentStatus === 'Partial'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {item.paymentStatus}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatDate(item.dueDate)}
                  </td>
                  <td className="py-2.5 px-2 text-center whitespace-nowrap no-print">
                    <div className="flex items-center justify-center gap-1">
                      {item.balanceDue > 0 && (
                        <button
                          onClick={() => onEditSales ? onEditSales(item) : onUpdatePayment(item.id, item.totalAmount)}
                          className="px-1.5 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 rounded hover:bg-emerald-100"
                          title="Settle full balance"
                        >
                          Mark Paid
                        </button>
                      )}
                      {onEditSales && (
                        <button
                          onClick={() => onEditSales(item)}
                          className="p-1 text-slate-400 hover:text-blue-600 rounded transition-colors"
                          title="Edit invoice"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => onPrintInvoice(item)}
                        className="p-1 text-slate-400 hover:text-emerald-600 rounded transition-colors"
                        title="Print / Save Invoice as PDF"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteSales(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                        title="Delete invoice"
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
                <td colSpan={4} className="py-2.5 px-3">
                  TOTALS (=SUM FORMULAS)
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                  {filteredSales.reduce((acc, s) => acc + s.quantity, 0)}
                </td>
                <td className="py-2.5 px-3">-</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                  {formatCurrency(filteredSales.reduce((acc, s) => acc + s.subtotal, 0), currency)}
                </td>
                <td className="py-2.5 px-2">-</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(totalInvoiced, currency)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600">
                  {formatCurrency(totalCollected, currency)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-600 bg-amber-50/50 dark:bg-amber-950/30">
                  {formatCurrency(totalReceivables, currency)}
                </td>
                <td colSpan={3} className="py-2.5 px-3 text-slate-400 font-normal italic">
                  Excel Formula Audited
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
