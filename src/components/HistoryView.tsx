import React, { useState, useMemo } from 'react';
import { HistoryLogEntry } from '../types';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { matchesHistory } from '../utils/searchUtils';
import { HistoryReportPdfPayload } from '../utils/pdfExporter';
import {
  History,
  Search,
  Printer,
  UserCheck,
} from 'lucide-react';

interface HistoryViewProps {
  history: HistoryLogEntry[];
  currency: string;
  globalSearch?: string;
  onPrintHistory?: (payload: HistoryReportPdfPayload) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  currency,
  globalSearch = '',
  onPrintHistory,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [operatorFilter, setOperatorFilter] = useState<string>('all');

  const uniqueOperators = useMemo(() => {
    const set = new Set<string>();
    history.forEach((h) => {
      if (h.user && h.user.trim()) set.add(h.user.trim());
    });
    return Array.from(set).sort();
  }, [history]);

  const filteredHistory = useMemo(() => {
    return history.filter((h) => {
      const matchesGlobal = matchesHistory(h, globalSearch);
      const matchesSearch = matchesHistory(h, searchTerm);
      const matchesModule = moduleFilter === 'all' || h.module === moduleFilter;
      const matchesAction = actionFilter === 'all' || h.action === actionFilter;
      const matchesOperator = operatorFilter === 'all' || h.user === operatorFilter;

      return (
        matchesGlobal &&
        matchesSearch &&
        matchesModule &&
        matchesAction &&
        matchesOperator
      );
    });
  }, [history, globalSearch, searchTerm, moduleFilter, actionFilter, operatorFilter]);

  return (
    <div className="space-y-4">
      {/* Top Banner and Summary */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <History className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Complete Activity History &amp; Audit Trail Log
            </h2>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              Every Change Automatically Saved (Who Did It &amp; Exact Date/Time)
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Permanent audit trail for RSS Account Ledger — every entry, edit, deletion, user login, export, and print action records the operator identity and exact timestamp.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono tabular-nums font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-md whitespace-nowrap">
            Saved Events: <strong>{filteredHistory.length}</strong> / {history.length}
          </span>
          {onPrintHistory && (
            <button
              type="button"
              onClick={() =>
                onPrintHistory({
                  filterSummary: `${
                    moduleFilter === 'all' ? 'All Modules' : moduleFilter
                  } · ${actionFilter === 'all' ? 'All Actions' : actionFilter}`,
                  operatorFilter,
                  rows: filteredHistory,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap"
              title="Print or Save Activity Audit Trail on A4 Paper"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4 Audit Log</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search activity by party, voucher, description, operator..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-900 dark:text-slate-100 placeholder-slate-400"
          />
        </div>

        {/* Operator / Who Filter */}
        <div className="flex items-center gap-1.5">
          <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <select
            value={operatorFilter}
            onChange={(e) => setOperatorFilter(e.target.value)}
            aria-label="Filter by operator"
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="all">All Operators (Who)</option>
            {uniqueOperators.map((op) => (
              <option key={op} value={op}>
                {op}
              </option>
            ))}
          </select>
        </div>

        {/* Module Filter */}
        <select
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-none"
        >
          <option value="all">All Modules</option>
          <option value="Day Book">Day Book</option>
          <option value="Sales">Sales Register</option>
          <option value="Purchases">Purchases</option>
          <option value="Staff Salary">Staff Salary</option>
          <option value="Staff Loans">Staff Loans</option>
          <option value="Loans">Loans &amp; EMI</option>
          <option value="Cheques">Cheques Register</option>
          <option value="Daily Expenses">Daily Expenses</option>
          <option value="Budgeting">Budgeting</option>
          <option value="Users">Users &amp; Login</option>
          <option value="Settings">Settings / System</option>
        </select>

        {/* Action Filter */}
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-none"
        >
          <option value="all">All Actions</option>
          <option value="ADD">Entry Added</option>
          <option value="UPDATE">Updated / Modified</option>
          <option value="STATUS_CHANGE">Status Changed</option>
          <option value="DELETE">Deleted</option>
          <option value="LOGIN">User Login / Switch</option>
          <option value="USER_CREATED">User Account Created</option>
          <option value="EXPORT">Export / Backup</option>
          <option value="PRINT">Print / PDF</option>
          <option value="RESET">Data Cleared / Reset</option>
        </select>
      </div>

      {/* Spreadsheet History Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="uppercase w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-500 font-mono text-[10px] border-b border-slate-200 dark:border-slate-700 text-center select-none">
                <th className="w-10 py-1.5 border-r border-slate-200 dark:border-slate-700">#</th>
                <th className="py-1.5 px-3 border-r border-slate-200 dark:border-slate-700 text-left">When (Date &amp; Time)</th>
                <th className="py-1.5 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Who (Operator / User)</th>
                <th className="py-1.5 px-3 border-r border-slate-200 dark:border-slate-700 text-center">Action</th>
                <th className="py-1.5 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Module / Sheet</th>
                <th className="py-1.5 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Ref #</th>
                <th className="py-1.5 px-4 border-r border-slate-200 dark:border-slate-700 text-left">Entity / Party</th>
                <th className="py-1.5 px-5 border-r border-slate-200 dark:border-slate-700 text-left">Change / Activity Details</th>
                <th className="py-1.5 px-3 text-right bg-slate-50 dark:bg-slate-800 font-bold">Amount</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredHistory.map((item, idx) => (
                <tr
                  key={item.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td className="py-2.5 text-center font-mono text-[11px] text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 border-r border-slate-200 dark:border-slate-700">
                    {filteredHistory.length - idx}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatDateTime(item.timestamp)}
                  </td>
                  <td className="py-2.5 px-3 text-slate-900 dark:text-slate-100 whitespace-nowrap font-semibold">
                    {item.user}
                  </td>
                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        item.action === 'ADD' || item.action === 'USER_CREATED'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : item.action === 'STATUS_CHANGE' || item.action === 'LOGIN'
                          ? 'text-blue-700 dark:text-blue-400'
                          : item.action === 'UPDATE' || item.action === 'PRINT'
                          ? 'text-amber-700 dark:text-amber-400'
                          : item.action === 'DELETE' || item.action === 'RESET'
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {item.action}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                    {item.module}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {item.referenceNo || '-'}
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {item.partyOrSubject}
                  </td>
                  <td className="py-2.5 px-5 text-slate-700 dark:text-slate-300 max-w-md">
                    {item.details}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {item.amount !== undefined && item.amount > 0
                      ? formatCurrency(item.amount, currency)
                      : '-'}
                  </td>
                </tr>
              ))}

              {filteredHistory.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No activity history entries recorded yet or matching your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
