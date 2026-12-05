import React, { useState } from 'react';
import { SupplierMaster } from '../types';
import { Truck, Plus, Search, Trash2, Edit2, Phone, MapPin, Tag, Check } from 'lucide-react';

const SUPPLIER_CATEGORIES_BY_COMPANY: Record<string, string[]> = {
  'Food Products': [
    'Food Raw Materials & Ingredients', 'Grains / Rice / Flour', 'Spices & Seasonings',
    'Fresh Fruits & Vegetables', 'Meat / Poultry / Seafood', 'Dairy & Eggs',
    'Edible Oils & Fats', 'Beverages', 'Bakery & Confectionery Supplies',
    'Frozen & Processed Foods', 'Food Packaging Materials', 'Cleaning & Hygiene Supplies',
    'Food Processing Equipment', 'Cold Storage / Refrigeration', 'Food Transport / Logistics',
    'Wholesale Food Distributor', 'General Food Supplies',
  ],
  'Grocery / Retail': [
    'Food & Grocery', 'Beverages', 'Household Products', 'Personal Care',
    'Fresh Produce', 'Dairy & Bakery', 'Packaging', 'Retail Equipment', 'General Merchandise',
  ],
  'Restaurant / Food Service': [
    'Food Ingredients', 'Fresh Produce', 'Meat / Poultry / Seafood', 'Dairy & Eggs',
    'Beverages', 'Bakery Supplies', 'Food Packaging', 'Kitchen Equipment',
    'Cleaning & Hygiene', 'Restaurant Furniture', 'Gas / Fuel', 'General Restaurant Supplies',
  ],
  'Agriculture / Farming': [
    'Seeds & Planting Materials', 'Fertilizers', 'Pesticides / Crop Protection',
    'Farm Machinery & Tools', 'Animal Feed', 'Livestock / Poultry', 'Irrigation Supplies',
    'Harvest / Packaging Materials', 'Agricultural Produce', 'General Farm Supplies',
  ],
  'Manufacturing': [
    'Raw Materials', 'Components / Parts', 'Machinery & Equipment', 'Tools',
    'Packaging Materials', 'Industrial Chemicals', 'Maintenance Supplies', 'Logistics',
    'General Manufacturing Supplies',
  ],
  'Construction / Hardware': [
    'Cement & Building Materials', 'Steel / Metal', 'Timber / Wood', 'Electrical Supplies',
    'Plumbing Supplies', 'Paints & Finishes', 'Tools & Hardware', 'Safety Equipment',
    'Machinery / Equipment', 'General Construction Supplies',
  ],
  'Electronics / IT': [
    'Computer Hardware', 'Networking Equipment', 'CCTV / Security Equipment',
    'Electronic Components', 'Software / Licenses', 'Cables & Accessories',
    'Power / UPS Supplies', 'Repair Parts', 'General IT Supplies',
  ],
  'Clothing / Textiles': [
    'Fabric / Textiles', 'Garments / Apparel', 'Thread / Trims', 'Dyes / Chemicals',
    'Sewing Equipment', 'Packaging', 'Fashion Accessories', 'General Textile Supplies',
  ],
  'Pharmacy / Healthcare': [
    'Medical Supplies', 'Pharmaceutical Products', 'Healthcare Equipment',
    'Personal Protective Equipment', 'Laboratory Supplies', 'Medical Packaging',
    'Cleaning / Hygiene', 'General Healthcare Supplies',
  ],
  'Automotive / Vehicle Parts': [
    'Vehicle Spare Parts', 'Tyres & Tubes', 'Lubricants / Oils', 'Batteries',
    'Tools / Workshop Equipment', 'Vehicle Accessories', 'Fuel / Transport',
    'General Automotive Supplies',
  ],
  'Wholesale / Distribution': [
    'Goods for Resale', 'Bulk Raw Materials', 'Packaging', 'Warehousing Supplies',
    'Transport / Logistics', 'Import / Export Services', 'General Wholesale Supplies',
  ],
  'Professional Services': [
    'Accounting / Audit', 'Legal Services', 'IT / Software Services',
    'Marketing / Printing', 'Consulting', 'Maintenance / Repair', 'Transport Services',
    'Office Supplies', 'General Services',
  ],
  'General Trading': [
    'General Supplies', 'Raw Materials', 'Goods for Resale', 'Packaging',
    'Office Supplies', 'Equipment / Tools', 'Transport / Logistics', 'Other',
  ],
  Other: ['General Supplies', 'Materials', 'Services', 'Equipment', 'Other'],
};

interface SuppliersViewProps {
  suppliers: SupplierMaster[];
  onAddSupplier: (supplier: SupplierMaster) => void;
  onUpdateSupplier: (supplier: SupplierMaster) => void;
  onDeleteSupplier: (id: string) => void;
  currencySymbol: string;
  companyCategory?: string;
  onSelectEntity?: (name: string, type: 'supplier') => void;
}

