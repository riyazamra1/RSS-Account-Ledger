import React, { useEffect, useState } from 'react';
import { CompanyProfile } from '../types';
import { formatCurrency, formatDate, formatDateTime, numberToWords } from '../utils/formatters';
import {
  PrintableDocument,
  PdfOrientation,
  PdfPaperSize,
  GeneratedPdfResult,
  PdfCompanyDetailsOptions,
  generateAndSavePdf,
  getDefaultOrientation,
  getDocumentMeta,
} from '../utils/pdfExporter';
import {
  X,
  Printer,
  FileDown,
  Loader2,
  CheckCircle2,
  Copy,
  Check,
  Download,
} from 'lucide-react';

import { RSSLogo } from './RSSLogo';

interface PrintVoucherModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentData: PrintableDocument | null;
  company: CompanyProfile;
  currency: string;
  onPdfGenerated?: (fileName: string, docTitle: string) => void;
  onPrinted?: (docTitle: string) => void;
}

export const PrintVoucherModal: React.FC<PrintVoucherModalProps> = ({
  isOpen,
  onClose,
  documentData,
  company,
  currency,
  onPdfGenerated,
  onPrinted,
}) => {
  const [orientation, setOrientation] = useState<PdfOrientation>('portrait');
  const [paperSize, setPaperSize] = useState<PdfPaperSize>('a4');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfResult, setPdfResult] = useState<GeneratedPdfResult | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showEmptyColumns, setShowEmptyColumns] = useState(false);
  const [companyDetailsToShow, setCompanyDetailsToShow] = useState<PdfCompanyDetailsOptions>({
    logo: true,
    name: true,
    tagline: true,
    address: true,
    phone: true,
    email: true,
    taxId: true,
  });
  const companyDetailOptions: Array<{ key: keyof PdfCompanyDetailsOptions; label: string }> = [
    { key: 'logo', label: 'Logo' },
    { key: 'name', label: 'Company name' },
    { key: 'tagline', label: 'Tagline' },
    { key: 'address', label: 'Address' },
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email' },
    { key: 'taxId', label: 'Tax / Registration ID' },
  ];

  // Sync default orientation and clear stale download state when document changes
  useEffect(() => {
    if (documentData) {
      setOrientation(getDefaultOrientation(documentData));
    }
    setPdfError(null);
    setCopiedLink(false);
    setShowEmptyColumns(false);
    setPdfResult((prev) => {
      if (prev?.blobUrl) {
        URL.revokeObjectURL(prev.blobUrl);
      }
      return null;
    });
  }, [documentData, isOpen]);

  // Mark body while open so @media print isolates only this modal document
  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('printing-modal-document');
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('printing-modal-document');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Cleanup blob URL on unmount
  useEffect(() => {
    return () => {
      if (pdfResult?.blobUrl) {
        URL.revokeObjectURL(pdfResult.blobUrl);
      }
    };
  }, [pdfResult]);

  if (!isOpen || !documentData) return null;

  const meta = getDocumentMeta(documentData);
  const isWideReport =
    documentData.type === 'dayBookReport' ||
    documentData.type === 'monthlyReport' ||
    documentData.type === 'budgetReport' ||
    documentData.type === 'executiveReport' ||
    documentData.type === 'historyReport' ||
    documentData.type === 'entityStatement';

  const dayBookData = documentData.type === 'dayBookReport' ? documentData.data : null;
  const dayBookRows = dayBookData?.rows || [];
  const hasDayBookValue = (key: 'cashIn' | 'cashOut' | 'bankIn' | 'bankOut') =>
    dayBookRows.some((row) => Number(row[key] || 0) !== 0);
  const hasDayBookBalance = (key: 'calculatedCashBal' | 'calculatedBankBal', opening: number, closing: number) =>
    opening !== 0 || closing !== 0 || dayBookRows.some((row) => Number(row[key] || 0) !== 0);
  const showDayBookParty = showEmptyColumns || dayBookRows.some((row) => Boolean(row.partyName?.trim()));
  const showDayBookType = showEmptyColumns || dayBookRows.some((row) => Boolean(row.accountType));
  const showCashIn = showEmptyColumns || hasDayBookValue('cashIn');
  const showCashOut = showEmptyColumns || hasDayBookValue('cashOut');
  const showCashBal = showEmptyColumns || Boolean(dayBookData && hasDayBookBalance('calculatedCashBal', dayBookData.openingCash, dayBookData.closingCash));
  const showBankIn = showEmptyColumns || hasDayBookValue('bankIn');
  const showBankOut = showEmptyColumns || hasDayBookValue('bankOut');
  const showBankBal = showEmptyColumns || Boolean(dayBookData && hasDayBookBalance('calculatedBankBal', dayBookData.openingBank, dayBookData.closingBank));

  const handlePrint = () => {
    onPrinted?.(meta.title);
    window.print();
  };

  const handleSaveAsPdf = async () => {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    setPdfError(null);
    try {
      const result = await generateAndSavePdf(documentData, company, currency, {
        orientation,
        paperSize,
        showEmptyColumns,
        companyDetails: companyDetailsToShow,
      });
      setPdfResult((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return result;
      });
      onPdfGenerated?.(result.fileName, meta.title);
    } catch (err) {
      console.error('PDF generation failed:', err);
      setPdfError('Could not generate PDF. Please try again or use Print.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleCopyShareLink = async () => {
    if (!pdfResult?.serverUrl) return;
    try {
      const fullUrl = `${window.location.origin}${pdfResult.serverUrl}`;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setPdfError('Clipboard unavailable — use the Download PDF button instead.');
    }
  };

  return (
    <div
      className="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Print and Save as PDF: ${meta.title}`}
    >
      <style>{`
        @media print {
          @page {
            size: ${paperSize === 'a4' ? 'A4' : 'letter'} ${orientation};
            margin: 10mm;
          }
          body {
            visibility: hidden;
            background: white !important;
          }
          .print-modal-root, .print-modal-root * {
            visibility: visible;
          }
          .print-modal-root {
            position: fixed !important;
            inset: 0 !important;
            background: white !important;
            padding: 0 !important;
            margin: 0 !important;
            z-index: 99999 !important;
            display: block !important;
          }
          .no-print {
            display: none !important;
          }
          .print-modal-shell {
            max-width: none !important;
            max-height: none !important;
            border: none !important;
            box-shadow: none !important;
            width: 100% !important;
            height: 100% !important;
            overflow: visible !important;
          }
          #printable-document-canvas {
            overflow: visible !important;
            padding: 0 !important;
          }
        }
      `}</style>
      <div
        className={`print-modal-shell bg-white text-slate-900 border border-slate-200 rounded-xl w-full shadow-2xl relative max-h-[94vh] flex flex-col overflow-hidden transition-all duration-200 ${
          orientation === 'landscape' ? 'max-w-6xl' : isWideReport ? 'max-w-5xl' : 'max-w-2xl'
        }`}
      >
        {/* Top Print & PDF Action Bar (Hidden when printing) */}
        <div className="no-print px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 truncate">
              {meta.title}
            </h2>
            <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
              <span>Print &amp; PDF Preview</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{meta.refNo}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Paper Size Selector */}
            <select
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value as PdfPaperSize)}
              aria-label="PDF paper size"
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            >
              <option value="a4">A4</option>
              <option value="letter">Letter</option>
            </select>

            {documentData.type === 'dayBookReport' && (
              <label className="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={showEmptyColumns}
                  onChange={(e) => setShowEmptyColumns(e.target.checked)}
                  className="accent-emerald-600"
                />
                Show empty columns
              </label>
            )}

            {/* Orientation Segmented Switch */}
            <div
              className="inline-flex items-center p-0.5 bg-slate-200/80 rounded-md text-xs"
              role="group"
              aria-label="PDF page orientation"
            >
              {(['portrait', 'landscape'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setOrientation(mode)}
                  className={`px-2.5 py-1 rounded capitalize font-medium transition-colors whitespace-nowrap shrink-0 ${
                    orientation === mode
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {/* Primary CTA: Save as PDF */}
            <button
              type="button"
              onClick={handleSaveAsPdf}
              disabled={isGeneratingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1"
            >
              {isGeneratingPdf ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating PDF...</span>
                </>
              ) : (
                <>
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Save as PDF</span>
                </>
              )}
            </button>

            {/* Secondary CTA: Direct Print */}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-md transition-colors"
              aria-label="Close print preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="no-print px-5 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px]">
          <span className="font-semibold text-slate-700 whitespace-nowrap">Company details in PDF:</span>
          {companyDetailOptions.map((option) => (
            <label key={option.key} className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={companyDetailsToShow[option.key] ?? true}
                onChange={(e) => setCompanyDetailsToShow((current) => ({
                  ...current,
                  [option.key]: e.target.checked,
                }))}
                className="accent-emerald-600"
              />
              {option.label}
            </label>
          ))}
        </div>

        {/* Post-Export Ready Bar with Direct Download & Shareable Link (Hidden when printing) */}
        {pdfResult && (
          <div className="no-print px-5 py-2.5 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
            <div className="flex items-center gap-2 min-w-0 text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-semibold truncate">{pdfResult.fileName}</span>
              <span className="text-emerald-700/70" aria-hidden="true">·</span>
              <span className="text-emerald-800 whitespace-nowrap tabular-nums">
                {pdfResult.pageCount} {pdfResult.pageCount === 1 ? 'page' : 'pages'} ready
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={pdfResult.serverUrl || pdfResult.blobUrl}
                download={pdfResult.fileName}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </a>
              {pdfResult.serverUrl && (
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100/60 rounded-md transition-colors whitespace-nowrap"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Copy Share Link</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}

        {pdfError && (
          <div className="no-print px-5 py-2 bg-rose-50 border-b border-rose-200 text-xs text-rose-700 shrink-0">
            {pdfError}
          </div>
        )}

        {/* Printable Document Paper Canvas */}
        <div
          id="printable-document-canvas"
          className="p-6 sm:p-8 bg-white overflow-y-auto space-y-6 flex-1 text-xs"
        >
          {/* Official Company Letterhead */}
          <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row justify-between items-start gap-4">
            <div className="flex items-start gap-3 min-w-0">
              {companyDetailsToShow.logo && (
                <RSSLogo size={42} className="shrink-0 mt-0.5" customLogoUrl={company.logoDataUrl} />
              )}
              <div className="min-w-0">
                {companyDetailsToShow.name && (
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 uppercase">
                    {company.name}
                  </h1>
                )}
                {companyDetailsToShow.tagline && company.tagline && (
                  <p className="text-slate-600 text-xs mt-0.5">{company.tagline}</p>
                )}
                {companyDetailsToShow.address && company.address && (
                  <p className="text-slate-500 text-[11px] mt-1">{company.address}</p>
                )}
                {(companyDetailsToShow.phone && company.phone || companyDetailsToShow.email && company.email) && (
                  <p className="text-slate-500 text-[11px]">
                    {companyDetailsToShow.phone && company.phone ? `Phone: ${company.phone}` : ''}
                    {companyDetailsToShow.phone && company.phone && companyDetailsToShow.email && company.email ? ' · ' : ''}
                    {companyDetailsToShow.email && company.email ? `Email: ${company.email}` : ''}
                  </p>
                )}
                {companyDetailsToShow.taxId && company.taxId && (
                  <p className="text-slate-700 font-mono text-[11px] font-semibold mt-0.5">
                    {company.taxId}
                  </p>
                )}
              </div>
            </div>
            <div className="sm:text-right shrink-0">
              <span className="inline-block px-3 py-1 bg-slate-900 text-white font-bold text-[11px] uppercase tracking-wider rounded-xs">
                {meta.badge}
              </span>
              <p className="font-mono text-xs text-slate-900 font-semibold mt-2 tabular-nums">
                Date: {meta.dateStr}
              </p>
              <p className="font-mono text-xs text-slate-600 tabular-nums">
                Ref: {meta.refNo}
              </p>
            </div>
          </div>

          {/* 1. DAY BOOK VOUCHER */}
          {documentData.type === 'voucher' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-md border border-slate-200">
                <div>
                  <span className="text-slate-500 block text-[11px] font-semibold">Party / Payee</span>
                  <span className="text-sm font-bold text-slate-900">{documentData.data.partyName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] font-semibold">Voucher Category</span>
                  <span className="text-xs font-semibold text-slate-800">{documentData.data.accountType}</span>
                </div>
              </div>

              <div>
                <span className="text-slate-500 block text-[11px] font-semibold mb-1">
                  Particulars &amp; Description
                </span>
                <p className="p-3 bg-slate-50 rounded-md border border-slate-200 text-slate-800 font-medium">
                  {documentData.data.particulars}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 bg-slate-50 rounded-md border border-slate-200">
                  <span className="text-slate-500 block text-[11px] font-semibold">
                    Payment Breakdown
                  </span>
                  <div className="mt-1.5 space-y-1 font-mono tabular-nums">
                    {documentData.data.cashIn > 0 && (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600">Cash Received:</span>
                        <span className="font-semibold text-emerald-700">
                          {formatCurrency(documentData.data.cashIn, currency)}
                        </span>
                      </div>
                    )}
                    {documentData.data.cashOut > 0 && (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600">Cash Paid:</span>
                        <span className="font-semibold text-rose-700">
                          {formatCurrency(documentData.data.cashOut, currency)}
                        </span>
                      </div>
                    )}
                    {documentData.data.bankIn > 0 && (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600">Bank Deposit:</span>
                        <span className="font-semibold text-emerald-700">
                          {formatCurrency(documentData.data.bankIn, currency)}
                        </span>
                      </div>
                    )}
                    {documentData.data.bankOut > 0 && (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600">Bank Transfer:</span>
                        <span className="font-semibold text-rose-700">
                          {formatCurrency(documentData.data.bankOut, currency)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-3.5 bg-slate-900 text-white rounded-md flex flex-col justify-center">
                  <span className="text-slate-300 text-[11px] font-medium">
                    Total Amount Transacted
                  </span>
                  <span className="text-lg font-bold font-mono tabular-nums mt-0.5">
                    {formatCurrency(
                      documentData.data.cashIn ||
                        documentData.data.cashOut ||
                        documentData.data.bankIn ||
                        documentData.data.bankOut,
                      currency
                    )}
                  </span>
                </div>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md text-slate-700 italic text-[11px]">
                <strong className="not-italic text-slate-900">Amount in words:</strong>{' '}
                {numberToWords(
                  documentData.data.cashIn ||
                    documentData.data.cashOut ||
                    documentData.data.bankIn ||
                    documentData.data.bankOut
                )}
              </div>
            </div>
          )}

          {/* 2. SALES TAX INVOICE */}
          {documentData.type === 'invoice' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-md border border-slate-200">
                <div>
                  <span className="text-slate-500 block text-[11px] font-semibold">
                    Billed To (Customer)
                  </span>
                  <span className="text-sm font-bold text-slate-900">
                    {documentData.data.customerName}
                  </span>
                  <span className="text-xs text-slate-500 block mt-0.5">
                    Phone: {documentData.data.contactNo || '—'}
                  </span>
                </div>
                <div className="sm:text-right">
                  <span className="text-slate-500 block text-[11px] font-semibold">
                    Payment Status &amp; Due Date
                  </span>
                  <span className="text-sm font-bold text-slate-900">
                    {documentData.data.paymentStatus}
                  </span>
                  <span className="text-xs font-mono text-slate-500 block mt-0.5">
                    Due: {formatDate(documentData.data.dueDate)}
                  </span>
                </div>
              </div>

              <table className="w-full text-left border-collapse border border-slate-200">
                <thead className="bg-slate-900 text-white font-semibold">
                  <tr>
                    <th className="py-2 px-3 border-r border-slate-700">Items / Product Description</th>
                    <th className="py-2 px-3 border-r border-slate-700 text-right">Qty</th>
                    <th className="py-2 px-3 border-r border-slate-700 text-right">Rate</th>
                    <th className="py-2 px-3 border-r border-slate-700 text-right">Subtotal</th>
                    <th className="py-2 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-3 px-3 border-r border-slate-200 font-medium">
                      {documentData.data.itemsDescription}
                    </td>
                    <td className="py-3 px-3 border-r border-slate-200 text-right font-mono tabular-nums">
                      {documentData.data.quantity}
                    </td>
                    <td className="py-3 px-3 border-r border-slate-200 text-right font-mono tabular-nums">
                      {formatCurrency(documentData.data.unitPrice, currency)}
                    </td>
                    <td className="py-3 px-3 border-r border-slate-200 text-right font-mono tabular-nums">
                      {formatCurrency(documentData.data.subtotal, currency)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold">
                      {formatCurrency(documentData.data.totalAmount, currency)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                <div className="text-[11px] text-slate-600 italic max-w-sm">
                  <strong className="not-italic text-slate-800 block mb-0.5">Amount in words:</strong>
                  {numberToWords(documentData.data.totalAmount)}
                </div>
                <div className="w-full sm:w-64 space-y-1.5 text-xs bg-slate-50 p-3.5 rounded-md border border-slate-200">
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(documentData.data.subtotal, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tax ({documentData.data.taxPercent}%):</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(documentData.data.taxAmount, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between font-bold border-t border-slate-200 pt-1.5 text-sm">
                    <span>Total Amount:</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(documentData.data.totalAmount, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>Amount Paid:</span>
                    <span className="font-mono tabular-nums font-semibold">
                      {formatCurrency(documentData.data.amountPaid, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-amber-700 font-bold border-t border-slate-200 pt-1.5">
                    <span>Balance Due:</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(documentData.data.balanceDue, currency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 3. SUPPLIER PURCHASE BILL VOUCHER */}
          {documentData.type === 'purchaseBill' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-md border border-slate-200">
                <div>
                  <span className="text-slate-500 block text-[11px] font-semibold">
                    Supplier / Vendor
                  </span>
                  <span className="text-sm font-bold text-slate-900">
                    {documentData.data.supplierName}
                  </span>
                  <span className="text-xs text-slate-500 block mt-0.5">
                    Category: {documentData.data.category}
                  </span>
                </div>
                <div className="sm:text-right">
                  <span className="text-slate-500 block text-[11px] font-semibold">
                    Settlement Status
                  </span>
                  <span className="text-sm font-bold text-slate-900">
                    {documentData.data.paymentStatus}
                  </span>
                  <span className="text-xs text-slate-500 block mt-0.5">
                    Mode: {documentData.data.paymentMode} · Due: {formatDate(documentData.data.dueDate)}
                  </span>
                </div>
              </div>

              <table className="w-full text-left border-collapse border border-slate-200">
                <thead className="bg-slate-900 text-white font-semibold">
                  <tr>
                    <th className="py-2 px-3 border-r border-slate-700">Goods / Bill Description</th>
                    <th className="py-2 px-3 border-r border-slate-700 text-right">Bill Amount</th>
                    <th className="py-2 px-3 border-r border-slate-700 text-right">Amount Paid</th>
                    <th className="py-2 px-3 text-right">Balance Due</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-3 px-3 border-r border-slate-200 font-medium">
                      {documentData.data.itemsDescription}
                    </td>
                    <td className="py-3 px-3 border-r border-slate-200 text-right font-mono tabular-nums font-bold">
                      {formatCurrency(documentData.data.totalAmount, currency)}
                    </td>
                    <td className="py-3 px-3 border-r border-slate-200 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatCurrency(documentData.data.amountPaid, currency)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-rose-700">
                      {formatCurrency(documentData.data.balanceDue, currency)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md text-slate-700 italic text-[11px]">
                <strong className="not-italic text-slate-900">Bill Total in words:</strong>{' '}
                {numberToWords(documentData.data.totalAmount)}
              </div>
            </div>
          )}

          {/* 4. STAFF SALARY PAY SLIP */}
          {documentData.type === 'salarySlip' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-md border border-slate-200">
                <div>
                  <span className="text-slate-500 block text-[11px] font-semibold">Staff Name</span>
                  <span className="text-sm font-bold text-slate-900">
                    {documentData.data.employeeName}
                  </span>
                  <span className="text-xs text-slate-500 block">
                    ID: {documentData.data.employeeId} · Role: {documentData.data.designation}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] font-semibold">Pay Period</span>
                  <span className="text-xs font-semibold text-slate-800">
                    {formatDate(documentData.data.monthYear)}
                  </span>
                  <span className="text-xs text-slate-500 block">
                    Attendance: {documentData.data.attendanceDays} Days · Mode:{' '}
                    {documentData.data.paymentMode}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 bg-slate-50 rounded-md border border-slate-200 space-y-2">
                  <span className="font-bold text-slate-800 block border-b border-slate-200 pb-1">
                    Earnings (Daily-Based)
                  </span>
                  <div className="flex justify-between gap-2">
                    <span>
                      Daily Wage (
                      {formatCurrency(
                        documentData.data.dailyRate ||
                          Math.round(
                            documentData.data.baseSalary /
                              Math.max(1, documentData.data.attendanceDays)
                          ),
                        currency
                      )}{' '}
                      × {documentData.data.attendanceDays}d):
                    </span>
                    <span className="font-mono tabular-nums font-semibold">
                      {formatCurrency(documentData.data.baseSalary, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 text-emerald-700">
                    <span>Overtime &amp; Performance Bonus:</span>
                    <span className="font-mono tabular-nums font-semibold">
                      +{formatCurrency(documentData.data.overtimeBonus, currency)}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-md border border-slate-200 space-y-2">
                  <span className="font-bold text-slate-800 block border-b border-slate-200 pb-1">
                    Deductions
                  </span>
                  <div className="flex justify-between gap-2 text-rose-700">
                    <span>Advances / Deductions:</span>
                    <span className="font-mono tabular-nums font-semibold">
                      -{formatCurrency(documentData.data.advanceDeductions, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 text-amber-700">
                    <span>Staff Loan Deduction (Credited to Loan):</span>
                    <span className="font-mono tabular-nums font-semibold">
                      -{formatCurrency(documentData.data.loanDeductions || 0, currency)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 bg-slate-900 text-white rounded-md flex justify-between items-center">
                <span className="font-bold uppercase tracking-wide">Net Salary Disbursed</span>
                <span className="text-lg font-bold font-mono tabular-nums">
                  {formatCurrency(documentData.data.netPayable, currency)}
                </span>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md text-slate-700 italic text-[11px]">
                <strong className="not-italic text-slate-900">Net Pay in words:</strong>{' '}
                {numberToWords(documentData.data.netPayable)}
              </div>
            </div>
          )}

          {/* 5. DAILY EXPENSE VOUCHER */}
          {documentData.type === 'expenseVoucher' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-md border border-slate-200">
                <div>
                  <span className="text-slate-500 block text-[11px] font-semibold">Paid To</span>
                  <span className="text-sm font-bold text-slate-900">
                    {documentData.data.paidTo}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] font-semibold">Category</span>
                  <span className="text-xs font-semibold text-slate-800">
                    {documentData.data.category}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] font-semibold">
                    Mode &amp; Approval
                  </span>
                  <span className="text-xs text-slate-700 block">
                    {documentData.data.paymentMode} · Approved by {documentData.data.approvedBy}
                  </span>
                </div>
              </div>

              <table className="w-full text-left border-collapse border border-slate-200">
                <thead className="bg-slate-900 text-white font-semibold">
                  <tr>
                    <th className="py-2 px-3 border-r border-slate-700">Expense Description / Purpose</th>
                    <th className="py-2 px-3 text-right w-40">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-3 px-3 border-r border-slate-200 font-medium">
                      {documentData.data.description}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-rose-700">
                      {formatCurrency(documentData.data.amount, currency)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md text-slate-700 italic text-[11px]">
                <strong className="not-italic text-slate-900">Amount in words:</strong>{' '}
                {numberToWords(documentData.data.amount)}
              </div>
            </div>
          )}

          {/* 6. MONTHLY FINANCIAL PERFORMANCE REPORT */}
          {documentData.type === 'monthlyReport' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Total Sales Revenue</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-emerald-700">
                    {formatCurrency(documentData.data.totals.salesRevenue, currency)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Net Cash Flow</span>
                  <span
                    className={`font-mono tabular-nums text-sm font-bold ${
                      documentData.data.totals.netCashFlow >= 0
                        ? 'text-blue-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {documentData.data.totals.netCashFlow >= 0 ? '+' : ''}
                    {formatCurrency(documentData.data.totals.netCashFlow, currency)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Daily Expenses</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-rose-700">
                    {formatCurrency(documentData.data.totals.expensesTotal, currency)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Net Operating Surplus</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                    {formatCurrency(documentData.data.totals.netSurplus, currency)}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse border border-slate-200 text-[11px]">
                  <thead className="bg-slate-900 text-white font-semibold">
                    <tr>
                      <th className="py-2 px-2">
                        {documentData.data.granularity === 'daily'
                          ? 'Date'
                          : documentData.data.granularity === 'yearly'
                          ? 'Year'
                          : 'Month'}
                      </th>
                      <th className="py-2 px-2 text-right">Sales</th>
                      <th className="py-2 px-2 text-right">
                        {documentData.data.granularity === 'daily'
                          ? 'DoD'
                          : documentData.data.granularity === 'yearly'
                          ? 'YoY'
                          : 'MoM'}
                      </th>
                      <th className="py-2 px-2 text-right">Purchases</th>
                      <th className="py-2 px-2 text-right">Salary</th>
                      <th className="py-2 px-2 text-right">Inflow</th>
                      <th className="py-2 px-2 text-right">Outflow</th>
                      <th className="py-2 px-2 text-right">Net Cash</th>
                      <th className="py-2 px-2 text-right">Expenses</th>
                      <th className="py-2 px-2 text-right">Net Surplus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {documentData.data.monthlyRows.map((row) => (
                      <tr key={row.monthKey} className="even:bg-slate-50">
                        <td className="py-2 px-2 font-semibold text-slate-900 whitespace-nowrap">
                          {row.monthLabel}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                          {formatCurrency(row.salesRevenue, currency)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {row.salesMoM !== null
                            ? `${row.salesMoM >= 0 ? '+' : ''}${row.salesMoM.toFixed(1)}%`
                            : '—'}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCurrency(row.purchasesTotal || 0, currency)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCurrency(row.salaryTotal || 0, currency)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCurrency(row.dayBookInflow, currency)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCurrency(row.dayBookOutflow, currency)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                          {row.netCashFlow >= 0 ? '+' : ''}
                          {formatCurrency(row.netCashFlow, currency)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-rose-700 whitespace-nowrap">
                          {formatCurrency(row.expensesTotal, currency)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-bold whitespace-nowrap">
                          {formatCurrency(row.netSurplus, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-100 font-bold border-t-2 border-slate-300">
                    <tr>
                      <td className="py-2 px-2">
                        Totals ({documentData.data.monthlyRows.length}{' '}
                        {documentData.data.granularity === 'daily'
                          ? 'd'
                          : documentData.data.granularity === 'yearly'
                          ? 'yr'
                          : 'mo'}
                        )
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-emerald-700">
                        {formatCurrency(documentData.data.totals.salesRevenue, currency)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono">—</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {formatCurrency(documentData.data.totals.purchasesTotal || 0, currency)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {formatCurrency(documentData.data.totals.salaryTotal || 0, currency)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {formatCurrency(documentData.data.totals.dayBookInflow, currency)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {formatCurrency(documentData.data.totals.dayBookOutflow, currency)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {documentData.data.totals.netCashFlow >= 0 ? '+' : ''}
                        {formatCurrency(documentData.data.totals.netCashFlow, currency)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-rose-700">
                        {formatCurrency(documentData.data.totals.expensesTotal, currency)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {formatCurrency(documentData.data.totals.netSurplus, currency)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {documentData.data.expenseCategories.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold text-slate-900 mb-2">
                    Expense Breakdown by Category
                    {documentData.data.selectedMonthLabel
                      ? ` (${documentData.data.selectedMonthLabel})`
                      : ` (${documentData.data.periodLabel})`}
                  </h3>
                  <table className="w-full text-left border-collapse border border-slate-200 text-[11px]">
                    <thead className="bg-slate-100 font-semibold text-slate-700">
                      <tr>
                        <th className="py-1.5 px-2.5">Category</th>
                        <th className="py-1.5 px-2.5 text-right">Vouchers</th>
                        <th className="py-1.5 px-2.5 text-right">Share</th>
                        <th className="py-1.5 px-2.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {documentData.data.expenseCategories.map((cat) => (
                        <tr key={cat.category}>
                          <td className="py-1.5 px-2.5 font-medium">{cat.category}</td>
                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                            {cat.count}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                            {cat.sharePercent.toFixed(1)}%
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                            {formatCurrency(cat.amount, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 7. DAY BOOK LEDGER STATEMENT */}
          {documentData.type === 'dayBookReport' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Opening Cash</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                    {formatCurrency(documentData.data.openingCash, currency)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Opening Bank</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                    {formatCurrency(documentData.data.openingBank, currency)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Closing Cash Balance</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-emerald-700">
                    {formatCurrency(documentData.data.closingCash, currency)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Closing Bank Balance</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-blue-700">
                    {formatCurrency(documentData.data.closingBank, currency)}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse border border-slate-200 text-[11px]">
                  <thead className="bg-slate-900 text-white font-semibold">
                    <tr>
                      <th className="py-2 px-2">Date</th>
                      <th className="py-2 px-2">Voucher #</th>
                      <th className="py-2 px-2">Particulars</th>
                      {showDayBookParty && <th className="py-2 px-2">Party</th>}
                      {showDayBookType && <th className="py-2 px-2">Type</th>}
                      {showCashIn && <th className="py-2 px-2 text-right">Cash In</th>}
                      {showCashOut && <th className="py-2 px-2 text-right">Cash Out</th>}
                      {showCashBal && <th className="py-2 px-2 text-right">Cash Bal</th>}
                      {showBankIn && <th className="py-2 px-2 text-right">Bank In</th>}
                      {showBankOut && <th className="py-2 px-2 text-right">Bank Out</th>}
                      {showBankBal && <th className="py-2 px-2 text-right">Bank Bal</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr className="bg-slate-50 italic text-slate-600">
                      <td className="py-1.5 px-2">—</td>
                      <td className="py-1.5 px-2 font-mono font-semibold">OPENING</td>
                      <td className="py-1.5 px-2" colSpan={showDayBookParty ? 2 : 1}>
                        Opening Cash &amp; Bank Reserves
                      </td>
                      {showDayBookType && <td className="py-1.5 px-2">Capital</td>}
                      {showCashIn && <td className="py-1.5 px-2 text-right">—</td>}
                      {showCashOut && <td className="py-1.5 px-2 text-right">—</td>}
                      {showCashBal && <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatCurrency(documentData.data.openingCash, currency)}
                      </td>}
                      {showBankIn && <td className="py-1.5 px-2 text-right">—</td>}
                      {showBankOut && <td className="py-1.5 px-2 text-right">—</td>}
                      {showBankBal && <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatCurrency(documentData.data.openingBank, currency)}
                      </td>}
                    </tr>
                    {documentData.data.rows.map((row) => (
                      <tr key={row.id} className="even:bg-slate-50/70">
                        <td className="py-1.5 px-2 font-mono whitespace-nowrap">
                          {formatDate(row.date)}
                        </td>
                        <td className="py-1.5 px-2 font-mono font-semibold whitespace-nowrap">
                          {row.voucherNo}
                        </td>
                        <td className="py-1.5 px-2 max-w-[200px] truncate">{row.particulars}</td>
                        {showDayBookParty && <td className="py-1.5 px-2 whitespace-nowrap">{row.partyName}</td>}
                        {showDayBookType && <td className="py-1.5 px-2 whitespace-nowrap">{row.accountType}</td>}
                        {showCashIn && <td className="py-1.5 px-2 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                          {row.cashIn > 0 ? formatCurrency(row.cashIn, currency) : '—'}
                        </td>}
                        {showCashOut && <td className="py-1.5 px-2 text-right font-mono tabular-nums text-rose-700 whitespace-nowrap">
                          {row.cashOut > 0 ? formatCurrency(row.cashOut, currency) : '—'}
                        </td>}
                        {showCashBal && <td className="py-1.5 px-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                          {formatCurrency(row.calculatedCashBal, currency)}
                        </td>}
                        {showBankIn && <td className="py-1.5 px-2 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                          {row.bankIn > 0 ? formatCurrency(row.bankIn, currency) : '—'}
                        </td>}
                        {showBankOut && <td className="py-1.5 px-2 text-right font-mono tabular-nums text-rose-700 whitespace-nowrap">
                          {row.bankOut > 0 ? formatCurrency(row.bankOut, currency) : '—'}
                        </td>}
                        {showBankBal && <td className="py-1.5 px-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                          {formatCurrency(row.calculatedBankBal, currency)}
                        </td>}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-100 font-bold border-t-2 border-slate-300">
                    <tr>
                      <td className="py-2 px-2" colSpan={showDayBookParty ? 5 : 4}>
                        Totals ({documentData.data.rows.length} entries ·{' '}
                        {documentData.data.filterSummary})
                      </td>
                      {showCashIn && <td className="py-2 px-2 text-right font-mono tabular-nums text-emerald-700">
                        {formatCurrency(documentData.data.totalCashIn, currency)}
                      </td>}
                      {showCashOut && <td className="py-2 px-2 text-right font-mono tabular-nums text-rose-700">
                        {formatCurrency(documentData.data.totalCashOut, currency)}
                      </td>}
                      {showCashBal && <td className="py-2 px-2 text-right font-mono tabular-nums text-emerald-800">
                        {formatCurrency(documentData.data.closingCash, currency)}
                      </td>}
                      {showBankIn && <td className="py-2 px-2 text-right font-mono tabular-nums text-emerald-700">
                        {formatCurrency(documentData.data.totalBankIn, currency)}
                      </td>}
                      {showBankOut && <td className="py-2 px-2 text-right font-mono tabular-nums text-rose-700">
                        {formatCurrency(documentData.data.totalBankOut, currency)}
                      </td>}
                      {showBankBal && <td className="py-2 px-2 text-right font-mono tabular-nums text-blue-800">
                        {formatCurrency(documentData.data.closingBank, currency)}
                      </td>}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* 8. MONTHLY BUDGET UTILIZATION REPORT */}
          {documentData.type === 'budgetReport' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Total Monthly Budget</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                    {formatCurrency(documentData.data.totalBudget, currency)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Actual Spent</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                    {formatCurrency(documentData.data.totalActual, currency)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Remaining</span>
                  <span
                    className={`font-mono tabular-nums text-sm font-bold ${
                      documentData.data.totalRemaining >= 0
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {documentData.data.totalRemaining >= 0
                      ? formatCurrency(documentData.data.totalRemaining, currency)
                      : `-${formatCurrency(Math.abs(documentData.data.totalRemaining), currency)}`}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Utilization</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                    {documentData.data.overallPercent.toFixed(1)}%
                  </span>
                </div>
              </div>

              <table className="w-full text-left border-collapse border border-slate-200 text-xs">
                <thead className="bg-slate-900 text-white font-semibold">
                  <tr>
                    <th className="py-2 px-3">Expense Category</th>
                    <th className="py-2 px-3 text-right">Monthly Limit</th>
                    <th className="py-2 px-3 text-right">Actual Spent</th>
                    <th className="py-2 px-3 text-right">Remaining</th>
                    <th className="py-2 px-3 w-44">Progress</th>
                    <th className="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {documentData.data.rows.map((row) => {
                    const barColor =
                      row.statusLabel.includes('Over') || row.statusLabel.includes('Unbudgeted')
                        ? 'bg-rose-600'
                        : row.statusLabel.includes('Near')
                        ? 'bg-amber-500'
                        : 'bg-emerald-600';
                    return (
                      <tr key={row.category} className="even:bg-slate-50">
                        <td className="py-2 px-3 font-semibold text-slate-900">
                          {row.category}{' '}
                          <span className="text-slate-400 font-normal">({row.voucherCount})</span>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatCurrency(row.limit, currency)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">
                          {formatCurrency(row.actual, currency)}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                            row.remaining < 0 ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {row.remaining < 0
                            ? `-${formatCurrency(Math.abs(row.remaining), currency)}`
                            : formatCurrency(row.remaining, currency)}
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-slate-200 rounded-xs overflow-hidden">
                              <div
                                className={`h-full ${barColor}`}
                                style={{ width: `${Math.min(100, Math.max(0, row.percent))}%` }}
                              />
                            </div>
                            <span className="font-mono tabular-nums text-[11px] w-11 text-right">
                              {row.percent.toFixed(0)}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2 px-3 font-semibold whitespace-nowrap">
                          {row.statusLabel}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* 9. EXECUTIVE FINANCIAL POSITION SUMMARY */}
          {documentData.type === 'executiveReport' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Liquid Cash + Bank</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-emerald-700">
                    {formatCurrency(
                      documentData.data.currentCash + documentData.data.currentBank,
                      currency
                    )}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Total Sales Revenue</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                    {formatCurrency(documentData.data.totalSalesRevenue, currency)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Total Purchases (COGS)</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                    {formatCurrency(documentData.data.totalPurchasesCost, currency)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <span className="text-[11px] text-slate-500 block">Estimated Net Profit</span>
                  <span
                    className={`font-mono tabular-nums text-sm font-bold ${
                      documentData.data.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {formatCurrency(documentData.data.netProfit, currency)}
                  </span>
                </div>
              </div>

              <table className="w-full text-left border-collapse border border-slate-200 text-xs">
                <thead className="bg-slate-900 text-white font-semibold">
                  <tr>
                    <th className="py-2 px-3">Account Category</th>
                    <th className="py-2 px-3 text-right">Primary Total</th>
                    <th className="py-2 px-3 text-right">Settled / Paid</th>
                    <th className="py-2 px-3 text-right">Balance / Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="py-2 px-3 font-semibold">Cash &amp; Bank Reserves</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      Cash: {formatCurrency(documentData.data.currentCash, currency)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      Bank: {formatCurrency(documentData.data.currentBank, currency)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                      {formatCurrency(
                        documentData.data.currentCash + documentData.data.currentBank,
                        currency
                      )}
                    </td>
                  </tr>
                  <tr className="bg-slate-50">
                    <td className="py-2 px-3 font-semibold">Sales &amp; Receivables</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {formatCurrency(documentData.data.totalSalesRevenue, currency)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                      {formatCurrency(documentData.data.totalSalesReceived, currency)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-amber-700">
                      {formatCurrency(documentData.data.totalReceivables, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold">Supplier Purchases &amp; Payables</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {formatCurrency(documentData.data.totalPurchasesCost, currency)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                      {formatCurrency(documentData.data.totalPurchasesPaid, currency)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-rose-700">
                      {formatCurrency(documentData.data.totalPayables, currency)}
                    </td>
                  </tr>
                  <tr className="bg-slate-50">
                    <td className="py-2 px-3 font-semibold">Staff Payroll Commitment</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {formatCurrency(documentData.data.totalSalary, currency)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                      {formatCurrency(documentData.data.totalSalaryPaid, currency)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-rose-700">
                      {formatCurrency(documentData.data.totalSalaryPending, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold">Daily Operating Expenses</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {formatCurrency(documentData.data.totalExpenses, currency)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {formatCurrency(documentData.data.totalExpenses, currency)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">—</td>
                  </tr>
                  <tr className="bg-slate-50">
                    <td className="py-2 px-3 font-semibold">Loans &amp; EMI Liabilities</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {formatCurrency(documentData.data.monthlyEMITotal, currency)}/mo
                    </td>
                    <td className="py-2 px-3 text-right text-slate-500">Active Facilities</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-rose-700">
                      {formatCurrency(documentData.data.totalLoansOutstanding, currency)}
                    </td>
                  </tr>
                </tbody>
                <tfoot className="bg-slate-100 font-bold border-t-2 border-slate-300">
                  <tr>
                    <td className="py-2.5 px-3" colSpan={3}>
                      Net Operating Profit (Sales − Purchases − Expenses − Payroll)
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                      {formatCurrency(documentData.data.netProfit, currency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* 10. ACTIVITY HISTORY AUDIT TRAIL REPORT */}
          {documentData.type === 'historyReport' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-3 rounded-md border border-slate-200 text-xs">
                <div>
                  <span className="font-semibold text-slate-800">Audit Filter:</span>{' '}
                  <span className="text-slate-600">{documentData.data.filterSummary}</span>
                </div>
                <div className="font-mono text-slate-600">
                  Operator: {documentData.data.operatorFilter} · {documentData.data.rows.length} Events
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse border border-slate-200 text-[11px]">
                  <thead className="bg-slate-900 text-white font-semibold">
                    <tr>
                      <th className="py-2 px-2">Date &amp; Time</th>
                      <th className="py-2 px-2">Who (User)</th>
                      <th className="py-2 px-2">Action</th>
                      <th className="py-2 px-2">Module</th>
                      <th className="py-2 px-2">Party / Subject</th>
                      <th className="py-2 px-2">Ref #</th>
                      <th className="py-2 px-2">Details</th>
                      <th className="py-2 px-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {documentData.data.rows.map((h) => (
                      <tr key={h.id} className="even:bg-slate-50">
                        <td className="py-1.5 px-2 font-mono whitespace-nowrap">{formatDateTime(h.timestamp)}</td>
                        <td className="py-1.5 px-2 font-semibold whitespace-nowrap">{h.user}</td>
                        <td className="py-1.5 px-2 font-mono">{h.action}</td>
                        <td className="py-1.5 px-2 whitespace-nowrap">{h.module}</td>
                        <td className="py-1.5 px-2 whitespace-nowrap">{h.partyOrSubject}</td>
                        <td className="py-1.5 px-2 font-mono whitespace-nowrap">
                          {h.referenceNo || '—'}
                        </td>
                        <td className="py-1.5 px-2">{h.details}</td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {h.amount !== undefined ? formatCurrency(h.amount, currency) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 11. LINKED ENTITY STATEMENT (STAFF / CUSTOMER / SUPPLIER / LENDER / PARTY) */}
          {documentData.type === 'entityStatement' && (() => {
            const p = documentData.data.profile;
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-md border border-slate-200">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 uppercase block">
                      {p.type} Profile
                    </span>
                    <span className="text-base font-bold text-slate-900">{p.name}</span>
                    {p.code && (
                      <span className="text-xs font-mono text-slate-600 block">
                        ID: {p.code}
                      </span>
                    )}
                    {p.subtitle && (
                      <span className="text-xs text-slate-600 block">{p.subtitle}</span>
                    )}
                  </div>
                  <div className="sm:text-right text-xs text-slate-600 space-y-0.5">
                    {p.contact && <div>Contact: {p.contact}</div>}
                    {p.category && <div>Category: {p.category}</div>}
                    {p.dailyRate !== undefined && (
                      <div className="font-mono font-semibold text-slate-900">
                        Daily Rate: {formatCurrency(p.dailyRate, currency)}/day
                      </div>
                    )}
                    <div className="font-mono text-[11px]">
                      As of {documentData.data.asOfDate} · {p.totalRecords} Linked Records
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {p.type === 'staff' && (
                    <>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Total Salary Paid</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-emerald-700">
                          {formatCurrency(p.salaryTotalPaid, currency)}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Salary Pending</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-amber-700">
                          {formatCurrency(p.salaryTotalPending, currency)}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Active Loan Balance</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-rose-700">
                          {formatCurrency(p.staffLoanBalance, currency)}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Total Loan Repaid</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                          {formatCurrency(p.staffLoanTotalRepaid, currency)}
                        </span>
                      </div>
                    </>
                  )}
                  {p.type === 'customer' && (
                    <>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Total Billed</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                          {formatCurrency(p.salesTotalBilled, currency)}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Total Received</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-emerald-700">
                          {formatCurrency(p.salesTotalPaid, currency)}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Receivable Due</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-amber-700">
                          {formatCurrency(p.salesBalanceDue, currency)}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Day Book Inflow</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                          {formatCurrency(p.dayBookTotalIn, currency)}
                        </span>
                      </div>
                    </>
                  )}
                  {p.type === 'supplier' && (
                    <>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Total Purchased</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                          {formatCurrency(p.purchasesTotalBilled, currency)}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Total Paid</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-emerald-700">
                          {formatCurrency(p.purchasesTotalPaid, currency)}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Payable Due</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-rose-700">
                          {formatCurrency(p.purchasesBalanceDue, currency)}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Day Book Outflow</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                          {formatCurrency(p.dayBookTotalOut, currency)}
                        </span>
                      </div>
                    </>
                  )}
                  {(p.type === 'lender' || p.type === 'party') && (
                    <>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Day Book Inflow</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-emerald-700">
                          {formatCurrency(p.dayBookTotalIn, currency)}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Day Book Outflow</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-rose-700">
                          {formatCurrency(p.dayBookTotalOut, currency)}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Loan Remaining</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-amber-700">
                          {formatCurrency(p.loansRemaining, currency)}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <span className="text-[11px] text-slate-500 block">Expenses Paid</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                          {formatCurrency(p.expensesTotal, currency)}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {p.salaryRecords.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 mb-1.5">
                      Salary History ({p.salaryRecords.length})
                    </h3>
                    <table className="w-full text-left border-collapse border border-slate-200 text-[11px]">
                      <thead className="bg-slate-900 text-white font-semibold">
                        <tr>
                          <th className="py-1.5 px-2">Period</th>
                          <th className="py-1.5 px-2 text-right">Days</th>
                          <th className="py-1.5 px-2 text-right">Earned</th>
                          <th className="py-1.5 px-2 text-right">Bonus</th>
                          <th className="py-1.5 px-2 text-right">Loan Ded</th>
                          <th className="py-1.5 px-2 text-right">Net Pay</th>
                          <th className="py-1.5 px-2 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {p.salaryRecords.map((s) => (
                          <tr key={s.id} className="even:bg-slate-50">
                            <td className="py-1.5 px-2 font-mono">{formatDate(s.monthYear)}</td>
                            <td className="py-1.5 px-2 text-right font-mono">{s.attendanceDays}</td>
                            <td className="py-1.5 px-2 text-right font-mono">
                              {formatCurrency(s.baseSalary, currency)}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono">
                              {formatCurrency(s.overtimeBonus, currency)}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono text-amber-700">
                              {formatCurrency(s.loanDeductions || 0, currency)}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono font-bold">
                              {formatCurrency(s.netPayable, currency)}
                            </td>
                            <td className="py-1.5 px-2 text-center">{s.paymentStatus}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {p.staffLoans.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 mb-1.5">
                      Staff Loans ({p.staffLoans.length})
                    </h3>
                    <table className="w-full text-left border-collapse border border-slate-200 text-[11px]">
                      <thead className="bg-slate-900 text-white font-semibold">
                        <tr>
                          <th className="py-1.5 px-2">Loan ID</th>
                          <th className="py-1.5 px-2">Date</th>
                          <th className="py-1.5 px-2">Notes</th>
                          <th className="py-1.5 px-2 text-right">Issued</th>
                          <th className="py-1.5 px-2 text-right">Repaid</th>
                          <th className="py-1.5 px-2 text-right">Balance</th>
                          <th className="py-1.5 px-2 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {p.staffLoans.map((l) => (
                          <tr key={l.id} className="even:bg-slate-50">
                            <td className="py-1.5 px-2 font-mono">{l.loanId}</td>
                            <td className="py-1.5 px-2 font-mono">{formatDate(l.date)}</td>
                            <td className="py-1.5 px-2">{l.notes}</td>
                            <td className="py-1.5 px-2 text-right font-mono">
                              {formatCurrency(l.loanAmount, currency)}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono text-emerald-700">
                              {formatCurrency(l.totalRepaid, currency)}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono font-bold text-rose-700">
                              {formatCurrency(l.balanceRemaining, currency)}
                            </td>
                            <td className="py-1.5 px-2 text-center">{l.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {p.salesInvoices.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 mb-1.5">
                      Sales Invoices ({p.salesInvoices.length})
                    </h3>
                    <table className="w-full text-left border-collapse border border-slate-200 text-[11px]">
                      <thead className="bg-slate-900 text-white font-semibold">
                        <tr>
                          <th className="py-1.5 px-2">Invoice #</th>
                          <th className="py-1.5 px-2">Date</th>
                          <th className="py-1.5 px-2">Items</th>
                          <th className="py-1.5 px-2 text-right">Total</th>
                          <th className="py-1.5 px-2 text-right">Paid</th>
                          <th className="py-1.5 px-2 text-right">Balance Due</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {p.salesInvoices.map((s) => (
                          <tr key={s.id} className="even:bg-slate-50">
                            <td className="py-1.5 px-2 font-mono">{s.invoiceNo}</td>
                            <td className="py-1.5 px-2 font-mono">{formatDate(s.date)}</td>
                            <td className="py-1.5 px-2">{s.itemsDescription}</td>
                            <td className="py-1.5 px-2 text-right font-mono">
                              {formatCurrency(s.totalAmount, currency)}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono text-emerald-700">
                              {formatCurrency(s.amountPaid, currency)}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono font-bold text-amber-700">
                              {formatCurrency(s.balanceDue, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {p.purchaseBills.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 mb-1.5">
                      Purchase Bills ({p.purchaseBills.length})
                    </h3>
                    <table className="w-full text-left border-collapse border border-slate-200 text-[11px]">
                      <thead className="bg-slate-900 text-white font-semibold">
                        <tr>
                          <th className="py-1.5 px-2">Bill #</th>
                          <th className="py-1.5 px-2">Date</th>
                          <th className="py-1.5 px-2">Items</th>
                          <th className="py-1.5 px-2 text-right">Total</th>
                          <th className="py-1.5 px-2 text-right">Paid</th>
                          <th className="py-1.5 px-2 text-right">Balance Due</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {p.purchaseBills.map((b) => (
                          <tr key={b.id} className="even:bg-slate-50">
                            <td className="py-1.5 px-2 font-mono">{b.billNo}</td>
                            <td className="py-1.5 px-2 font-mono">{formatDate(b.date)}</td>
                            <td className="py-1.5 px-2">{b.itemsDescription}</td>
                            <td className="py-1.5 px-2 text-right font-mono">
                              {formatCurrency(b.totalAmount, currency)}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono text-emerald-700">
                              {formatCurrency(b.amountPaid, currency)}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono font-bold text-rose-700">
                              {formatCurrency(b.balanceDue, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {p.dayBookEntries.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 mb-1.5">
                      Day Book Vouchers ({p.dayBookEntries.length})
                    </h3>
                    <table className="w-full text-left border-collapse border border-slate-200 text-[11px]">
                      <thead className="bg-slate-900 text-white font-semibold">
                        <tr>
                          <th className="py-1.5 px-2">Date</th>
                          <th className="py-1.5 px-2">Voucher</th>
                          <th className="py-1.5 px-2">Particulars</th>
                          <th className="py-1.5 px-2 text-right">Inflow</th>
                          <th className="py-1.5 px-2 text-right">Outflow</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {p.dayBookEntries.map((d) => (
                          <tr key={d.id} className="even:bg-slate-50">
                            <td className="py-1.5 px-2 font-mono">{formatDate(d.date)}</td>
                            <td className="py-1.5 px-2 font-mono">{d.voucherNo}</td>
                            <td className="py-1.5 px-2">{d.particulars}</td>
                            <td className="py-1.5 px-2 text-right font-mono text-emerald-700">
                              {d.cashIn + d.bankIn > 0
                                ? formatCurrency(d.cashIn + d.bankIn, currency)
                                : '—'}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono text-rose-700">
                              {d.cashOut + d.bankOut > 0
                                ? formatCurrency(d.cashOut + d.bankOut, currency)
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Official Signature Footer (for vouchers, invoices, bills, salary slips, expense vouchers) */}
          {!isWideReport && (
            <div className="pt-8 border-t border-slate-200 grid grid-cols-2 gap-8 text-center text-xs print-break-inside-avoid">
              <div>
                <div className="border-b border-slate-400 w-44 mx-auto mb-1.5" />
                <span className="text-slate-500">
                  {documentData.type === 'invoice'
                    ? 'Customer Signature & Stamp'
                    : documentData.type === 'salarySlip'
                    ? 'Employee Signature'
                    : documentData.type === 'purchaseBill'
                    ? 'Supplier Acknowledgement'
                    : "Receiver's Signature"}
                </span>
              </div>
              <div>
                <div className="border-b border-slate-400 w-44 mx-auto mb-1.5" />
                <span className="text-slate-800 font-semibold">
                  For {company.name} (Authorized Signatory)
                </span>
              </div>
            </div>
          )}

          {/* Razeen Smart Solution Document Branding Footer */}
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-[10px] text-slate-500 print-break-inside-avoid">
            <div className="flex items-center gap-2">
              <img
                src={`${import.meta.env.BASE_URL}assets/razeen_smart_solution_logo.png`}
                alt="Razeen Smart Solution"
                className="h-8 w-auto max-w-[112px] object-contain"
              />
              <strong className="text-emerald-700 font-bold">Razeen Smart Solution</strong>
            </div>
            <span className="font-mono text-slate-600">www.rssledger.shop | www.rssapps.net</span>
          </div>
        </div>
      </div>
    </div>
  );
};
