import React, { useState, useMemo } from 'react';
import { StaffMember, StaffSalaryEntry, StaffLoanEntry } from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';
import { matchesSalary } from '../utils/searchUtils';
import { EntityType } from '../utils/entityLinkUtils';
import {
  Plus,
  Search,
  Printer,
  Trash2,
  Users,
  UserPlus,
  Wallet,
  ExternalLink,
  Edit2,
} from 'lucide-react';

interface SalaryViewProps {
  salary: StaffSalaryEntry[];
  staffList: StaffMember[];
  onAddSalary: (preselectedStaffId?: string) => void;
  onEditSalary?: (entry: StaffSalaryEntry) => void;
  onDeleteSalary: (id: string) => void;
  onMarkPaid: (id: string) => void;
  onPrintPaySlip: (entry: StaffSalaryEntry) => void;
  currency: string;
  globalSearch?: string;
  staffLoans?: StaffLoanEntry[];
  onSelectEntity?: (nameOrId: string, type?: EntityType) => void;
}

export const SalaryView: React.FC<SalaryViewProps> = ({
  salary,
  staffList,
  onAddSalary,
  onEditSalary,
  onDeleteSalary,
  onMarkPaid,
  onPrintPaySlip,
  currency,
  globalSearch = '',
  staffLoans = [],
  onSelectEntity,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Paid' | 'Pending'>('all');
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('all');

  // Helper to compute live outstanding Staff Loan balance for a staff member
  const getStaffActiveLoanBalance = (employeeId: string, employeeName: string): number => {
    const idNorm = (employeeId || '').trim().toLowerCase();
    const nameNorm = (employeeName || '').trim().toLowerCase();
    return staffLoans
      .filter((l) => {
        const lid = (l.employeeId || '').trim().toLowerCase();
        const lname = (l.employeeName || '').trim().toLowerCase();
        return (
          l.balanceRemaining > 0 &&
          ((idNorm && lid === idNorm) || (nameNorm && lname === nameNorm))
        );
      })
      .reduce((sum, l) => sum + l.balanceRemaining, 0);
  };

  // Unified roster combining staffList + any staff found in staffLoans so loans always show in salary view
  const unifiedStaffRoster = useMemo<StaffMember[]>(() => {
    const byId = new Map<string, StaffMember>();
    staffList.forEach((m) => {
      byId.set(m.employeeId.trim().toLowerCase(), m);
    });
    staffLoans.forEach((l) => {
      const key = l.employeeId.trim().toLowerCase();
      if (!byId.has(key)) {
        const matchedSal = salary.find(
          (s) =>
            s.employeeId.trim().toLowerCase() === key ||
            s.employeeName.trim().toLowerCase() === l.employeeName.trim().toLowerCase()
        );
        byId.set(key, {
          id: `roster-${l.employeeId}`,
          employeeId: l.employeeId,
          employeeName: l.employeeName,
          designation: matchedSal?.designation || 'Staff Member',
          dailyRate: matchedSal?.dailyRate || 0,
          defaultPaymentMode: matchedSal?.paymentMode || 'Cash',
        });
      }
    });
    return Array.from(byId.values());
  }, [staffList, staffLoans, salary]);

  const staffWithActiveLoans = useMemo(() => {
    return unifiedStaffRoster
      .map((m) => ({
        member: m,
        loanBalance: getStaffActiveLoanBalance(m.employeeId, m.employeeName),
      }))
      .filter((item) => item.loanBalance > 0);
  }, [unifiedStaffRoster, staffLoans]);

  const filteredSalary = useMemo(() => {
    return salary.filter((s) => {
      const matchesGlobal = matchesSalary(s, globalSearch);
      const matchesSearch = matchesSalary(s, searchTerm);
      const matchesStatus = statusFilter === 'all' || s.paymentStatus === statusFilter;
      const matchesStaff =
        selectedStaffFilter === 'all' || s.employeeId === selectedStaffFilter;
      return matchesGlobal && matchesSearch && matchesStatus && matchesStaff;
    });
  }, [salary, globalSearch, searchTerm, statusFilter, selectedStaffFilter]);

  const getDailyRate = (entry: StaffSalaryEntry): number => {
    if (entry.dailyRate && entry.dailyRate > 0) return entry.dailyRate;
    return entry.attendanceDays > 0
      ? Math.round((entry.baseSalary / entry.attendanceDays) * 100) / 100
      : entry.baseSalary;
  };

  const totalBase = filteredSalary.reduce((acc, s) => acc + s.baseSalary, 0);
  const totalBonus = filteredSalary.reduce((acc, s) => acc + s.overtimeBonus, 0);
  const totalDeductions = filteredSalary.reduce((acc, s) => acc + s.advanceDeductions, 0);
  const totalLoanDeductions = filteredSalary.reduce(
    (acc, s) => acc + (Number(s.loanDeductions) || 0),
    0
  );
  const totalNetPayable = filteredSalary.reduce((acc, s) => acc + s.netPayable, 0);

  const totalPaid = filteredSalary
    .filter((s) => s.paymentStatus === 'Paid')
    .reduce((acc, s) => acc + s.netPayable, 0);
  const totalPending = filteredSalary
    .filter((s) => s.paymentStatus === 'Pending')
    .reduce((acc, s) => acc + s.netPayable, 0);
  const totalOutstandingStaffLoans = staffLoans.reduce(
    (sum, l) => sum + (l.balanceRemaining > 0 ? l.balanceRemaining : 0),
    0
  );

  return (
    <div className="space-y-4">
      {/* Staff List / Directory Strip for Quick Daily Salary Entry & Live Loan Balances */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Staff List, Daily Wages &amp; Active Loan Balances ({unifiedStaffRoster.length} Staff)
            </h3>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-[11px] text-slate-500">
              Select a staff member to log today&apos;s salary &amp; deduct loan directly
            </span>
          </div>
          <button
            onClick={() => onAddSalary('__NEW__')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-md transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add New Staff</span>
          </button>
        </div>

        {unifiedStaffRoster.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {unifiedStaffRoster.map((member) => {
              const isSelected = selectedStaffFilter === member.employeeId;
              const activeLoanBal = getStaffActiveLoanBalance(
                member.employeeId,
                member.employeeName
              );
              return (
                <div
                  key={member.id}
                  className={`p-2.5 rounded-md border transition-colors flex flex-col justify-between gap-2 ${
                    isSelected
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-700'
                      : activeLoanBal > 0
                      ? 'bg-amber-50/40 dark:bg-amber-950/15 border-amber-300/80 dark:border-amber-800/70 hover:border-amber-400'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedStaffFilter(isSelected ? 'all' : member.employeeId)
                        }
                        className="font-mono text-slate-500 hover:text-emerald-600"
                        title="Filter salary records for this staff"
                      >
                        {member.employeeId}
                      </button>
                      <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(member.dailyRate, currency)}/day
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1 mt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedStaffFilter(isSelected ? 'all' : member.employeeId)
                        }
                        className="font-semibold text-xs text-slate-900 dark:text-slate-100 truncate text-left hover:text-emerald-600"
                      >
                        {member.employeeName}
                      </button>
                      {onSelectEntity && (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectEntity(member.employeeId || member.employeeName, 'staff')
                          }
                          className="p-0.5 text-slate-400 hover:text-emerald-600 shrink-0"
                          title={`Open full linked profile for ${member.employeeName}`}
                        >
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {member.designation}
                    </div>
                    <div className="mt-1.5 pt-1.5 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">Loan Balance:</span>
                      <span
                        className={`font-mono tabular-nums font-bold ${
                          activeLoanBal > 0
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {activeLoanBal > 0 ? formatCurrency(activeLoanBal, currency) : 'Nil'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddSalary(member.employeeId)}
                    className={`w-full py-1 px-2 text-[11px] font-semibold rounded transition-colors border ${
                      activeLoanBal > 0
                        ? 'text-amber-800 dark:text-amber-200 bg-white dark:bg-slate-900 border-amber-300 dark:border-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/50'
                        : 'text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400'
                    }`}
                  >
                    {activeLoanBal > 0 ? '+ Pay / Deduct Loan' : '+ Log Daily Salary'}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-5 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-md">
            No staff members added yet. Click &ldquo;Add New Staff&rdquo; or &ldquo;New Salary Record&rdquo; to register staff.
          </div>
        )}
      </div>

      {/* Active Staff Loans Linked to Payroll Banner */}
      {staffWithActiveLoans.length > 0 && (
        <div className="bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/70 rounded-lg p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="font-bold text-amber-900 dark:text-amber-200">
                Active Staff Loans Linked to Payroll ({staffWithActiveLoans.length} Staff)
              </span>
              <span className="text-amber-700/80 dark:text-amber-300/80 hidden sm:inline">
                · Click a staff member to deduct from today&apos;s salary (auto-reduces loan &amp; credits Day Book)
              </span>
            </div>
            <span className="font-mono tabular-nums font-bold text-amber-800 dark:text-amber-300">
              Total Active Loans: {formatCurrency(totalOutstandingStaffLoans, currency)}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {staffWithActiveLoans.map(({ member, loanBalance }) => (
              <button
                key={member.employeeId}
                type="button"
                onClick={() => onAddSalary(member.employeeId)}
                className="inline-flex items-center gap-2 px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 hover:border-emerald-500 rounded-md transition-colors shadow-2xs"
              >
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {member.employeeName}
                </span>
                <span className="font-mono text-[11px] text-slate-400">({member.employeeId})</span>
                <span className="font-mono tabular-nums font-bold text-amber-700 dark:text-amber-400">
                  Bal: {formatCurrency(loanBalance, currency)}
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Deduct →
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Top Filter and Actions Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[220px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search employee name, role, ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-900 dark:text-slate-100 placeholder-slate-400"
            />
          </div>

          <select
            value={selectedStaffFilter}
            onChange={(e) => setSelectedStaffFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="all">All Staff Members</option>
            {unifiedStaffRoster.map((m) => (
              <option key={m.id} value={m.employeeId}>
                {m.employeeId} - {m.employeeName}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md text-xs">
            {(['all', 'Paid', 'Pending'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded capitalize font-medium transition-colors ${
                  statusFilter === st
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {st === 'all' ? 'All Records' : st}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => onAddSalary()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors shadow-2xs whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Salary Record</span>
        </button>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-xs">
        <div>
          <span className="text-slate-400 block text-[11px]">Net Payroll Commitment</span>
          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 text-sm">
            {formatCurrency(totalNetPayable, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Salaries Paid</span>
          <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 text-sm">
            {formatCurrency(totalPaid, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Pending Payout</span>
          <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400 text-sm">
            {formatCurrency(totalPending, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Loan Deducted (Credited)</span>
          <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 text-sm">
            {formatCurrency(totalLoanDeductions, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Active Staff Loan Balance</span>
          <span className="font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400 text-sm">
            {formatCurrency(totalOutstandingStaffLoans, currency)}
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
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">A: Staff ID</th>
                <th className="py-1 px-4 border-r border-slate-200 dark:border-slate-700 text-left">B: Employee Name</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">C: Designation</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">D: Date / Period</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">E: Daily Rate</th>
                <th className="py-1 px-2 border-r border-slate-200 dark:border-slate-700 text-right">F: Days</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">G: Earned</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">H: Bonus/OT</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">I: Advance</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-amber-50/50 dark:bg-amber-950/20">J: Loan Deducted</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-amber-50/30 dark:bg-amber-950/10">K: Loan Balance</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-emerald-50/40 dark:bg-emerald-950/20 font-bold">L: Net Payable</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-center">Status</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Paid Date</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Mode</th>
                <th className="py-1 px-2 text-center no-print">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredSalary.map((s, idx) => {
                const rate = getDailyRate(s);
                const loanDed = Number(s.loanDeductions) || 0;
                const liveLoanBal = getStaffActiveLoanBalance(s.employeeId, s.employeeName);
                return (
                  <tr
                    key={s.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                  >
                    <td className="py-2.5 text-center font-mono text-[11px] text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 border-r border-slate-200 dark:border-slate-700">
                      {idx + 3}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {s.employeeId}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {onSelectEntity ? (
                        <button
                          type="button"
                          onClick={() => onSelectEntity(s.employeeId || s.employeeName, 'staff')}
                          className="hover:text-emerald-600 dark:hover:text-emerald-400 hover:underline text-left"
                          title="View full auto-linked staff profile"
                        >
                          {s.employeeName}
                        </button>
                      ) : (
                        s.employeeName
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {s.designation}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDate(s.monthYear)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatCurrency(rate, currency)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600">
                      {s.attendanceDays}
                    </td>
                    <td
                      className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 font-medium"
                      title={`=E${idx + 3}*F${idx + 3}`}
                    >
                      {formatCurrency(s.baseSalary, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {s.overtimeBonus > 0 ? `+${formatCurrency(s.overtimeBonus, currency)}` : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                      {s.advanceDeductions > 0
                        ? `-${formatCurrency(s.advanceDeductions, currency)}`
                        : '-'}
                    </td>
                    <td
                      className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400 bg-amber-50/30 dark:bg-amber-950/10"
                      title="Deducted from salary, reduced from staff loan & credited to Day Book"
                    >
                      {loanDed > 0 ? `-${formatCurrency(loanDed, currency)}` : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-amber-700 dark:text-amber-300 bg-amber-50/15 dark:bg-amber-950/5">
                      {liveLoanBal > 0 ? formatCurrency(liveLoanBal, currency) : '0'}
                    </td>
                    <td
                      className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 bg-emerald-50/30 dark:bg-emerald-950/10"
                      title={`=G${idx + 3}+H${idx + 3}-I${idx + 3}-J${idx + 3}`}
                    >
                      {formatCurrency(s.netPayable, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`text-[11px] font-semibold ${
                          s.paymentStatus === 'Paid'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {s.paymentStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDate(s.paymentDate)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {s.paymentMode}
                    </td>
                    <td className="py-2.5 px-2 text-center whitespace-nowrap no-print">
                      <div className="flex items-center justify-center gap-1">
                        {s.paymentStatus === 'Pending' && (
                          <button
                            onClick={() => onMarkPaid(s.id)}
                            className="px-1.5 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 rounded hover:bg-emerald-100"
                          >
                            Disburse
                          </button>
                        )}
                        {onEditSalary && (
                          <button
                            onClick={() => onEditSalary(s)}
                            className="p-1 text-slate-400 hover:text-blue-600 rounded transition-colors"
                            title="Edit salary record"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => onPrintPaySlip(s)}
                          className="p-1 text-slate-400 hover:text-emerald-600 rounded transition-colors"
                          title="Print / Save Pay Slip as PDF"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onDeleteSalary(s.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                          title="Delete record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredSalary.length === 0 && (
                <tr>
                  <td colSpan={17} className="py-8 text-center text-slate-400">
                    No salary records yet. Click &ldquo;New Salary Record&rdquo; or pick a staff member above.
                  </td>
                </tr>
              )}
            </tbody>

            <tfoot>
              <tr className="bg-slate-100 dark:bg-slate-800 font-bold border-t-2 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100">
                <td className="py-2.5 text-center font-mono text-[11px] text-slate-400">∑</td>
                <td colSpan={4} className="py-2.5 px-3">
                  TOTALS (=SUM FORMULAS)
                </td>
                <td className="py-2.5 px-3 text-right font-mono">-</td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                  {filteredSalary.reduce((acc, s) => acc + s.attendanceDays, 0)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                  {formatCurrency(totalBase, currency)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600">
                  +{formatCurrency(totalBonus, currency)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600">
                  -{formatCurrency(totalDeductions, currency)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400 bg-amber-50/40 dark:bg-amber-950/20">
                  -{formatCurrency(totalLoanDeductions, currency)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-300">
                  {formatCurrency(totalOutstandingStaffLoans, currency)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 bg-emerald-50/50 dark:bg-emerald-950/30">
                  {formatCurrency(totalNetPayable, currency)}
                </td>
                <td colSpan={4} className="py-2.5 px-3 text-slate-400 font-normal italic">
                  Loan-Linked &amp; Audited
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