export const SuppliersView: React.FC<SuppliersViewProps> = ({
  suppliers,
  onAddSupplier,
  onUpdateSupplier,
  onDeleteSupplier,
  currencySymbol,
  companyCategory = 'General Trading',
  onSelectEntity,
}) => {
  const categoryOptions = SUPPLIER_CATEGORIES_BY_COMPANY[companyCategory] || SUPPLIER_CATEGORIES_BY_COMPANY['General Trading'];
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierMaster | null>(null);

  const [formData, setFormData] = useState({
    supplierId: `SUP-${String(suppliers.length + 1).padStart(3, '0')}`,
    name: '',
    mobileNumber: '',
    category: 'General Supplies',
    address: '',
    notes: '',
  });

  const handleOpenAdd = () => {
    setEditingSupplier(null);
    setFormData({
      supplierId: `SUP-${String(suppliers.length + 1).padStart(3, '0')}`,
      name: '',
      mobileNumber: '',
      category: 'General Supplies',
      address: '',
      notes: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (sup: SupplierMaster) => {
    setEditingSupplier(sup);
    setFormData({
      supplierId: sup.supplierId,
      name: sup.name,
      mobileNumber: sup.mobileNumber || '',
      category: sup.category || 'General Supplies',
      address: sup.address || '',
      notes: sup.notes || '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    if (editingSupplier) {
      onUpdateSupplier({
        ...editingSupplier,
        ...formData,
      });
    } else {
      onAddSupplier({
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        ...formData,
      });
    }
    setIsModalOpen(false);
  };

  const filteredSuppliers = suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.supplierId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.category && s.category.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (s.mobileNumber && s.mobileNumber.includes(searchQuery))
  );

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-teal-50 text-teal-600 rounded-xl">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">Supplier Master Directory</h1>
              <p className="text-sm text-slate-500">
                Manage vendor details, categories, and linked purchase order dropdowns ({suppliers.length} total suppliers)
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-medium shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            Add Supplier
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center justify-between gap-4 bg-white p-4 rounded-xl shadow-sm border border-slate-200">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by supplier name, ID, category or mobile..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
          />
        </div>
        <div className="text-sm text-slate-500">
          Showing <span className="font-semibold text-slate-700">{filteredSuppliers.length}</span> of {suppliers.length} records
        </div>
      </div>

      {/* Suppliers Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3.5 px-4">Supplier ID</th>
                <th className="py-3.5 px-4">Supplier Name</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Mobile Number</th>
                <th className="py-3.5 px-4">Address</th>
                <th className="py-3.5 px-4">Notes</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredSuppliers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    <Truck className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">No supplier records found</p>
                    <p className="text-xs text-slate-400 mt-1">Click "Add Supplier" to create your first supplier profile.</p>
                  </td>
                </tr>
              ) : (
                filteredSuppliers.map((sup) => (
                  <tr key={sup.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-medium text-teal-600">{sup.supplierId}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-800"><button type="button" onClick={() => onSelectEntity?.(sup.name, 'supplier')} className="text-left hover:text-teal-700 hover:underline" title="Open complete supplier profile">{sup.name}</button></td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-teal-50 text-teal-700 rounded-full text-xs font-medium">
                        <Tag className="w-3 h-3" />
                        {sup.category || 'General'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {sup.mobileNumber ? (
                        <span className="inline-flex items-center gap-1.5 text-slate-600">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {sup.mobileNumber}
                        </span>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate">
                      {sup.address ? (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{sup.address}</span>
                        </span>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 text-xs italic max-w-xs truncate">
                      {sup.notes || '-'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleOpenEdit(sup)}
                          className="p-1.5 text-slate-500 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition"
                          title="Edit Supplier"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onDeleteSupplier(sup.id)}
                          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          title="Delete Supplier"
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

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
              <h3 className="font-bold text-slate-800">
                {editingSupplier ? 'Edit Supplier Profile' : 'Add New Supplier'}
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
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Supplier ID</label>
                <input
                  type="text"
                  required
                  readOnly
                  value={formData.supplierId}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Supplier Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Lanka Wholesale Traders"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Category</label>
                <input
                  type="text"
                  list="supplier-category-options"
                  required
                  placeholder="Type a category or select a suggested category"
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                />
                <datalist id="supplier-category-options">
                  {Array.from(new Set([...categoryOptions, ...Object.values(SUPPLIER_CATEGORIES_BY_COMPANY).flat(), formData.category].filter(Boolean))).map((item) => <option key={item} value={item} />)}
                </datalist>
                <p className="mt-1 text-[11px] text-slate-500">
                  Options are based on the company category: {companyCategory}.
                </p>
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
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Address</label>
                <textarea
                  rows={2}
                  placeholder="Street address, City"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 resize-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Notes / Remarks</label>
                <input
                  type="text"
                  placeholder="Optional notes"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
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
                  className="px-4 py-2 text-sm bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-medium shadow-sm transition flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  {editingSupplier ? 'Save Changes' : 'Add Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
