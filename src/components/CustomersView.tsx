import React, { useState, useMemo, useRef } from 'react';
import { CustomerMaster, ChequeEntry, StaffMember } from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';
import { DEFAULT_APP_LOGO_URL } from './RSSLogo';
import {
  Users,
  Plus,
  Search,
  Trash2,
  Edit2,
  Phone,
  Mail,
  MapPin,
  Check,
  ChevronDown,
  ChevronRight,
  Landmark,
  FileCheck2,
  UserPlus,
  Upload,
  RotateCcw,
} from 'lucide-react';

function resizeCustomerImageToDataUrl(file: File, maxDim = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read selected image file.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Selected image is empty.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const targetW = Math.max(1, Math.round((img.width || maxDim) * scale));
          const targetH = Math.max(1, Math.round((img.height || maxDim) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(result);
            return;
          }
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(result);
        }
      };
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

function isSafeImageSrc(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

interface CustomersViewProps {
  customers: CustomerMaster[];
  staffList: StaffMember[];
  cheques?: ChequeEntry[];
  onAddCustomer: (customer: CustomerMaster) => void;
  onUpdateCustomer: (customer: CustomerMaster) => void;
  onDeleteCustomer: (id: string) => void;
  onUpdateChequeStatus?: (id: string, status: 'Cleared' | 'Bounced' | 'Pending') => void;
  onEditCheque?: (cheque: ChequeEntry) => void;
  onAddCheque?: () => void;
  currencySymbol: string;
  onSelectEntity?: (name: string, type: 'customer') => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  customers,
  staffList,
  cheques = [],
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onUpdateChequeStatus,
  onEditCheque,
  onAddCheque,
  currencySymbol,
  onSelectEntity,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerMaster | null>(null);
  // Track explicit expand/collapse overrides per customer ID (customers with cheques expand by default)
  const [toggledRows, setToggledRows] = useState<Record<string, boolean>>({});

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    customerId: `CUST-${String(customers.length + 1).padStart(3, '0')}`,
    name: '',
    mobileNumber: '',
    address: '',
    email: '',
    notes: '',
    salesRep: '',
    profileImageUrl: '',
  });

  // Group cheques by normalized customer name
  const chequesByCustomerName = useMemo(() => {
    const map = new Map<string, ChequeEntry[]>();
    cheques.forEach((c) => {
      if (c.partyType === 'Own Account' || c.partyName?.trim().toLowerCase() === 'own account') return;
      if (!c.partyName?.trim()) return;
      const key = c.partyName.trim().toLowerCase();
      const existing = map.get(key) || [];
      existing.push(c);
      map.set(key, existing);
    });
    map.forEach((list, key) => {
      list.sort((a, b) => (b.dueDate || b.issueDate).localeCompare(a.dueDate || a.issueDate));
      map.set(key, list);
    });
    return map;
  }, [cheques]);

  // Customer (Received) cheques whose partyName is not yet saved in Customer Master
  const unlinkedCustomerCheques = useMemo(() => {
    const knownCustomerNames = new Set(
      customers.map((c) => c.name.trim().toLowerCase()).filter(Boolean)
    );
    const groups = new Map<string, { partyName: string; cheques: ChequeEntry[] }>();
    cheques
      .filter((c) => c.type === 'Received' && c.partyType !== 'Own Account' && c.partyName?.trim().toLowerCase() !== 'own account' && c.partyName?.trim())
      .forEach((c) => {
        const key = c.partyName.trim().toLowerCase();
        if (!knownCustomerNames.has(key)) {
          const existing = groups.get(key) || {
            partyName: c.partyName.trim(),
            cheques: [],
          };
          existing.cheques.push(c);
          groups.set(key, existing);
        }
      });
    return Array.from(groups.values());
  }, [customers, cheques]);

  const handleOpenAdd = (prefillName = '') => {
    setEditingCustomer(null);
    setImageError(null);
    setFormData({
      customerId: `CUST-${String(customers.length + 1).padStart(3, '0')}`,
      name: prefillName,
      mobileNumber: '',
      address: '',
      email: '',
      notes: '',
      salesRep: '',
      profileImageUrl: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (cust: CustomerMaster) => {
    setEditingCustomer(cust);
    setImageError(null);
    setFormData({
      customerId: cust.customerId,
      name: cust.name,
      mobileNumber: cust.mobileNumber || '',
      address: cust.address || '',
      email: cust.email || '',
      notes: cust.notes || '',
      salesRep: cust.salesRep || '',
      profileImageUrl: cust.profileImageUrl || '',
    });
    setIsModalOpen(true);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImageError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setImageError('Please select a PNG, JPG, WebP, or SVG image file.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageError('Image must be smaller than 5 MB.');
      e.target.value = '';
      return;
    }
    try {
      const dataUrl = await resizeCustomerImageToDataUrl(file, 256);
      setFormData((prev) => ({ ...prev, profileImageUrl: dataUrl }));
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to load image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;
    const cleanProfileImage = isSafeImageSrc(formData.profileImageUrl)
      ? formData.profileImageUrl.trim()
      : undefined;

    if (editingCustomer) {
      onUpdateCustomer({
        ...editingCustomer,
        ...formData,
        profileImageUrl: cleanProfileImage,
      });
    } else {
      onAddCustomer({
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        ...formData,
        profileImageUrl: cleanProfileImage,
      });
    }
    setIsModalOpen(false);
  };

  const filteredCustomers = customers.filter((c) => {
    const q = searchQuery.toLowerCase();
    if (!q) return true;
    const custCheques = chequesByCustomerName.get(c.name.trim().toLowerCase()) || [];
    const matchesCheque = custCheques.some(
      (chq) =>
        chq.chequeNo.toLowerCase().includes(q) ||
        chq.bankName.toLowerCase().includes(q)
    );
    return (
      c.name.toLowerCase().includes(q) ||
      c.customerId.toLowerCase().includes(q) ||
      (c.mobileNumber && c.mobileNumber.includes(searchQuery)) ||
      matchesCheque
    );
  });

  const isRowExpanded = (custId: string, hasCheques: boolean) => {
    if (custId in toggledRows) return toggledRows[custId];
    return hasCheques;
  };

  const toggleRow = (custId: string, currentlyExpanded: boolean) => {
    setToggledRows((prev) => ({
      ...prev,
      [custId]: !currentlyExpanded,
    }));
  };

  const handleQuickAddCustomerFromCheque = (partyName: string) => {
    onAddCustomer({
      id: crypto.randomUUID ? crypto.randomUUID() : `cust-${Date.now()}`,
      customerId: `CUST-${String(customers.length + 1).padStart(3, '0')}`,
      name: partyName,
      mobileNumber: '',
      address: '',
      email: '',
      notes: 'Linked from Cheque Register',
    });
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 rounded-xl">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
                Customer Master Directory
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Manage customer profiles &amp; view every customer&apos;s cheques directly under each customer ({customers.length} total customers)
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onAddCheque && (
            <button
              type="button"
              onClick={onAddCheque}
              className="flex items-center gap-2 px-3.5 py-2.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 rounded-xl text-sm font-medium transition"
            >
              <FileCheck2 className="w-4 h-4" />
              Record Customer Cheque
            </button>
          )}
          <button
            type="button"
            onClick={() => handleOpenAdd()}
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            Add Customer
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by customer name, ID, mobile, or cheque #..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
        <div className="text-sm text-slate-500 dark:text-slate-400">
          Showing <span className="font-semibold text-slate-700 dark:text-slate-200">{filteredCustomers.length}</span> of {customers.length} customers
        </div>
      </div>

      {/* Customers Table with Nested Customer Cheques Under Each Customer */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/75 dark:bg-slate-800/75 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                <th className="py-3.5 px-4 w-10"></th>
                <th className="py-3.5 px-4">Customer ID</th>
                <th className="py-3.5 px-4">Customer Name</th>
                <th className="py-3.5 px-4">Mobile Number</th>
                <th className="py-3.5 px-4">Customer Cheques</th>
                <th className="py-3.5 px-4">Sales Rep</th>
                <th className="py-3.5 px-4">Address / Email</th>
                <th className="py-3.5 px-4">Notes</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-400">
                    <Users className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">No customer records found</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Click &ldquo;Add Customer&rdquo; to create your first customer profile.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((cust) => {
                  const custCheques =
                    chequesByCustomerName.get(cust.name.trim().toLowerCase()) || [];
                  const expanded = isRowExpanded(cust.id, custCheques.length > 0);
                  const totalChequeValue = custCheques.reduce((s, c) => s + c.amount, 0);
                  const pendingChequeValue = custCheques
                    .filter((c) => c.status === 'Pending')
                    .reduce((s, c) => s + c.amount, 0);
                  const clearedChequeValue = custCheques
                    .filter((c) => c.status === 'Cleared')
                    .reduce((s, c) => s + c.amount, 0);

                  return (
                    <React.Fragment key={cust.id}>
                      <tr
                        onClick={() => toggleRow(cust.id, expanded)}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4 text-slate-400">
                          {expanded ? (
                            <ChevronDown className="w-4 h-4 text-indigo-600" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-medium text-indigo-600 dark:text-indigo-400">
                          {cust.customerId}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={
                                isSafeImageSrc(cust.profileImageUrl)
                                  ? cust.profileImageUrl
                                  : DEFAULT_APP_LOGO_URL
                              }
                              alt={`${cust.name} profile`}
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = DEFAULT_APP_LOGO_URL;
                              }}
                              className="w-10 h-8 rounded-lg object-contain bg-white border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
                            />
                            <button type="button" onClick={(e) => { e.stopPropagation(); onSelectEntity?.(cust.name, 'customer'); }} className="truncate text-left hover:text-indigo-600 hover:underline" title="Open complete customer profile">{cust.name}</button>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {cust.mobileNumber ? (
                            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              {cust.mobileNumber}
                            </span>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600">-</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {custCheques.length > 0 ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                <FileCheck2 className="w-3.5 h-3.5" />
                                {custCheques.length} Cheque{custCheques.length === 1 ? '' : 's'} ·{' '}
                                <span className="font-mono">
                                  {formatCurrency(totalChequeValue, currencySymbol)}
                                </span>
                              </span>
                              {pendingChequeValue > 0 && (
                                <div className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
                                  Pending: {formatCurrency(pendingChequeValue, currencySymbol)}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">No cheques yet</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {cust.salesRep || <span className="text-slate-400">-</span>}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 max-w-xs">
                          <div className="space-y-0.5 text-xs">
                            {cust.address && (
                              <span className="inline-flex items-center gap-1.5 truncate max-w-xs">
                                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="truncate">{cust.address}</span>
                              </span>
                            )}
                            {cust.email && (
                              <span className="inline-flex items-center gap-1.5 text-slate-500 truncate max-w-xs block">
                                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="truncate">{cust.email}</span>
                              </span>
                            )}
                            {!cust.address && !cust.email && (
                              <span className="text-slate-300 dark:text-slate-600">-</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 text-xs italic max-w-xs truncate">
                          {cust.notes || '-'}
                        </td>
                        <td
                          className="py-3.5 px-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(cust)}
                              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg transition"
                              title="Edit Customer"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCustomer(cust.id)}
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition"
                              title="Delete Customer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Nested Customer Cheques Table Directly Under Each Customer */}
                      {expanded && (
                        <tr className="bg-slate-50/90 dark:bg-slate-950/60">
                          <td colSpan={9} className="px-6 py-3 border-b border-slate-200 dark:border-slate-800">
                            <div className="pl-4 border-l-2 border-emerald-500 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                                  <Landmark className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>
                                    Cheques for {cust.name} ({custCheques.length})
                                  </span>
                                </div>
                                {custCheques.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono">
                                    <span className="text-slate-600 dark:text-slate-300">
                                      Total:{' '}
                                      <strong>
                                        {formatCurrency(totalChequeValue, currencySymbol)}
                                      </strong>
                                    </span>
                                    <span className="text-emerald-600 dark:text-emerald-400">
                                      Cleared:{' '}
                                      <strong>
                                        {formatCurrency(clearedChequeValue, currencySymbol)}
                                      </strong>
                                    </span>
                                    <span className="text-amber-600 dark:text-amber-400">
                                      Pending:{' '}
                                      <strong>
                                        {formatCurrency(pendingChequeValue, currencySymbol)}
                                      </strong>
                                    </span>
                                  </div>
                                )}
                              </div>

                              {custCheques.length === 0 ? (
                                <div className="py-2 text-xs text-slate-400 flex items-center justify-between">
                                  <span>No cheques recorded for {cust.name} yet.</span>
                                  {onAddCheque && (
                                    <button
                                      type="button"
                                      onClick={onAddCheque}
                                      className="text-emerald-600 hover:underline font-semibold"
                                    >
                                      + Record Cheque
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                                  <table className="w-full text-left border-collapse text-xs">
                                    <thead>
                                      <tr className="bg-slate-100/80 dark:bg-slate-800 text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                                        <th className="py-2 px-3">Cheque #</th>
                                        <th className="py-2 px-3">Drawee Bank Name</th>
                                        <th className="py-2 px-3">Flow Type</th>
                                        <th className="py-2 px-3">Issue Date</th>
                                        <th className="py-2 px-3">Due Date</th>
                                        <th className="py-2 px-3 text-right">Amount</th>
                                        <th className="py-2 px-3 text-center">Status</th>
                                        <th className="py-2 px-3">Notes / Ref</th>
                                        <th className="py-2 px-3 text-center">Actions</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                      {custCheques.map((chq) => (
                                        <tr
                                          key={chq.id}
                                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                        >
                                          <td className="py-2 px-3 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                            {chq.chequeNo}
                                          </td>
                                          <td className="py-2 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                            {chq.bankName}
                                          </td>
                                          <td className="py-2 px-3 whitespace-nowrap">
                                            <span
                                              className={`text-[11px] font-medium ${
                                                chq.type === 'Received'
                                                  ? 'text-emerald-600 dark:text-emerald-400'
                                                  : 'text-amber-600 dark:text-amber-400'
                                              }`}
                                            >
                                              {chq.type === 'Received'
                                                ? 'Received (Customer)'
                                                : 'Issued'}
                                            </span>
                                          </td>
                                          <td className="py-2 px-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                            {formatDate(chq.issueDate)}
                                          </td>
                                          <td className="py-2 px-3 font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                            {formatDate(chq.dueDate)}
                                          </td>
                                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                            {formatCurrency(chq.amount, currencySymbol)}
                                          </td>
                                          <td className="py-2 px-3 text-center whitespace-nowrap">
                                            <span
                                              className={`text-[11px] font-semibold ${
                                                chq.status === 'Cleared'
                                                  ? 'text-emerald-600 dark:text-emerald-400'
                                                  : chq.status === 'Pending'
                                                  ? 'text-amber-600 dark:text-amber-400'
                                                  : 'text-rose-600 dark:text-rose-400'
                                              }`}
                                            >
                                              {chq.status}
                                            </span>
                                          </td>
                                          <td className="py-2 px-3 text-slate-500 dark:text-slate-400 max-w-[180px] truncate">
                                            {chq.notes || '-'}
                                          </td>
                                          <td className="py-2 px-3 text-center whitespace-nowrap">
                                            <div className="flex items-center justify-center gap-1">
                                              {onUpdateChequeStatus && chq.status === 'Pending' && (
                                                <>
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      onUpdateChequeStatus(chq.id, 'Cleared')
                                                    }
                                                    className="px-1.5 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 rounded hover:bg-emerald-100"
                                                  >
                                                    Clear
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      onUpdateChequeStatus(chq.id, 'Bounced')
                                                    }
                                                    className="px-1.5 py-0.5 text-[10px] font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 rounded hover:bg-rose-100"
                                                  >
                                                    Bounce
                                                  </button>
                                                </>
                                              )}
                                              {onEditCheque && (
                                                <button
                                                  type="button"
                                                  onClick={() => onEditCheque(chq)}
                                                  className="p-1 text-slate-400 hover:text-blue-600 rounded"
                                                  title="Edit cheque"
                                                >
                                                  <Edit2 className="w-3.5 h-3.5" />
                                                </button>
                                              )}
                                            </div>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Cheques from Cheque Register not yet saved in Customer Master */}
      {unlinkedCustomerCheques.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-amber-200 dark:border-amber-900/60 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-amber-600" />
                <span>
                  Customer Cheques Pending Customer Master Link ({unlinkedCustomerCheques.length})
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                These received customer cheques exist in your Cheque Register for customers not yet in the Customer List above. Click &ldquo;Save to Customer List&rdquo; to attach them under that customer.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {unlinkedCustomerCheques.map((group) => (
              <div
                key={group.partyName}
                className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {group.partyName}{' '}
                    <span className="font-normal text-slate-500">
                      ({group.cheques.length} cheque{group.cheques.length === 1 ? '' : 's'} ·{' '}
                      {formatCurrency(
                        group.cheques.reduce((s, c) => s + c.amount, 0),
                        currencySymbol
                      )}
                      )
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickAddCustomerFromCheque(group.partyName)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Save to Customer List</span>
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/50 dark:bg-slate-900 text-[10px] font-mono uppercase text-slate-400 border-b border-slate-100 dark:border-slate-800">
                        <th className="py-1.5 px-3">Cheque #</th>
                        <th className="py-1.5 px-3">Drawee Bank Name</th>
                        <th className="py-1.5 px-3">Due Date</th>
                        <th className="py-1.5 px-3 text-right">Amount</th>
                        <th className="py-1.5 px-3 text-center">Status</th>
                        <th className="py-1.5 px-3">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {group.cheques.map((chq) => (
                        <tr key={chq.id}>
                          <td className="py-2 px-3 font-mono font-medium">{chq.chequeNo}</td>
                          <td className="py-2 px-3">{chq.bankName}</td>
                          <td className="py-2 px-3 font-mono">{formatDate(chq.dueDate)}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold">
                            {formatCurrency(chq.amount, currencySymbol)}
                          </td>
                          <td className="py-2 px-3 text-center font-semibold">{chq.status}</td>
                          <td className="py-2 px-3 text-slate-500">{chq.notes || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl max-w-md w-full overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-bold text-slate-800 dark:text-slate-100">
                {editingCustomer ? 'Edit Customer Profile' : 'Add New Customer'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Customer Profile Image (Defaults to Official Logo, Editable Anytime) */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center gap-3.5">
                <img
                  src={
                    isSafeImageSrc(formData.profileImageUrl)
                      ? formData.profileImageUrl
                      : DEFAULT_APP_LOGO_URL
                  }
                  alt="Customer profile preview"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = DEFAULT_APP_LOGO_URL;
                  }}
                  className="w-16 h-12 rounded-lg object-contain bg-white border border-slate-200 dark:border-slate-700 p-1 shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Customer Profile Image
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Defaults to Razeen Smart Solution logo. Customer can upload a custom photo anytime.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 rounded-md transition"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{formData.profileImageUrl ? 'Change Photo' : 'Upload Photo'}</span>
                    </button>
                    {formData.profileImageUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormData((prev) => ({ ...prev, profileImageUrl: '' }));
                          setImageError(null);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-rose-600 rounded-md transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset to Default Logo</span>
                      </button>
                    )}
                  </div>
                  {imageError && <p className="text-[11px] text-rose-600">{imageError}</p>}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">
                  Customer ID
                </label>
                <input
                  type="text"
                  required
                  readOnly
                  value={formData.customerId}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Acme Enterprises"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">
                  Mobile Number
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={15}
                  placeholder="e.g. 0771234567"
                  value={formData.mobileNumber}
                  onChange={(e) => setFormData({ ...formData, mobileNumber: e.target.value.replace(/\D/g, '') })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  placeholder="e.g. customer@example.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">
                  Billing Address
                </label>
                <textarea
                  rows={2}
                  placeholder="Street address, City"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">
                  Sales Rep
                </label>
                <select
                  value={formData.salesRep}
                  onChange={(e) => setFormData({ ...formData, salesRep: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  <option value="">Select Sales Rep (optional)</option>
                  <option value="Company">Company</option>
                  {staffList
                    .filter((staff) => /sales\s*rep|sales\s*representative/i.test(staff.designation.trim()))
                    .sort((a, b) => a.employeeName.localeCompare(b.employeeName))
                    .map((staff) => (
                      <option key={staff.id} value={staff.employeeName}>
                        {staff.employeeName}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">
                  Notes / Remarks
                </label>
                <input
                  type="text"
                  placeholder="Optional notes"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg font-medium transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium shadow-sm transition flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  {editingCustomer ? 'Save Changes' : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
