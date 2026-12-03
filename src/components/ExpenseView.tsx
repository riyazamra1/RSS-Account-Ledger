import React, { useState, useMemo } from 'react';
import { DailyExpenseEntry } from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';
import { matchesExpense } from '../utils/searchUtils';
import {
  Plus,
  Search,
  Trash2,
  Printer,
  Receipt,
  Fuel,
  Wrench,
  Package,
  Coffee,
  FileText,
  Edit2,
} from 'lucide-react';

interface ExpenseViewProps {
  expenses: DailyExpenseEntry[];
  onAddExpense: () => void;
  onEditExpense?: (entry: DailyExpenseEntry) => void;
  onDeleteExpense: (id: string) => void;
  onPrintExpenseVoucher?: (entry: DailyExpenseEntry) => void;
  currency: string;
  globalSearch?: string;
}

export const ExpenseView: React.FC<ExpenseViewProps> = ({
  expenses,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
  onPrintExpenseVoucher,
  currency,
  globalSearch = '',
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      const matchesGlobal = matchesExpense(e, globalSearch);
      const matchesSearch = matchesExpense(e, searchTerm);
      const matchesCat = categoryFilter === 'all' || e.category === categoryFilter;
      return matchesGlobal && matchesSearch && matchesCat;
    });
  }, [expenses, globalSearch, searchTerm, categoryFilter]);

  const totalExpenses = filteredExpenses.reduce((acc, e) => acc + e.amount, 0);

  // Category grouping for operational spend analysis
  const categoryTotals = useMemo(() => {
    const map: Record<string, number> = {};
    expenses.forEach((e) => {
      map[e.category] = (map[e.category] || 0) + e.amount;
    });
    return map;
  }, [expenses]);

  return (
    <div className="space-y-4">
      {/* Top Filter and Actions Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[220px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search voucher, description, payee..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-900 dark:text-slate-100 placeholder-slate-400"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="all">All Expense Categories</option>
            <option value="Fuel & Transportation">Fuel & Transportation</option>
            <option value="Vehicle Maintenance">Vehicle Maintenance</option>
            <option value="Packaging & Dispatch">Packaging & Dispatch</option>
            <option value="Rent & Utilities">Rent & Utilities</option>
            <option value="Staff Tea & Refreshments">Staff Tea & Refreshments</option>
            <option value="Office Stationery & Printing">Office Stationery & Printing</option>
            <option value="Taxes & Regulatory">Taxes & Regulatory</option>
            <option value="Miscellaneous">Miscellaneous</option>
          </select>
        </div>

        <button
          onClick={onAddExpense}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors shadow-2xs whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Record Daily Expense</span>
        </button>
      </div>

      {/* Category Spend Breakdown Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {Object.entries(categoryTotals).slice(0, 6).map(([cat, amt]) => (
          <div
            key={cat}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-lg"
          >
            <span className="text-[11px] text-slate-500 block truncate" title={cat}>
              {cat}
            </span>
            <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 text-sm">
              {formatCurrency(amt, currency)}
            </span>
          </div>
        ))}
      </div>

      {/* Excel Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-400 font-mono text-[10px] border-b border-slate-200 dark:border-slate-700 text-center select-none">
                <th className="w-10 py-1 border-r border-slate-200 dark:border-slate-700">#</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">A: Voucher #</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">B: Date</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">C: Category</th>
                <th className="py-1 px-4 border-r border-slate-200 dark:border-slate-700 text-left">D: Description / Reason</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">E: Paid To (Payee)</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-slate-50 dark:bg-slate-800 font-bold">F: Expense Amount</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Payment Mode</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Approved By</th>
                <th className="py-1 px-2 text-center no-print">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredExpenses.map((e, idx) => (
                <tr
                  key={e.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                >
                  <td className="py-2.5 text-center font-mono text-[11px] text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 border-r border-slate-200 dark:border-slate-700">
                    {idx + 3}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {e.voucherNo}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatDate(e.date)}
                  </td>
                  <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                    {e.category}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 max-w-sm truncate" title={e.description}>
                    {e.description}
                  </td>
                  <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {e.paidTo}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {formatCurrency(e.amount, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {e.paymentMode}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {e.approvedBy}
                  </td>
                  <td className="py-2.5 px-2 text-center whitespace-nowrap no-print">
                    <div className="flex items-center justify-center gap-1">
                      {onEditExpense && (
                        <button
                          onClick={() => onEditExpense(e)}
                          className="p-1 text-slate-400 hover:text-blue-600 rounded transition-colors"
                          title="Edit expense"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onPrintExpenseVoucher && (
                        <button
                          onClick={() => onPrintExpenseVoucher(e)}
                          className="p-1 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 rounded transition-colors"
                          title="Print / Save Expense Voucher as PDF"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => onDeleteExpense(e.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                        title="Delete expense"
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
                  TOTAL OPERATIONAL OVERHEAD (=SUM(F3:F{filteredExpenses.length + 2}))
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 bg-rose-50/40 dark:bg-rose-950/20">
                  {formatCurrency(totalExpenses, currency)}
                </td>
                <td colSpan={3} className="py-2.5 px-3 text-slate-400 font-normal italic">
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
