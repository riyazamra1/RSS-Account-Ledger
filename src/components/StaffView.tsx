import React, { useState } from 'react';
import { StaffMember, StaffLoanEntry, PaymentMode } from '../types';
import { Contact, Plus, Search, Trash2, Edit2, Phone, Briefcase, Wallet, Check } from 'lucide-react';

interface StaffViewProps {
  staffList: StaffMember[];
  staffLoans: StaffLoanEntry[];
  onAddStaff: (staff: StaffMember) => void;
  onUpdateStaff: (staff: StaffMember) => void;
  onDeleteStaff: (id: string) => void;
  currencySymbol: string;
  onSelectEntity?: (name: string, type: 'staff') => void;
}

export const StaffView: React.FC<StaffViewProps> = ({
  staffList,
  staffLoans,
  onAddStaff,
  onUpdateStaff,
  onDeleteStaff,
  currencySymbol,
  onSelectEntity,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);

  const [formData, setFormData] = useState({
    employeeId: `EMP-${String(staffList.length + 1).padStart(3, '0')}`,
    employeeName: '',
    mobileNumber: '',
    designation: 'Staff',
    dailyRate: 2500,
    defaultPaymentMode: 'Cash' as PaymentMode,
  });

  const handleOpenAdd = () => {
    setEditingStaff(null);
    setFormData({
      employeeId: `EMP-${String(staffList.length + 1).padStart(3, '0')}`,
      employeeName: '',
      mobileNumber: '',
      designation: 'Staff',
      dailyRate: 2500,
      defaultPaymentMode: 'Cash',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (staff: StaffMember) => {
    setEditingStaff(staff);
    setFormData({
      employeeId: staff.employeeId,
      employeeName: staff.employeeName,
      mobileNumber: staff.mobileNumber || '',
      designation: staff.designation,
      dailyRate: staff.dailyRate,
      defaultPaymentMode: staff.defaultPaymentMode || 'Cash',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.employeeName.trim()) return;

    if (editingStaff) {
      onUpdateStaff({
        ...editingStaff,
        ...formData,
      });
    } else {
      onAddStaff({
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        ...formData,
      });
    }
    setIsModalOpen(false);
  };

  // Calculate active loan balance for each staff member
  const getStaffLoanBalance = (empName: string) => {
    const loans = staffLoans.filter(
      (l) => l.employeeName.toLowerCase() === empName.toLowerCase() && l.status === 'Active'
    );
    return loans.reduce((sum, l) => sum + l.balanceRemaining, 0);
  };

  const filteredStaff = staffList.filter(
    (s) =>
      s.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.employeeId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.designation.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.mobileNumber && s.mobileNumber.includes(searchQuery))
  );

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
              <Contact className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">Staff Directory & Salary Rates</h1>
              <p className="text-sm text-slate-500">
                Staff details, roles, wages, and active loan balances ({staffList.length} total staff members)
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            Add Staff Member
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center justify-between gap-4 bg-white p-4 rounded-xl shadow-sm border border-slate-200">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by staff name, ID, role or mobile..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>
        <div className="text-sm text-slate-500">
          Showing <span className="font-semibold text-slate-700">{filteredStaff.length}</span> of {staffList.length} records
        </div>
      </div>

      {/* Staff Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3.5 px-4">Staff ID</th>
                <th className="py-3.5 px-4">Staff Name</th>
                <th className="py-3.5 px-4">Mobile Number</th>
                <th className="py-3.5 px-4">Role / Designation</th>
                <th className="py-3.5 px-4 text-right">Daily / Base Salary ({currencySymbol})</th>
                <th className="py-3.5 px-4 text-right">Active Loan Balance ({currencySymbol})</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    <Contact className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">No staff members found</p>
                    <p className="text-xs text-slate-400 mt-1">Click "Add Staff Member" to register employees.</p>
                  </td>
                </tr>
              ) : (
                filteredStaff.map((staff) => {
                  const loanBal = getStaffLoanBalance(staff.employeeName);
                  return (
                    <tr key={staff.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-medium text-blue-600">{staff.employeeId}</td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800"><button type="button" onClick={() => onSelectEntity?.(staff.employeeName, 'staff')} className="text-left hover:text-blue-700 hover:underline" title="Open complete staff profile">{staff.employeeName}</button></td>
                      <td className="py-3.5 px-4">
                        {staff.mobileNumber ? (
                          <span className="inline-flex items-center gap-1.5 text-slate-600">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            {staff.mobileNumber}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 rounded-full text-xs font-medium">
                          <Briefcase className="w-3 h-3" />
                          {staff.designation}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-800">
                        {currencySymbol} {staff.dailyRate.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {loanBal > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 text-amber-700 rounded-full text-xs font-bold">
                            <Wallet className="w-3 h-3" />
                            {currencySymbol} {loanBal.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-slate-400 font-mono text-xs">Nil</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenEdit(staff)}
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                            title="Edit Staff"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onDeleteStaff(staff.id)}
                            className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                            title="Delete Staff"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
              <h3 className="font-bold text-slate-800">
                {editingStaff ? 'Edit Staff Member' : 'Add New Staff Member'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Staff ID</label>
                <input
                  type="text"
                  required
                  readOnly
                  value={formData.employeeId}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kamal Perera"
                  value={formData.employeeName}
                  onChange={(e) => setFormData({ ...formData, employeeName: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Mobile Number</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={15}
                  placeholder="e.g. 0771234567"
                  value={formData.mobileNumber}
                  onChange={(e) => setFormData({ ...formData, mobileNumber: e.target.value.replace(/\D/g, '') })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Role / Designation</label>
                <select
                  required
                  value={formData.designation}
                  onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  {formData.designation && !['Staff', 'Sales Rep', 'Accountant', 'Manager'].includes(formData.designation) && (
                    <option value={formData.designation}>{formData.designation}</option>
                  )}
                  <option value="Staff">Staff</option>
                  <option value="Sales Rep">Sales Rep</option>
                  <option value="Accountant">Accountant</option>
                  <option value="Manager">Manager</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Salary / Daily Wage Rate ({currencySymbol})</label>
                <input
                  type="number"
                  required
                  min={0}
                  placeholder="0.00"
                  value={formData.dailyRate === 0 ? '' : formData.dailyRate}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setFormData({ ...formData, dailyRate: e.target.value === '' ? 0 : Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium shadow-sm transition flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  {editingStaff ? 'Save Changes' : 'Add Staff Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
