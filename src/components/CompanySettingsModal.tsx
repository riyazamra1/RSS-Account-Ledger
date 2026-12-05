import React, { useState, useEffect, useRef } from 'react';
import { CompanyProfile, COMPANY_CATEGORIES } from '../types';
import { X, RotateCcw, Save, Upload, Trash2, Image as ImageIcon } from 'lucide-react';
import { RSSLogo } from './RSSLogo';

interface CompanySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  company: CompanyProfile;
  onSave: (updated: CompanyProfile) => void;
  onResetData: () => void;
  currency: string;
}

/**
 * Resize uploaded logo image safely on an offscreen canvas so it stays crisp
 * in Header, A4 Print, and jsPDF exports while keeping localStorage fast.
 */
function resizeImageToDataUrl(file: File, maxDim = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Empty image data.'));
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
          // Export as PNG to preserve transparency & full jsPDF compatibility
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

export const CompanySettingsModal: React.FC<CompanySettingsModalProps> = ({
  isOpen,
  onClose,
  company,
  onSave,
  onResetData,
  currency,
}) => {
  const [category, setCategory] = useState(company.category || 'General Trading');
  const [name, setName] = useState(company.name);
  const [tagline, setTagline] = useState(company.tagline);
  const [taxId, setTaxId] = useState(company.taxId);
  const [address, setAddress] = useState(company.address);
  const [phone, setPhone] = useState(company.phone);
  const [email, setEmail] = useState(company.email);
  const [openingCash, setOpeningCash] = useState(company.openingCash);
  const [openingBank, setOpeningBank] = useState(company.openingBank);
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>(company.logoDataUrl);
  const [logoError, setLogoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setCategory(company.category || 'General Trading');
      setName(company.name);
      setTagline(company.tagline);
      setTaxId(company.taxId);
      setAddress(company.address);
      setPhone(company.phone);
      setEmail(company.email);
      setOpeningCash(company.openingCash);
      setOpeningBank(company.openingBank);
      setLogoDataUrl(company.logoDataUrl);
      setLogoError(null);
    }
  }, [company, isOpen]);

  if (!isOpen) return null;

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setLogoError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setLogoError('Please choose an image file (PNG, JPG, WebP, or SVG).');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoError('Image is too large. Please select an image smaller than 5 MB.');
      e.target.value = '';
      return;
    }

    try {
      const processed = await resizeImageToDataUrl(file, 256);
      setLogoDataUrl(processed);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Failed to load selected image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...company,
      category,
      name,
      tagline,
      taxId,
      address,
      phone,
      email,
      openingCash: Number(openingCash) || 0,
      openingBank: Number(openingBank) || 0,
      chequeNumberPrefix: 'CHQ-',
      logoDataUrl: logoDataUrl || undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 shadow-xl relative max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <RSSLogo size={40} customLogoUrl={logoDataUrl} />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Company Profile &amp; Opening Balances
              </h2>
              <p className="text-xs text-slate-500">
                Configure company logo, letterhead &amp; opening cash/bank balances
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="py-4 overflow-y-auto space-y-4 flex-1 text-xs">
          {/* Company Logo / Profile Image Upload */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <RSSLogo size={56} customLogoUrl={logoDataUrl} />
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Company Profile Image / Logo</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Appears in the top navigation bar, A4 printed invoices, vouchers, and PDF reports.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-md transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{logoDataUrl ? 'Change Custom Logo' : 'Upload Custom Logo'}</span>
                  </button>
                  {logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogoDataUrl(undefined);
                        setLogoError(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Use Default Logo</span>
                    </button>
                  )}
                </div>
                {logoError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400">{logoError}</p>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Company Category *
            </label>
            <select
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
            >
              {COMPANY_CATEGORIES.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              This category controls the supplier categories available in the Supplier Directory.
            </p>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Company / Business Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md font-semibold text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tagline / Subtitle
            </label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tax ID / GSTIN
              </label>
              <input
                type="text"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone Number
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={15}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Business Address
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>
          </div>

          {/* Opening Balances */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700 space-y-3">
            <span className="font-bold text-slate-900 dark:text-slate-100 block">
              Initial Ledger Opening Balances
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Opening Cash in Hand ({currency})
                </label>
                <input
                  type="number"
                  placeholder="0.00"
                  value={openingCash === 0 ? '' : openingCash}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setOpeningCash(e.target.value === '' ? 0 : Number(e.target.value))}
                  className="w-full px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Opening Bank Balance ({currency})
                </label>
                <input
                  type="number"
                  placeholder="0.00"
                  value={openingBank === 0 ? '' : openingBank}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setOpeningBank(e.target.value === '' ? 0 : Number(e.target.value))}
                  className="w-full px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-md"
                />
              </div>
            </div>
          </div>

          {/* Clear All Data / Start Fresh Action */}
          <div className="pt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Clear all ledger entries and start completely fresh? (This action will be recorded in Activity History.)'
                  )
                ) {
                  onResetData();
                  onClose();
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs text-rose-600 hover:text-rose-700 font-medium py-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear All Data (Start Fresh)</span>
            </button>
          </div>

          {/* Footer Submit */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-2xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
