import React, { useState, useMemo, useEffect } from 'react';
import { StaffLoanEntry, StaffMember, PaymentMode } from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';
import { EntityType, LinkedEntityProfile } from '../utils/entityLinkUtils';
import { Wallet, Plus, Trash2, Search, UserPlus, Link2 } from 'lucide-react';

interface StaffLoansViewProps {
  staffLoans: StaffLoanEntry[];
  staffList: StaffMember[];
  onAddStaffLoan: (entry: StaffLoanEntry) => void;
  onAddStaffMember?: (member: StaffMember) => void;
  onSettleStaffLoan: (id: string, amount: number) => void;
  onDeleteStaffLoan: (id: string) => void;
  currency: string;
  globalSearch?: string;
  linkedProfiles?: LinkedEntityProfile[];
  onSelectEntity?: (nameOrId: string, type?: EntityType) => void;
}

export const StaffLoansView: React.FC<StaffLoansViewProps> = ({
  staffLoans,
  staffList,
  onAddStaffLoan,
  onAddStaffMember,
  onSettleStaffLoan,
  onDeleteStaffLoan,
  currency,
  globalSearch = '',
  linkedProfiles = [],
  onSelectEntity,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState(staffList[0]?.employeeId || '__NEW__');
  const [saveNewStaffToList, setSaveNewStaffToList] = useState(true);
  const [newStaffId, setNewStaffId] = useState('');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState('Staff Member');
  const [newStaffRate, setNewStaffRate] = useState(800);
  const [loanAmount, setLoanAmount] = useState(5000);
  const [loanNotes, setLoanNotes] = useState('Staff Advance Loan');
  const [searchTerm, setSearchTerm] = useState('');

  // Inline Repayment Modal state (replaces window.prompt for Electron/iframe safety)
  const [repayLoan, setRepayLoan] = useState<StaffLoanEntry | null>(null);
  const [repayAmount, setRepayAmount] = useState<number>(0);

  const todayStr = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (isModalOpen) {
      if (staffList.length > 0) {
        if (
          selectedStaffId !== '__NEW__' &&
          !staffList.some((s) => s.employeeId === selectedStaffId)
        ) {
          setSelectedStaffId(staffList[0].employeeId);
        } else if (!selectedStaffId) {
          setSelectedStaffId(staffList[0].employeeId);
        }
      } else {
        setSelectedStaffId('__NEW__');
      }
      setNewStaffId(`EMP-${String(staffList.length + 1).padStart(3, '0')}`);
    }
  }, [isModalOpen, staffList]);

  const filteredLoans = useMemo(() => {
    const q = (globalSearch || searchTerm).trim().toLowerCase();
    return staffLoans.filter(
      (l) =>
        !q ||
        l.employeeName.toLowerCase().includes(q) ||
        l.employeeId.toLowerCase().includes(q) ||
        l.loanId.toLowerCase().includes(q) ||
        l.notes.toLowerCase().includes(q)
    );
  }, [staffLoans, globalSearch, searchTerm]);

  const totalAdvanced = staffLoans.reduce((sum, l) => sum + l.loanAmount, 0);
  const totalRepaid = staffLoans.reduce((sum, l) => sum + l.totalRepaid, 0);
  const totalBalanceRemaining = staffLoans.reduce((sum, l) => sum + l.balanceRemaining, 0);

  const selectedStaffObj = useMemo(
    () => staffList.find((s) => s.employeeId === selectedStaffId),
    [staffList, selectedStaffId]
  );

  const selectedStaffLinkedProfile = useMemo(() => {
    if (!selectedStaffObj) return undefined;
    return linkedProfiles.find(
      (p) =>
        p.type === 'staff' &&
        ((p.code && p.code.toLowerCase() === selectedStaffObj.employeeId.toLowerCase()) ||
          p.name.toLowerCase() === selectedStaffObj.employeeName.toLowerCase())
    );
  }, [linkedProfiles, selectedStaffObj]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(loanAmount) || 0;
    if (amt <= 0) return;

    let empId = '';
    let empName = '';

    if (selectedStaffId === '__NEW__') {
      const cleanName = newStaffName.trim();
      if (!cleanName) return;
      empId =
        newStaffId.trim() || `EMP-${String(staffList.length + 1).padStart(3, '0')}`;
      empName = cleanName;
      if (saveNewStaffToList && onAddStaffMember) {
        onAddStaffMember({
          id: `stf-${Date.now()}`,
          employeeId: empId,
          employeeName: empName,
          designation: newStaffRole.trim() || 'Staff Member',
          dailyRate: Number(newStaffRate) || 0,
          defaultPaymentMode: 'Cash' as PaymentMode,
        });
      }
    } else {
      const staff = staffList.find((s) => s.employeeId === selectedStaffId);
      if (!staff) return;
      empId = staff.employeeId;
      empName = staff.employeeName;
    }

    const newLoan: StaffLoanEntry = {
      id: `slo-${Date.now()}`,
      loanId: `SLO-${Math.floor(1000 + Math.random() * 9000)}`,
      employeeId: empId,
      employeeName: empName,
      loanAmount: amt,
      totalRepaid: 0,
      balanceRemaining: amt,
      date: todayStr,
      notes: loanNotes.trim() || 'Staff Advance Loan',
      status: 'Active',
    };

    onAddStaffLoan(newLoan);
    setIsModalOpen(false);
    setLoanAmount(5000);
    setNewStaffName('');
  };

  const handleRepaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayLoan) return;
    const amt = Number(repayAmount) || 0;
    if (amt <= 0) return;
    onSettleStaffLoan(repayLoan.id, amt);
    setRepayLoan(null);
    setRepayAmount(0);
  };

  return (
    <div className="space-y-4">
      {/* Top Banner and Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Staff Loans &amp; Advance Ledger
            </h2>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              Auto-linked to Staff Salary sheet &amp; Day Book
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Every loan issued appears immediately in Staff Salary and Day Book. Deducting in salary reduces loan balance &amp; credits Day Book automatically.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors shadow-2xs whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Issue Staff Loan</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-xs">
        <div>
          <span className="text-slate-400 block text-[11px]">Total Loans Issued</span>
          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 text-sm">
            {formatCurrency(totalAdvanced, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Total Repaid / Deducted</span>
          <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 text-sm">
            {formatCurrency(totalRepaid, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Outstanding Loan Balance</span>
          <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400 text-sm">
            {formatCurrency(totalBalanceRemaining, currency)}
          </span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 flex items-center gap-3">
        <div className="relative min-w-[260px] flex-1">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search staff loan by name, ID, loan #..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-900 dark:text-slate-100 placeholder-slate-400"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-400 font-mono text-[10px] border-b border-slate-200 dark:border-slate-700 text-center select-none">
                <th className="w-10 py-1 border-r border-slate-200 dark:border-slate-700">#</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Loan ID</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Staff Name &amp; ID</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-center">Issue Date</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Notes</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">Loan Amount</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">Repaid</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-rose-50/40 dark:bg-rose-950/20 font-bold">Balance Remaining</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-center">Status</th>
                <th className="py-1 px-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLoans.map((l, idx) => (
                <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                  <td className="py-2.5 text-center font-mono text-[11px] text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 border-r border-slate-200 dark:border-slate-700">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {l.loanId}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {onSelectEntity ? (
                      <button
                        type="button"
                        onClick={() => onSelectEntity(l.employeeId || l.employeeName, 'staff')}
                        className="hover:text-emerald-600 dark:hover:text-emerald-400 hover:underline text-left"
                        title="Open auto-linked staff profile"
                      >
                        {l.employeeName}{' '}
                        <span className="font-mono text-slate-400 font-normal">({l.employeeId})</span>
                      </button>
                    ) : (
                      <>
                        {l.employeeName}{' '}
                        <span className="font-mono text-slate-400 font-normal">({l.employeeId})</span>
                      </>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-center text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatDate(l.date)}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 truncate max-w-xs">
                    {l.notes}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {formatCurrency(l.loanAmount, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(l.totalRepaid, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400 bg-rose-50/20 dark:bg-rose-950/10">
                    {formatCurrency(l.balanceRemaining, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <span
                      className={`text-[11px] font-semibold ${
                        l.status === 'Active'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {l.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    <div className="flex items-center justify-center gap-1.5">
                      {l.balanceRemaining > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setRepayLoan(l);
                            setRepayAmount(l.balanceRemaining);
                          }}
                          className="px-2 py-0.5 text-[11px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 rounded hover:bg-emerald-100"
                        >
                          Repay
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteStaffLoan(l.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                        title="Delete loan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredLoans.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    No staff loans recorded yet. Click &ldquo;Issue Staff Loan&rdquo; to add one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Issue Loan Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Issue Advance Loan to Staff Member
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block font-medium text-slate-700 dark:text-slate-300">
                    Select Staff Member
                  </label>
                  {staffList.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedStaffId((prev) =>
                          prev === '__NEW__' ? staffList[0].employeeId : '__NEW__'
                        )
                      }
                      className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      {selectedStaffId === '__NEW__' ? 'Choose from Staff List' : '+ Type Staff Manually'}
                    </button>
                  )}
                </div>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md font-medium text-slate-900 dark:text-slate-100"
                  required
                >
                  {staffList.map((m) => (
                    <option key={m.id} value={m.employeeId}>
                      {m.employeeId} — {m.employeeName} ({m.designation})
                    </option>
                  ))}
                  <option value="__NEW__">+ Type Staff Manually (Not in List)...</option>
                </select>
              </div>

              {/* Inline Add / Manual Staff fields */}
              {selectedStaffId === '__NEW__' && (
                <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 rounded-lg space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    <span className="flex items-center gap-1.5">
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Manual Staff Entry</span>
                    </span>
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveNewStaffToList}
                      onChange={(e) => setSaveNewStaffToList(e.target.checked)}
                      className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Save to Staff List for future salary &amp; loan entries</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5">
                        Staff ID
                      </label>
                      <input
                        type="text"
                        required
                        value={newStaffId}
                        onChange={(e) => setNewStaffId(e.target.value)}
                        className="w-full px-2 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5">
                        Staff Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={newStaffName}
                        onChange={(e) => setNewStaffName(e.target.value)}
                        placeholder="e.g. Riyaz"
                        className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5">
                        Position / Designation
                      </label>
                      <input
                        type="text"
                        value={newStaffRole}
                        onChange={(e) => setNewStaffRole(e.target.value)}
                        placeholder="e.g. Delivery Driver"
                        className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5">
                        Daily Wage ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={newStaffRate === 0 ? '' : newStaffRate}
                        onChange={(e) => setNewStaffRate(e.target.value === '' ? 0 : Number(e.target.value))}
                        onFocus={(e) => e.target.select()}
                        className="w-full px-2 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Auto-Linked Existing Staff Snapshot */}
              {selectedStaffObj && (
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <Link2 className="w-3.5 h-3.5" />
                    <span>
                      Auto-Linked: {selectedStaffObj.employeeName} ({selectedStaffObj.employeeId} ·{' '}
                      {selectedStaffObj.designation})
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                    <div>
                      <span className="text-slate-400 block">Daily Wage</span>
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {formatCurrency(selectedStaffObj.dailyRate, currency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Salary Paid</span>
                      <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(selectedStaffLinkedProfile?.totalPaid || 0, currency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Existing Loan</span>
                      <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                        {formatCurrency(
                          selectedStaffLinkedProfile?.staffMetrics?.loanBalance || 0,
                          currency
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Loan Advance Amount ({currency})
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={loanAmount === 0 ? '' : loanAmount}
                  onChange={(e) => setLoanAmount(e.target.value === '' ? 0 : Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 font-bold"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Notes / Reason
                </label>
                <input
                  type="text"
                  value={loanNotes}
                  onChange={(e) => setLoanNotes(e.target.value)}
                  placeholder="e.g. Festival advance / Medical emergency"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-300 rounded-md hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md shadow-xs"
                >
                  Save Loan Issue
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inline Staff Loan Repayment Modal (replaces window.prompt) */}
      {repayLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Record Staff Loan Repayment
                </h3>
                <p className="text-[11px] text-slate-500">
                  {repayLoan.employeeName} ({repayLoan.loanId}) · Balance:{' '}
                  <span className="font-mono font-bold text-rose-600">
                    {formatCurrency(repayLoan.balanceRemaining, currency)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRepayLoan(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRepaySubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Repayment Amount ({currency}) — Credits Day Book
                </label>
                <input
                  type="number"
                  min="1"
                  max={repayLoan.balanceRemaining}
                  step="any"
                  required
                  placeholder="0.00"
                  value={repayAmount === 0 ? '' : repayAmount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setRepayAmount(e.target.value === '' ? 0 : Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 bg-emerald-50/60 dark:bg-emerald-950/20 px-2.5 py-1.5 rounded border border-emerald-200/70 dark:border-emerald-800/50">
                <span>Remaining After Payment:</span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(
                    Math.max(0, repayLoan.balanceRemaining - (Number(repayAmount) || 0)),
                    currency
                  )}
                </span>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRepayLoan(null)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-300 rounded-md hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md"
                >
                  Credit Repayment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
