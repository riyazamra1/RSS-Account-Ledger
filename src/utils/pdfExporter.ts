import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CompanyProfile,
  DayBookEntry,
  SalesEntry,
  PurchaseEntry,
  StaffSalaryEntry,
  DailyExpenseEntry,
  ExpenseCategory,
  HistoryLogEntry,
} from '../types';
import {
  MonthlyFinancialPoint,
  ExpenseCategoryAggregate,
  ReportGranularity,
} from './monthlyReportUtils';
import type { LinkedEntityProfile } from './entityLinkUtils';
import { formatDate, numberToWords } from './formatters';

export type PdfOrientation = 'portrait' | 'landscape';
export type PdfPaperSize = 'a4' | 'letter';

export interface MonthlyReportPdfPayload {
  granularity?: ReportGranularity;
  periodLabel: string;
  rangeFilter: string;
  selectedMonthLabel?: string | null;
  monthlyRows: MonthlyFinancialPoint[];
  expenseCategories: ExpenseCategoryAggregate[];
  totals: {
    salesRevenue: number;
    salesCollected: number;
    salesReceivables: number;
    purchasesTotal?: number;
    salaryTotal?: number;
    dayBookInflow: number;
    dayBookOutflow: number;
    dayBookCashIn: number;
    dayBookCashOut: number;
    dayBookBankIn: number;
    dayBookBankOut: number;
    netCashFlow: number;
    expensesTotal: number;
    netSurplus: number;
  };
}

export interface HistoryReportPdfPayload {
  filterSummary: string;
  operatorFilter: string;
  rows: HistoryLogEntry[];
}

export interface EntityStatementPdfPayload {
  profile: LinkedEntityProfile;
  asOfDate: string;
}

export interface DayBookReportRow extends DayBookEntry {
  calculatedCashBal: number;
  calculatedBankBal: number;
}

export interface DayBookReportPdfPayload {
  filterSummary: string;
  openingCash: number;
  openingBank: number;
  closingCash: number;
  closingBank: number;
  totalCashIn: number;
  totalCashOut: number;
  totalBankIn: number;
  totalBankOut: number;
  rows: DayBookReportRow[];
}

export interface BudgetReportCategoryRow {
  category: ExpenseCategory;
  limit: number;
  actual: number;
  remaining: number;
  percent: number;
  statusLabel: string;
  voucherCount: number;
}

export interface BudgetReportPdfPayload {
  monthLabel: string;
  totalBudget: number;
  totalActual: number;
  totalRemaining: number;
  overallPercent: number;
  overCount: number;
  nearCount: number;
  onTrackCount: number;
  rows: BudgetReportCategoryRow[];
}

export interface ExecutiveReportPdfPayload {
  asOfDate: string;
  openingCash: number;
  openingBank: number;
  currentCash: number;
  currentBank: number;
  totalSalesRevenue: number;
  totalSalesReceived: number;
  totalReceivables: number;
  totalPurchasesCost: number;
  totalPurchasesPaid: number;
  totalPayables: number;
  totalSalary: number;
  totalSalaryPaid: number;
  totalSalaryPending: number;
  totalExpenses: number;
  totalLoansOutstanding: number;
  monthlyEMITotal: number;
  pendingReceivedCheques: number;
  pendingIssuedCheques: number;
  grossProfit: number;
  netProfit: number;
  expenseCategories: ExpenseCategoryAggregate[];
}

export type PrintableDocument =
  | { type: 'voucher'; data: DayBookEntry }
  | { type: 'invoice'; data: SalesEntry }
  | { type: 'purchaseBill'; data: PurchaseEntry }
  | { type: 'salarySlip'; data: StaffSalaryEntry }
  | { type: 'expenseVoucher'; data: DailyExpenseEntry }
  | { type: 'monthlyReport'; data: MonthlyReportPdfPayload }
  | { type: 'dayBookReport'; data: DayBookReportPdfPayload }
  | { type: 'budgetReport'; data: BudgetReportPdfPayload }
  | { type: 'executiveReport'; data: ExecutiveReportPdfPayload }
  | { type: 'historyReport'; data: HistoryReportPdfPayload }
  | { type: 'entityStatement'; data: EntityStatementPdfPayload };

export interface PdfCompanyDetailsOptions {
  logo?: boolean;
  name?: boolean;
  tagline?: boolean;
  address?: boolean;
  phone?: boolean;
  email?: boolean;
  taxId?: boolean;
}

export interface PdfGenerationOptions {
  orientation?: PdfOrientation;
  paperSize?: PdfPaperSize;
  showEmptyColumns?: boolean;
  companyDetails?: PdfCompanyDetailsOptions;
}

export interface GeneratedPdfResult {
  fileName: string;
  blobUrl: string;
  serverUrl?: string;
  pageCount: number;
}

// Brand palette (matches the app's slate + emerald visual identity)
const RGB = {
  slate900: [15, 23, 42] as [number, number, number],
  slate700: [51, 65, 85] as [number, number, number],
  slate500: [100, 116, 139] as [number, number, number],
  slate200: [226, 232, 240] as [number, number, number],
  slate100: [241, 245, 249] as [number, number, number],
  slate50: [248, 250, 252] as [number, number, number],
  emerald700: [4, 120, 87] as [number, number, number],
  emerald600: [5, 150, 105] as [number, number, number],
  emerald50: [236, 253, 245] as [number, number, number],
  rose700: [190, 18, 60] as [number, number, number],
  rose600: [225, 29, 72] as [number, number, number],
  amber600: [217, 119, 6] as [number, number, number],
  blue700: [29, 78, 216] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
};

/**
 * Built-in Helvetica in jsPDF uses WinAnsi encoding where the Unicode rupee glyph
 * (₹) does not exist. Normalize ₹ -> Rs. so currency figures render crisply in PDFs.
 */
export function pdfCurrency(amount: number, currency: string = 'Rs.'): string {
  const safeSymbol = currency === '₹' ? 'Rs.' : currency || 'Rs.';
  const prefix =
    safeSymbol.length > 1 && !safeSymbol.endsWith(' ') ? `${safeSymbol} ` : safeSymbol;
  if (!Number.isFinite(amount)) return `${prefix}0.00`;
  const formatted = Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-${prefix}${formatted}` : `${prefix}${formatted}`;
}

export function getDefaultOrientation(doc: PrintableDocument): PdfOrientation {
  if (
    doc.type === 'dayBookReport' ||
    doc.type === 'monthlyReport' ||
    doc.type === 'historyReport'
  ) {
    return 'landscape';
  }
  return 'portrait';
}

export function getDocumentMeta(doc: PrintableDocument): {
  title: string;
  badge: string;
  refNo: string;
  dateStr: string;
  suggestedFileName: string;
} {
  const today = new Date().toISOString().slice(0, 10);
  const sanitize = (s: string) =>
    s.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');

  switch (doc.type) {
    case 'voucher':
      return {
        title: `Voucher ${doc.data.voucherNo}`,
        badge: 'PAYMENT / RECEIPT VOUCHER',
        refNo: doc.data.voucherNo,
        dateStr: formatDate(doc.data.date),
        suggestedFileName: `Voucher_${sanitize(doc.data.voucherNo)}_${doc.data.date}.pdf`,
      };
    case 'invoice':
      return {
        title: `Sales Invoice ${doc.data.invoiceNo}`,
        badge: 'TAX SALES INVOICE',
        refNo: doc.data.invoiceNo,
        dateStr: formatDate(doc.data.date),
        suggestedFileName: `Invoice_${sanitize(doc.data.invoiceNo)}_${sanitize(doc.data.customerName)}.pdf`,
      };
    case 'purchaseBill':
      return {
        title: `Purchase Bill ${doc.data.billNo}`,
        badge: 'SUPPLIER PURCHASE VOUCHER',
        refNo: doc.data.billNo,
        dateStr: formatDate(doc.data.date),
        suggestedFileName: `Purchase_Bill_${sanitize(doc.data.billNo)}_${sanitize(doc.data.supplierName)}.pdf`,
      };
    case 'salarySlip':
      return {
        title: `Salary Slip · ${doc.data.employeeName}`,
        badge: 'OFFICIAL SALARY PAY SLIP',
        refNo: doc.data.employeeId,
        dateStr: formatDate(doc.data.paymentDate || today),
        suggestedFileName: `PaySlip_${sanitize(doc.data.employeeId)}_${sanitize(doc.data.employeeName)}_${sanitize(doc.data.monthYear)}.pdf`,
      };
    case 'expenseVoucher':
      return {
        title: `Expense Voucher ${doc.data.voucherNo}`,
        badge: 'DAILY EXPENSE VOUCHER',
        refNo: doc.data.voucherNo,
        dateStr: formatDate(doc.data.date),
        suggestedFileName: `Expense_${sanitize(doc.data.voucherNo)}_${doc.data.date}.pdf`,
      };
    case 'monthlyReport': {
      const gran = doc.data.granularity || 'monthly';
      const titleMap: Record<ReportGranularity, string> = {
        daily: 'Day-by-Day Financial Report',
        monthly: 'Monthly Financial Performance Report',
        yearly: 'Yearly Financial Performance Report',
      };
      const badgeMap: Record<ReportGranularity, string> = {
        daily: 'DAY-BY-DAY REPORT (A4)',
        monthly: 'MONTHLY REPORT (A4)',
        yearly: 'YEARLY REPORT (A4)',
      };
      const filePrefixMap: Record<ReportGranularity, string> = {
        daily: 'RSS_Daily_Report',
        monthly: 'RSS_Monthly_Report',
        yearly: 'RSS_Yearly_Report',
      };
      return {
        title: titleMap[gran],
        badge: badgeMap[gran],
        refNo: doc.data.periodLabel,
        dateStr: formatDate(today),
        suggestedFileName: `${filePrefixMap[gran]}_${sanitize(doc.data.periodLabel)}.pdf`,
      };
    }
    case 'dayBookReport':
      return {
        title: `Day Book Ledger Statement`,
        badge: 'DAY BOOK STATEMENT (A4)',
        refNo: doc.data.filterSummary,
        dateStr: formatDate(today),
        suggestedFileName: `RSS_Day_Book_Statement_${today}.pdf`,
      };
    case 'budgetReport':
      return {
        title: `Expense Budget Report · ${doc.data.monthLabel}`,
        badge: 'MONTHLY BUDGET REPORT (A4)',
        refNo: doc.data.monthLabel,
        dateStr: formatDate(today),
        suggestedFileName: `RSS_Budget_Report_${sanitize(doc.data.monthLabel)}.pdf`,
      };
    case 'executiveReport':
      return {
        title: `Executive Financial Summary`,
        badge: 'EXECUTIVE SUMMARY (A4)',
        refNo: `AS OF ${formatDate(doc.data.asOfDate)}`,
        dateStr: formatDate(doc.data.asOfDate),
        suggestedFileName: `RSS_Executive_Summary_${doc.data.asOfDate}.pdf`,
      };
    case 'historyReport':
      return {
        title: 'Activity History & Audit Trail',
        badge: 'AUDIT TRAIL LOG (A4)',
        refNo: doc.data.filterSummary,
        dateStr: formatDate(today),
        suggestedFileName: `RSS_Activity_History_${today}.pdf`,
      };
    case 'entityStatement': {
      const p = doc.data.profile;
      const typeLabel =
        p.type === 'staff'
          ? 'STAFF ACCOUNT STATEMENT'
          : p.type === 'customer'
          ? 'CUSTOMER LEDGER STATEMENT'
          : p.type === 'supplier'
          ? 'SUPPLIER LEDGER STATEMENT'
          : p.type === 'lender'
          ? 'LOAN FACILITY STATEMENT'
          : 'PARTY ACCOUNT STATEMENT';
      return {
        title: `${p.displayName} — Linked Account Statement`,
        badge: `${typeLabel} (A4)`,
        refNo: p.codeOrId || p.type.toUpperCase(),
        dateStr: formatDate(doc.data.asOfDate),
        suggestedFileName: `RSS_${sanitize(p.type)}_${sanitize(p.displayName)}_${doc.data.asOfDate}.pdf`,
      };
    }
  }
}

function drawCompanyLetterhead(
  pdf: jsPDF,
  company: CompanyProfile,
  badge: string,
  refNo: string,
  dateStr: string,
  companyDetails?: PdfCompanyDetailsOptions
): number {
  const pageW = pdf.internal.pageSize.getWidth();
  const margin = 14;
  const show = {
    logo: true,
    name: true,
    tagline: true,
    address: true,
    phone: true,
    email: true,
    taxId: true,
    ...companyDetails,
  };

  // Top dark accent bar + emerald rule
  pdf.setFillColor(...RGB.slate900);
  pdf.rect(0, 0, pageW, 5, 'F');
  pdf.setFillColor(...RGB.emerald600);
  pdf.rect(0, 5, pageW, 1.2, 'F');

  const logoMaxWidth = 27;
  const logoMaxHeight = 13.5;
  const logoX = margin;
  const logoY = 9.5;
  if (show.logo) {
    let drewCustomLogo = false;
    if (company.logoDataUrl && company.logoDataUrl.startsWith('data:image/')) {
      try {
        const format = company.logoDataUrl.includes('image/jpeg') || company.logoDataUrl.includes('image/jpg')
          ? 'JPEG'
          : company.logoDataUrl.includes('image/webp')
          ? 'WEBP'
          : 'PNG';
        const imageInfo = pdf.getImageProperties(company.logoDataUrl);
        const scale = Math.min(logoMaxWidth / imageInfo.width, logoMaxHeight / imageInfo.height);
        const imageWidth = imageInfo.width * scale;
        const imageHeight = imageInfo.height * scale;
        pdf.addImage(company.logoDataUrl, format, logoX, logoY + (logoMaxHeight - imageHeight) / 2, imageWidth, imageHeight, undefined, 'FAST');
        drewCustomLogo = true;
      } catch {
        drewCustomLogo = false;
      }
    }
    if (!drewCustomLogo) {
      pdf.setFillColor(6, 78, 59);
      pdf.setDrawColor(...RGB.emerald600);
      pdf.roundedRect(logoX, logoY, logoMaxWidth, logoMaxHeight, 2, 2, 'FD');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(...RGB.white);
      pdf.text('RAZEEN SMART SOLUTION', logoX + logoMaxWidth / 2, logoY + 7.5, { align: 'center' });
    }
  }

  const textX = margin + (show.logo ? logoMaxWidth + 4 : 0);
  const maxTextWidth = Math.max(35, pageW - margin - textX - 58);
  let y = 14.5;

  if (show.name && company.name) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(15);
    pdf.setTextColor(...RGB.slate900);
    const lines = pdf.splitTextToSize(company.name.toUpperCase(), maxTextWidth);
    pdf.text(lines, textX, y);
    y += Math.max(4.6, lines.length * 4.6);
  }

  pdf.setFont('helvetica', 'normal');
  if (show.tagline && company.tagline) {
    pdf.setFontSize(8.2);
    pdf.setTextColor(...RGB.slate700);
    const lines = pdf.splitTextToSize(company.tagline, maxTextWidth);
    pdf.text(lines, textX, y);
    y += lines.length * 3.8;
  }

  if (show.address && company.address) {
    pdf.setFontSize(7.8);
    pdf.setTextColor(...RGB.slate500);
    const lines = pdf.splitTextToSize(company.address, maxTextWidth);
    pdf.text(lines, textX, y);
    y += lines.length * 3.6;
  }

  const contactParts = [
    show.phone && company.phone ? `Phone: ${company.phone}` : '',
    show.email && company.email ? `Email: ${company.email}` : '',
  ].filter(Boolean);
  if (contactParts.length > 0) {
    pdf.setFontSize(7.8);
    pdf.setTextColor(...RGB.slate500);
    const lines = pdf.splitTextToSize(contactParts.join('  |  '), maxTextWidth);
    pdf.text(lines, textX, y);
    y += lines.length * 3.6;
  }

  if (show.taxId && company.taxId) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.8);
    pdf.setTextColor(...RGB.slate700);
    const lines = pdf.splitTextToSize(company.taxId, maxTextWidth);
    pdf.text(lines, textX, y);
    y += lines.length * 3.6;
  }

  // Right: Document Badge & Reference
  const rightX = pageW - margin;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  const badgeW = Math.max(54, pdf.getTextWidth(badge) + 10);
  pdf.setFillColor(...RGB.slate900);
  pdf.roundedRect(rightX - badgeW, 10, badgeW, 7.5, 1.2, 1.2, 'F');
  pdf.setTextColor(...RGB.white);
  pdf.text(badge, rightX - badgeW / 2, 14.9, { align: 'center' });

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(...RGB.slate900);
  pdf.text(`Date: ${dateStr}`, rightX, 22.5, { align: 'right' });

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(...RGB.slate700);
  pdf.text(`Ref: ${refNo}`, rightX, 27, { align: 'right' });

  const dividerY = Math.max(y + 2, 32);
  pdf.setDrawColor(...RGB.slate900);
  pdf.setLineWidth(0.5);
  pdf.line(margin, dividerY, pageW - margin, dividerY);

  return dividerY + 6;
}

function drawKpiStrip(
  pdf: jsPDF,
  y: number,
  cards: Array<{ label: string; value: string; sub?: string; accent?: [number, number, number] }>
): number {
  const pageW = pdf.internal.pageSize.getWidth();
  const margin = 14;
  const gap = 3.5;
  const count = cards.length;
  const cardW = (pageW - margin * 2 - gap * (count - 1)) / count;
  const cardH = 19;

  cards.forEach((card, i) => {
    const x = margin + i * (cardW + gap);
    pdf.setFillColor(...RGB.slate50);
    pdf.setDrawColor(...RGB.slate200);
    pdf.setLineWidth(0.25);
    pdf.roundedRect(x, y, cardW, cardH, 1.5, 1.5, 'FD');

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    pdf.setTextColor(...RGB.slate500);
    pdf.text(card.label, x + 3, y + 5);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10.5);
    pdf.setTextColor(...(card.accent || RGB.slate900));
    pdf.text(card.value, x + 3, y + 11.5);

    if (card.sub) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6.8);
      pdf.setTextColor(...RGB.slate500);
      pdf.text(card.sub, x + 3, y + 16.5);
    }
  });

  return y + cardH + 6;
}

function drawSignatureFooter(
  pdf: jsPDF,
  company: CompanyProfile,
  leftLabel: string,
  yStart: number
) {
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 14;

  let y = yStart;
  if (y > pageH - 36) {
    pdf.addPage();
    y = 26;
  } else {
    y = Math.max(y + 12, pageH - 42);
  }

  pdf.setDrawColor(...RGB.slate200);
  pdf.setLineWidth(0.3);
  pdf.line(margin, y - 6, pageW - margin, y - 6);

  const lineW = 58;
  const leftCenter = margin + lineW / 2 + 6;
  const rightCenter = pageW - margin - lineW / 2 - 6;

  pdf.setDrawColor(...RGB.slate500);
  pdf.setLineWidth(0.35);
  pdf.line(leftCenter - lineW / 2, y + 10, leftCenter + lineW / 2, y + 10);
  pdf.line(rightCenter - lineW / 2, y + 10, rightCenter + lineW / 2, y + 10);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(...RGB.slate500);
  pdf.text(leftLabel, leftCenter, y + 15, { align: 'center' });

  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(...RGB.slate900);
  pdf.text(`For ${company.name}`, rightCenter, y + 15, { align: 'center' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.setTextColor(...RGB.slate500);
  pdf.text('Authorized Signatory', rightCenter, y + 19, { align: 'center' });
}

function addPageFooters(pdf: jsPDF, company: CompanyProfile, footerLogoDataUrl?: string) {
  const pageCount = pdf.getNumberOfPages();

  for (let p = 1; p <= pageCount; p++) {
    pdf.setPage(p);
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 14;

    pdf.setDrawColor(...RGB.slate200);
    pdf.setLineWidth(0.25);
    pdf.line(margin, pageH - 14, pageW - margin, pageH - 14);

    let footerTextX = margin;
    if (footerLogoDataUrl) {
      try {
        const info = pdf.getImageProperties(footerLogoDataUrl);
        const maxW = 25;
        const maxH = 8;
        const scale = Math.min(maxW / info.width, maxH / info.height);
        const w = info.width * scale;
        const h = info.height * scale;
        const format = footerLogoDataUrl.includes('image/jpeg') || footerLogoDataUrl.includes('image/jpg')
          ? 'JPEG'
          : footerLogoDataUrl.includes('image/webp')
          ? 'WEBP'
          : 'PNG';
        pdf.addImage(footerLogoDataUrl, format, margin, pageH - 13 + (maxH - h) / 2, w, h, undefined, 'FAST');
        footerTextX = margin + w + 3;
      } catch {
        footerTextX = margin;
      }
    }

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.2);
    pdf.setTextColor(...RGB.emerald700);
    pdf.text('Razeen Smart Solution', footerTextX, pageH - 9.2);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    pdf.setTextColor(...RGB.slate500);
    pdf.text('www.rssledger.shop  |  www.rssapps.net', pageW / 2, pageH - 4, { align: 'center' });
    pdf.text(`Page ${p} of ${pageCount}`, pageW - margin, pageH - 9.2, { align: 'right' });
  }
}

function getLastTableY(pdf: jsPDF, fallback: number): number {
  const docWithAutoTable = pdf as unknown as { lastAutoTable?: { finalY?: number } };
  return docWithAutoTable.lastAutoTable?.finalY ?? fallback;
}

export function buildPdfInstance(
  doc: PrintableDocument,
  company: CompanyProfile,
  currency: string,
  options?: PdfGenerationOptions,
  footerLogoDataUrl?: string
): jsPDF {
  const orientation = options?.orientation || getDefaultOrientation(doc);
  const paperSize = options?.paperSize || 'a4';
  const meta = getDocumentMeta(doc);

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: paperSize,
  });

  pdf.setProperties({
    title: `${company.name} - ${meta.title}`,
    subject: meta.badge,
    author: company.name,
    creator: 'RSS Account Ledger',
  });

  const margin = 14;
  const pageW = pdf.internal.pageSize.getWidth();
  const contentW = pageW - margin * 2;
  let y = drawCompanyLetterhead(pdf, company, meta.badge, meta.refNo, meta.dateStr, options?.companyDetails);

  // =========================================================================
  // 1. DAY BOOK PAYMENT / RECEIPT VOUCHER
  // =========================================================================
  if (doc.type === 'voucher') {
    const v = doc.data;
    const totalAmount = v.cashIn || v.cashOut || v.bankIn || v.bankOut;

    y = drawKpiStrip(pdf, y, [
      { label: 'PARTY / PAYEE', value: v.partyName, sub: `Category: ${v.accountType}` },
      {
        label: 'TOTAL AMOUNT TRANSACTED',
        value: pdfCurrency(totalAmount, currency),
        sub: v.cashIn > 0 || v.bankIn > 0 ? 'Receipt / Inflow' : 'Payment / Outflow',
        accent: v.cashIn > 0 || v.bankIn > 0 ? RGB.emerald700 : RGB.rose700,
      },
    ]);

    const breakdownRows: Array<[string, string]> = [];
    if (v.cashIn > 0) breakdownRows.push(['Cash Received (Cash In)', pdfCurrency(v.cashIn, currency)]);
    if (v.cashOut > 0) breakdownRows.push(['Cash Disbursed (Cash Out)', pdfCurrency(v.cashOut, currency)]);
    if (v.bankIn > 0) breakdownRows.push(['Bank Credit / Deposit (Bank In)', pdfCurrency(v.bankIn, currency)]);
    if (v.bankOut > 0) breakdownRows.push(['Bank Transfer / Debit (Bank Out)', pdfCurrency(v.bankOut, currency)]);
    if (breakdownRows.length === 0) {
      breakdownRows.push(['Transaction Amount', pdfCurrency(0, currency)]);
    }

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Particulars & Transaction Breakdown', 'Amount']],
      body: [
        [`Description: ${v.particulars}`, ''],
        ...breakdownRows,
        ...(v.remarks ? [[`Remarks: ${v.remarks}`, '']] : []),
      ],
      foot: [['TOTAL VOUCHER AMOUNT', pdfCurrency(totalAmount, currency)]],
      theme: 'grid',
      headStyles: { fillColor: RGB.slate900, textColor: RGB.white, fontSize: 8.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8.5, textColor: RGB.slate900, cellPadding: 3.5 },
      footStyles: { fillColor: RGB.slate100, textColor: RGB.slate900, fontSize: 9.5, fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: contentW - 44 },
        1: { cellWidth: 44, halign: 'right', fontStyle: 'bold' },
      },
    });

    y = getLastTableY(pdf, y + 40) + 6;
    pdf.setFillColor(...RGB.slate50);
    pdf.setDrawColor(...RGB.slate200);
    pdf.roundedRect(margin, y, contentW, 11, 1.2, 1.2, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(...RGB.slate700);
    pdf.text('Amount in Words:', margin + 3, y + 6.8);
    pdf.setFont('helvetica', 'italic');
    pdf.setTextColor(...RGB.slate900);
    pdf.text(numberToWords(totalAmount), margin + 32, y + 6.8, { maxWidth: contentW - 36 });

    drawSignatureFooter(pdf, company, "Receiver's / Party Signature", y + 18);
  }

  // =========================================================================
  // 2. SALES TAX INVOICE
  // =========================================================================
  else if (doc.type === 'invoice') {
    const inv = doc.data;

    y = drawKpiStrip(pdf, y, [
      {
        label: 'BILLED TO (CUSTOMER)',
        value: inv.customerName,
        sub: inv.contactNo ? `Contact: ${inv.contactNo}` : 'Wholesale Client',
      },
      {
        label: 'PAYMENT STATUS',
        value: inv.paymentStatus.toUpperCase(),
        sub: `Due Date: ${formatDate(inv.dueDate)}`,
        accent:
          inv.paymentStatus === 'Paid'
            ? RGB.emerald700
            : inv.paymentStatus === 'Partial'
            ? RGB.amber600
            : RGB.rose700,
      },
    ]);

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Item / Product Description', 'Qty', 'Unit Price', 'Subtotal', `Tax (${inv.taxPercent}%)`, 'Line Total']],
      body: [
        [
          inv.itemsDescription,
          String(inv.quantity),
          pdfCurrency(inv.unitPrice, currency),
          pdfCurrency(inv.subtotal, currency),
          pdfCurrency(inv.taxAmount, currency),
          pdfCurrency(inv.totalAmount, currency),
        ],
      ],
      theme: 'grid',
      headStyles: { fillColor: RGB.slate900, textColor: RGB.white, fontSize: 8, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8.5, textColor: RGB.slate900, cellPadding: 4 },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { halign: 'right', cellWidth: 16 },
        2: { halign: 'right', cellWidth: 28 },
        3: { halign: 'right', cellWidth: 28 },
        4: { halign: 'right', cellWidth: 25 },
        5: { halign: 'right', cellWidth: 30, fontStyle: 'bold' },
      },
    });

    y = getLastTableY(pdf, y + 36) + 6;

    // Right-aligned totals summary box
    const boxW = 78;
    const boxX = pageW - margin - boxW;
    autoTable(pdf, {
      startY: y,
      margin: { left: boxX, right: margin },
      body: [
        ['Subtotal', pdfCurrency(inv.subtotal, currency)],
        [`Tax (${inv.taxPercent}%)`, pdfCurrency(inv.taxAmount, currency)],
        ['Total Invoice Amount', pdfCurrency(inv.totalAmount, currency)],
        ['Amount Received', pdfCurrency(inv.amountPaid, currency)],
        ['Balance Outstanding Due', pdfCurrency(inv.balanceDue, currency)],
      ],
      theme: 'grid',
      bodyStyles: { fontSize: 8.5, cellPadding: 2.8, textColor: RGB.slate900 },
      columnStyles: {
        0: { cellWidth: 44, fontStyle: 'bold', fillColor: RGB.slate50 },
        1: { cellWidth: 34, halign: 'right', fontStyle: 'bold' },
      },
      didParseCell: (hookData) => {
        if (hookData.row.index === 2) {
          hookData.cell.styles.fillColor = RGB.slate900;
          hookData.cell.styles.textColor = RGB.white;
        } else if (hookData.row.index === 3 && hookData.column.index === 1) {
          hookData.cell.styles.textColor = RGB.emerald700;
        } else if (hookData.row.index === 4 && hookData.column.index === 1) {
          hookData.cell.styles.textColor = inv.balanceDue > 0 ? RGB.amber600 : RGB.emerald700;
        }
      },
    });

    const summaryEndY = getLastTableY(pdf, y + 36);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(...RGB.slate700);
    pdf.text('Amount in Words:', margin, y + 5);
    pdf.setFont('helvetica', 'italic');
    pdf.setTextColor(...RGB.slate900);
    pdf.text(numberToWords(inv.totalAmount), margin, y + 10.5, { maxWidth: contentW - boxW - 8 });

    drawSignatureFooter(pdf, company, 'Customer Signature & Stamp', summaryEndY + 12);
  }

  // =========================================================================
  // 3. SUPPLIER PURCHASE BILL VOUCHER
  // =========================================================================
  else if (doc.type === 'purchaseBill') {
    const p = doc.data;

    y = drawKpiStrip(pdf, y, [
      {
        label: 'SUPPLIER / VENDOR',
        value: p.supplierName,
        sub: `Category: ${p.category}`,
      },
      {
        label: 'PAYMENT STATUS',
        value: p.paymentStatus.toUpperCase(),
        sub: `Mode: ${p.paymentMode}  ·  Due: ${formatDate(p.dueDate)}`,
        accent:
          p.paymentStatus === 'Paid'
            ? RGB.emerald700
            : p.paymentStatus === 'Partial'
            ? RGB.amber600
            : RGB.rose700,
      },
    ]);

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Supplier Bill Description', 'Bill Amount', 'Amount Paid', 'Balance Payable']],
      body: [
        [
          p.itemsDescription,
          pdfCurrency(p.totalAmount, currency),
          pdfCurrency(p.amountPaid, currency),
          pdfCurrency(p.balanceDue, currency),
        ],
      ],
      theme: 'grid',
      headStyles: { fillColor: RGB.slate900, textColor: RGB.white, fontSize: 8.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8.5, textColor: RGB.slate900, cellPadding: 4 },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { halign: 'right', cellWidth: 32, fontStyle: 'bold' },
        2: { halign: 'right', cellWidth: 32, textColor: RGB.emerald700, fontStyle: 'bold' },
        3: { halign: 'right', cellWidth: 32, textColor: p.balanceDue > 0 ? RGB.rose700 : RGB.emerald700, fontStyle: 'bold' },
      },
    });

    y = getLastTableY(pdf, y + 36) + 6;
    pdf.setFillColor(...RGB.slate50);
    pdf.setDrawColor(...RGB.slate200);
    pdf.roundedRect(margin, y, contentW, 11, 1.2, 1.2, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(...RGB.slate700);
    pdf.text('Bill Total in Words:', margin + 3, y + 6.8);
    pdf.setFont('helvetica', 'italic');
    pdf.setTextColor(...RGB.slate900);
    pdf.text(numberToWords(p.totalAmount), margin + 35, y + 6.8, { maxWidth: contentW - 39 });

    drawSignatureFooter(pdf, company, 'Supplier / Vendor Acknowledgement', y + 18);
  }

  // =========================================================================
  // 4. STAFF SALARY PAY SLIP
  // =========================================================================
  else if (doc.type === 'salarySlip') {
    const s = doc.data;
    const rate =
      s.dailyRate && s.dailyRate > 0
        ? s.dailyRate
        : Math.round((s.baseSalary / Math.max(1, s.attendanceDays)) * 100) / 100;

    y = drawKpiStrip(pdf, y, [
      {
        label: 'EMPLOYEE DETAILS',
        value: s.employeeName,
        sub: `ID: ${s.employeeId}  ·  ${s.designation}`,
      },
      {
        label: 'PAY PERIOD & ATTENDANCE',
        value: s.monthYear,
        sub: `${s.attendanceDays} Days Worked  ·  Mode: ${s.paymentMode}`,
      },
      {
        label: 'DISBURSEMENT STATUS',
        value: s.paymentStatus.toUpperCase(),
        sub: s.paymentDate ? `Paid: ${formatDate(s.paymentDate)}` : 'Pending Disbursement',
        accent: s.paymentStatus === 'Paid' ? RGB.emerald700 : RGB.rose700,
      },
    ]);

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Earnings Component', 'Amount', 'Deductions Component', 'Amount']],
      body: [
        [
          `Daily Wages (${pdfCurrency(rate, currency)} x ${s.attendanceDays} days)`,
          pdfCurrency(s.baseSalary, currency),
          'Salary Advances / Recoveries',
          pdfCurrency(s.advanceDeductions, currency),
        ],
        [
          'Overtime & Performance Bonus',
          pdfCurrency(s.overtimeBonus, currency),
          'Other Deductions',
          pdfCurrency(0, currency),
        ],
      ],
      foot: [
        [
          'Gross Earnings',
          pdfCurrency(s.baseSalary + s.overtimeBonus, currency),
          'Total Deductions',
          pdfCurrency(s.advanceDeductions, currency),
        ],
      ],
      theme: 'grid',
      headStyles: { fillColor: RGB.slate900, textColor: RGB.white, fontSize: 8, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8.5, textColor: RGB.slate900, cellPadding: 3.5 },
      footStyles: { fillColor: RGB.slate100, textColor: RGB.slate900, fontSize: 8.5, fontStyle: 'bold' },
      columnStyles: {
        1: { halign: 'right', cellWidth: 32, fontStyle: 'bold' },
        3: { halign: 'right', cellWidth: 32, fontStyle: 'bold', textColor: RGB.rose700 },
      },
    });

    y = getLastTableY(pdf, y + 36) + 6;
    pdf.setFillColor(...RGB.slate900);
    pdf.roundedRect(margin, y, contentW, 13, 1.5, 1.5, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(...RGB.white);
    pdf.text('NET SALARY PAYABLE', margin + 5, y + 8.2);
    pdf.setFontSize(12);
    pdf.text(pdfCurrency(s.netPayable, currency), pageW - margin - 5, y + 8.4, {
      align: 'right',
    });

    y += 17;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(...RGB.slate700);
    pdf.text('Net Pay in Words:', margin, y);
    pdf.setFont('helvetica', 'italic');
    pdf.setTextColor(...RGB.slate900);
    pdf.text(numberToWords(s.netPayable), margin + 30, y, { maxWidth: contentW - 34 });

    drawSignatureFooter(pdf, company, 'Employee Signature', y + 12);
  }

  // =========================================================================
  // 5. DAILY EXPENSE VOUCHER
  // =========================================================================
  else if (doc.type === 'expenseVoucher') {
    const e = doc.data;

    y = drawKpiStrip(pdf, y, [
      {
        label: 'PAID TO (PAYEE)',
        value: e.paidTo,
        sub: `Category: ${e.category}`,
      },
      {
        label: 'PAYMENT DETAILS',
        value: e.paymentMode,
        sub: `Approved By: ${e.approvedBy}`,
      },
      {
        label: 'EXPENSE AMOUNT',
        value: pdfCurrency(e.amount, currency),
        sub: `Voucher #${e.voucherNo}`,
        accent: RGB.rose700,
      },
    ]);

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Expense Category', 'Description / Purpose', 'Payment Mode', 'Amount']],
      body: [[e.category, e.description, e.paymentMode, pdfCurrency(e.amount, currency)]],
      foot: [['', 'TOTAL EXPENSE VOUCHER', '', pdfCurrency(e.amount, currency)]],
      theme: 'grid',
      headStyles: { fillColor: RGB.slate900, textColor: RGB.white, fontSize: 8.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8.5, textColor: RGB.slate900, cellPadding: 4 },
      footStyles: { fillColor: RGB.slate100, textColor: RGB.slate900, fontSize: 9, fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 42 },
        1: { cellWidth: 'auto' },
        2: { cellWidth: 28 },
        3: { halign: 'right', cellWidth: 34, fontStyle: 'bold' },
      },
    });

    y = getLastTableY(pdf, y + 36) + 6;
    pdf.setFillColor(...RGB.slate50);
    pdf.setDrawColor(...RGB.slate200);
    pdf.roundedRect(margin, y, contentW, 11, 1.2, 1.2, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(...RGB.slate700);
    pdf.text('Amount in Words:', margin + 3, y + 6.8);
    pdf.setFont('helvetica', 'italic');
    pdf.setTextColor(...RGB.slate900);
    pdf.text(numberToWords(e.amount), margin + 32, y + 6.8, { maxWidth: contentW - 36 });

    drawSignatureFooter(pdf, company, "Payee / Receiver's Signature", y + 18);
  }

  // =========================================================================
  // 6. DAY-BY-DAY / MONTHLY / YEARLY FINANCIAL PERFORMANCE REPORT (A4)
  // =========================================================================
  else if (doc.type === 'monthlyReport') {
    const r = doc.data;
    const gran: ReportGranularity = r.granularity || 'monthly';
    const periodColLabel =
      gran === 'daily' ? 'Date' : gran === 'yearly' ? 'Year' : 'Month';
    const deltaColLabel =
      gran === 'daily' ? 'Sales DoD' : gran === 'yearly' ? 'Sales YoY' : 'Sales MoM';
    const unitLabel =
      gran === 'daily' ? 'days' : gran === 'yearly' ? 'yrs' : 'mo';
    const sectionHeading =
      gran === 'daily'
        ? 'Day-by-Day Financial Performance Ledger'
        : gran === 'yearly'
        ? 'Yearly Financial Performance Ledger'
        : 'Month-over-Month Financial Performance Ledger';

    const expRatio =
      r.totals.salesRevenue > 0
        ? `${((r.totals.expensesTotal / r.totals.salesRevenue) * 100).toFixed(1)}% of sales`
        : '—';

    y = drawKpiStrip(pdf, y, [
      {
        label: 'TOTAL SALES REVENUE',
        value: pdfCurrency(r.totals.salesRevenue, currency),
        sub: `Collected: ${pdfCurrency(r.totals.salesCollected, currency)}`,
        accent: RGB.emerald700,
      },
      {
        label: 'NET CASH FLOW (DAY BOOK)',
        value: `${r.totals.netCashFlow >= 0 ? '+' : ''}${pdfCurrency(r.totals.netCashFlow, currency)}`,
        sub: `In: ${pdfCurrency(r.totals.dayBookInflow, currency)}`,
        accent: r.totals.netCashFlow >= 0 ? RGB.blue700 : RGB.rose700,
      },
      {
        label: 'DAILY OPERATING EXPENSES',
        value: pdfCurrency(r.totals.expensesTotal, currency),
        sub: `Expense ratio: ${expRatio}`,
        accent: RGB.rose700,
      },
      {
        label: 'NET OPERATING SURPLUS',
        value: pdfCurrency(r.totals.netSurplus, currency),
        sub: `Range: ${r.periodLabel}`,
        accent: r.totals.netSurplus >= 0 ? RGB.emerald700 : RGB.rose700,
      },
    ]);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(...RGB.slate900);
    pdf.text(sectionHeading, margin, y);
    y += 3;

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [
        [
          periodColLabel,
          'Sales Revenue',
          deltaColLabel,
          'Purchases',
          'Staff Salary',
          'Day Book In',
          'Day Book Out',
          'Net Cash Flow',
          'Expenses',
          'Net Surplus',
        ],
      ],
      body: r.monthlyRows.map((row) => [
        `${row.monthLabel} (${
          row.salesCount +
          row.dayBookCount +
          row.expensesCount +
          (row.purchasesCount || 0) +
          (row.salaryCount || 0)
        })`,
        pdfCurrency(row.salesRevenue, currency),
        row.salesMoM !== null ? `${row.salesMoM >= 0 ? '+' : ''}${row.salesMoM.toFixed(1)}%` : '—',
        pdfCurrency(row.purchasesTotal || 0, currency),
        pdfCurrency(row.salaryTotal || 0, currency),
        pdfCurrency(row.dayBookInflow, currency),
        pdfCurrency(row.dayBookOutflow, currency),
        `${row.netCashFlow >= 0 ? '+' : ''}${pdfCurrency(row.netCashFlow, currency)}`,
        pdfCurrency(row.expensesTotal, currency),
        pdfCurrency(row.netSurplus, currency),
      ]),
      foot: [
        [
          `PERIOD TOTALS (${r.monthlyRows.length} ${unitLabel})`,
          pdfCurrency(r.totals.salesRevenue, currency),
          '—',
          pdfCurrency(r.totals.purchasesTotal || 0, currency),
          pdfCurrency(r.totals.salaryTotal || 0, currency),
          pdfCurrency(r.totals.dayBookInflow, currency),
          pdfCurrency(r.totals.dayBookOutflow, currency),
          `${r.totals.netCashFlow >= 0 ? '+' : ''}${pdfCurrency(r.totals.netCashFlow, currency)}`,
          pdfCurrency(r.totals.expensesTotal, currency),
          pdfCurrency(r.totals.netSurplus, currency),
        ],
      ],
      theme: 'striped',
      headStyles: { fillColor: RGB.slate900, textColor: RGB.white, fontSize: 7, fontStyle: 'bold' },
      bodyStyles: { fontSize: 7, textColor: RGB.slate900, cellPadding: 2.3 },
      footStyles: { fillColor: RGB.slate100, textColor: RGB.slate900, fontSize: 7.3, fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 'auto', fontStyle: 'bold' },
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right', fontStyle: 'bold' },
        8: { halign: 'right' },
        9: { halign: 'right', fontStyle: 'bold' },
      },
    });

    if (r.expenseCategories.length > 0) {
      y = getLastTableY(pdf, y + 50) + 8;
      if (y > pdf.internal.pageSize.getHeight() - 48) {
        pdf.addPage();
        y = 18;
      }

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.5);
      pdf.setTextColor(...RGB.slate900);
      pdf.text(
        `Expense Breakdown by Category${r.selectedMonthLabel ? ` (${r.selectedMonthLabel})` : ` (${r.periodLabel})`}`,
        margin,
        y
      );
      y += 3;

      autoTable(pdf, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Expense Category', 'Vouchers', 'Share of Spend', 'Total Amount']],
        body: r.expenseCategories.map((c) => [
          c.category,
          String(c.count),
          `${c.sharePercent.toFixed(1)}%`,
          pdfCurrency(c.amount, currency),
        ]),
        theme: 'grid',
        headStyles: { fillColor: RGB.slate700, textColor: RGB.white, fontSize: 7.8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 7.8, textColor: RGB.slate900, cellPadding: 2.6 },
        columnStyles: {
          0: { cellWidth: 'auto' },
          1: { halign: 'right', cellWidth: 24 },
          2: { halign: 'right', cellWidth: 32 },
          3: { halign: 'right', cellWidth: 40, fontStyle: 'bold' },
        },
      });
    }
  }

  // =========================================================================
  // 7. DAY BOOK LEDGER STATEMENT
  // =========================================================================
  else if (doc.type === 'dayBookReport') {
    const d = doc.data;
    const showEmptyColumns = options?.showEmptyColumns ?? false;
    const allDayBookColumnIndices = Array.from({ length: 11 }, (_, index) => index);
    const dayBookColumnHasData = [
      true,
      true,
      true,
      d.rows.some((row) => Boolean(row.partyName?.trim())),
      d.rows.some((row) => Boolean(row.accountType)),
      d.rows.some((row) => Number(row.cashIn || 0) !== 0),
      d.rows.some((row) => Number(row.cashOut || 0) !== 0),
      d.openingCash !== 0 || d.closingCash !== 0 || d.rows.some((row) => row.calculatedCashBal !== 0),
      d.rows.some((row) => Number(row.bankIn || 0) !== 0),
      d.rows.some((row) => Number(row.bankOut || 0) !== 0),
      d.openingBank !== 0 || d.closingBank !== 0 || d.rows.some((row) => row.calculatedBankBal !== 0),
    ];
    const visibleDayBookColumnIndices = allDayBookColumnIndices.filter(
      (index) => showEmptyColumns || dayBookColumnHasData[index]
    );

    y = drawKpiStrip(pdf, y, [
      {
        label: 'OPENING CASH / BANK',
        value: pdfCurrency(d.openingCash + d.openingBank, currency),
        sub: `Cash: ${pdfCurrency(d.openingCash, currency)}  |  Bank: ${pdfCurrency(d.openingBank, currency)}`,
      },
      {
        label: 'PERIOD CASH FLOW',
        value: `+${pdfCurrency(d.totalCashIn, currency)}`,
        sub: `Cash Out: -${pdfCurrency(d.totalCashOut, currency)}`,
        accent: RGB.emerald700,
      },
      {
        label: 'CLOSING CASH IN HAND',
        value: pdfCurrency(d.closingCash, currency),
        sub: `${d.rows.length} ledger entries`,
        accent: RGB.emerald700,
      },
      {
        label: 'CLOSING BANK BALANCE',
        value: pdfCurrency(d.closingBank, currency),
        sub: `Bank In: ${pdfCurrency(d.totalBankIn, currency)}`,
        accent: RGB.blue700,
      },
    ]);

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [[
        'Date',
        'Voucher #',
        'Particulars',
        'Party',
        'Type',
        'Cash In',
        'Cash Out',
        'Cash Bal',
        'Bank In',
        'Bank Out',
        'Bank Bal',
      ].filter((_, index) => visibleDayBookColumnIndices.includes(index))],
      body: [
        [
          '—',
          'OPENING',
          'Opening Cash & Bank Reserves',
          company.name,
          'Capital',
          '—',
          '—',
          pdfCurrency(d.openingCash, currency),
          '—',
          '—',
          pdfCurrency(d.openingBank, currency),
        ],
        ...d.rows.map((row) => [
          formatDate(row.date),
          row.voucherNo,
          row.particulars,
          row.partyName,
          row.accountType,
          row.cashIn > 0 ? pdfCurrency(row.cashIn, currency) : '—',
          row.cashOut > 0 ? pdfCurrency(row.cashOut, currency) : '—',
          pdfCurrency(row.calculatedCashBal, currency),
          row.bankIn > 0 ? pdfCurrency(row.bankIn, currency) : '—',
          row.bankOut > 0 ? pdfCurrency(row.bankOut, currency) : '—',
          pdfCurrency(row.calculatedBankBal, currency),
        ]),
      ].map((row) => row.filter((_, index) => visibleDayBookColumnIndices.includes(index))),
      foot: [[
        '',
        'TOTALS',
        `${d.rows.length} Transactions (${d.filterSummary})`,
        '',
        '',
        pdfCurrency(d.totalCashIn, currency),
        pdfCurrency(d.totalCashOut, currency),
        pdfCurrency(d.closingCash, currency),
        pdfCurrency(d.totalBankIn, currency),
        pdfCurrency(d.totalBankOut, currency),
        pdfCurrency(d.closingBank, currency),
      ].filter((_, index) => visibleDayBookColumnIndices.includes(index))],
      theme: 'striped',
      headStyles: { fillColor: RGB.slate900, textColor: RGB.white, fontSize: 6.8, fontStyle: 'bold' },
      bodyStyles: { fontSize: 6.8, textColor: RGB.slate900, cellPadding: 2.1 },
      footStyles: { fillColor: RGB.slate100, textColor: RGB.slate900, fontSize: 7, fontStyle: 'bold' },
      columnStyles: Object.fromEntries(
        visibleDayBookColumnIndices.map((originalIndex, visibleIndex) => [
          visibleIndex,
          ({
            0: { cellWidth: 20 },
            1: { cellWidth: 20, fontStyle: 'bold' },
            2: { cellWidth: 'auto' },
            3: { cellWidth: 28 },
            4: { cellWidth: 21 },
            5: { halign: 'right', cellWidth: 21 },
            6: { halign: 'right', cellWidth: 21 },
            7: { halign: 'right', cellWidth: 23, fontStyle: 'bold' },
            8: { halign: 'right', cellWidth: 21 },
            9: { halign: 'right', cellWidth: 21 },
            10: { halign: 'right', cellWidth: 23, fontStyle: 'bold' },
          } as Record<number, object>)[originalIndex],
        ])
      ),
    });
  }

  // =========================================================================
  // 8. MONTHLY EXPENSE BUDGET UTILIZATION REPORT
  // =========================================================================
  else if (doc.type === 'budgetReport') {
    const b = doc.data;

    y = drawKpiStrip(pdf, y, [
      {
        label: 'TOTAL MONTHLY BUDGET',
        value: pdfCurrency(b.totalBudget, currency),
        sub: `${b.rows.length} Expense Categories`,
      },
      {
        label: 'ACTUAL RECORDED SPEND',
        value: pdfCurrency(b.totalActual, currency),
        sub: `${b.overallPercent.toFixed(1)}% of monthly cap`,
        accent: b.overallPercent > 100 ? RGB.rose700 : RGB.slate900,
      },
      {
        label: b.totalRemaining >= 0 ? 'REMAINING ALLOWANCE' : 'OVER MONTHLY BUDGET',
        value:
          b.totalRemaining >= 0
            ? pdfCurrency(b.totalRemaining, currency)
            : `-${pdfCurrency(Math.abs(b.totalRemaining), currency)}`,
        sub: b.monthLabel,
        accent: b.totalRemaining >= 0 ? RGB.emerald700 : RGB.rose700,
      },
      {
        label: 'CATEGORY HEALTH',
        value: `${b.overCount} Over · ${b.nearCount} Near`,
        sub: `${b.onTrackCount} On Track`,
        accent: b.overCount > 0 ? RGB.rose700 : RGB.emerald700,
      },
    ]);

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [
        [
          'Expense Category',
          'Monthly Limit',
          'Actual Spent',
          'Remaining',
          'Utilization',
          'Status',
        ],
      ],
      body: b.rows.map((row) => [
        `${row.category} (${row.voucherCount})`,
        pdfCurrency(row.limit, currency),
        pdfCurrency(row.actual, currency),
        row.remaining < 0
          ? `-${pdfCurrency(Math.abs(row.remaining), currency)}`
          : pdfCurrency(row.remaining, currency),
        `${row.percent.toFixed(1)}%`,
        row.statusLabel,
      ]),
      foot: [
        [
          `TOTAL MONTHLY BUDGET (${b.monthLabel})`,
          pdfCurrency(b.totalBudget, currency),
          pdfCurrency(b.totalActual, currency),
          b.totalRemaining < 0
            ? `-${pdfCurrency(Math.abs(b.totalRemaining), currency)}`
            : pdfCurrency(b.totalRemaining, currency),
          `${b.overallPercent.toFixed(1)}%`,
          b.overCount > 0 ? `${b.overCount} Over Limit` : 'Within Limit',
        ],
      ],
      theme: 'grid',
      headStyles: { fillColor: RGB.slate900, textColor: RGB.white, fontSize: 8, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8, textColor: RGB.slate900, cellPadding: 3.4 },
      footStyles: { fillColor: RGB.slate100, textColor: RGB.slate900, fontSize: 8.2, fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 'auto', fontStyle: 'bold' },
        1: { halign: 'right', cellWidth: 28 },
        2: { halign: 'right', cellWidth: 28, fontStyle: 'bold' },
        3: { halign: 'right', cellWidth: 28 },
        4: { halign: 'right', cellWidth: 34 },
        5: { cellWidth: 26, fontStyle: 'bold' },
      },
      didDrawCell: (hookData) => {
        // Draw crisp vector progress bar inside Utilization column for body rows
        if (hookData.section === 'body' && hookData.column.index === 4) {
          const row = b.rows[hookData.row.index];
          if (!row) return;
          const barW = 16;
          const barH = 2.4;
          const barX = hookData.cell.x + 2.5;
          const barY = hookData.cell.y + (hookData.cell.height - barH) / 2;
          const fillW = Math.min(barW, Math.max(0, (row.percent / 100) * barW));

          pdf.setFillColor(...RGB.slate200);
          pdf.rect(barX, barY, barW, barH, 'F');
          const barColor =
            row.statusLabel.includes('Over') || row.statusLabel.includes('Unbudgeted')
              ? RGB.rose600
              : row.statusLabel.includes('Near')
              ? RGB.amber600
              : RGB.emerald600;
          pdf.setFillColor(...barColor);
          if (fillW > 0) {
            pdf.rect(barX, barY, fillW, barH, 'F');
          }
        }
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.column.index === 5) {
          const val = String(hookData.cell.raw || '');
          if (val.includes('Over') || val.includes('Unbudgeted')) {
            hookData.cell.styles.textColor = RGB.rose700;
          } else if (val.includes('Near')) {
            hookData.cell.styles.textColor = RGB.amber600;
          } else {
            hookData.cell.styles.textColor = RGB.emerald700;
          }
        }
      },
    });
  }

  // =========================================================================
  // 9. EXECUTIVE FINANCIAL POSITION SUMMARY
  // =========================================================================
  else if (doc.type === 'executiveReport') {
    const ex = doc.data;

    y = drawKpiStrip(pdf, y, [
      {
        label: 'TOTAL LIQUID RESERVES',
        value: pdfCurrency(ex.currentCash + ex.currentBank, currency),
        sub: `Cash: ${pdfCurrency(ex.currentCash, currency)}  ·  Bank: ${pdfCurrency(ex.currentBank, currency)}`,
        accent: RGB.emerald700,
      },
      {
        label: 'TOTAL SALES REVENUE',
        value: pdfCurrency(ex.totalSalesRevenue, currency),
        sub: `Receivables: ${pdfCurrency(ex.totalReceivables, currency)}`,
      },
      {
        label: 'TOTAL PURCHASES (COGS)',
        value: pdfCurrency(ex.totalPurchasesCost, currency),
        sub: `Payables: ${pdfCurrency(ex.totalPayables, currency)}`,
      },
      {
        label: 'ESTIMATED NET PROFIT',
        value: pdfCurrency(ex.netProfit, currency),
        sub: `Gross: ${pdfCurrency(ex.grossProfit, currency)}`,
        accent: ex.netProfit >= 0 ? RGB.emerald700 : RGB.rose700,
      },
    ]);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(...RGB.slate900);
    pdf.text('Comprehensive Financial Position Statement', margin, y);
    y += 3;

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Account Category', 'Primary Metric', 'Settled / Active', 'Outstanding / Due']],
      body: [
        [
          'Cash & Bank Liquidity',
          `Cash: ${pdfCurrency(ex.currentCash, currency)}`,
          `Bank: ${pdfCurrency(ex.currentBank, currency)}`,
          `Combined: ${pdfCurrency(ex.currentCash + ex.currentBank, currency)}`,
        ],
        [
          'Sales & Accounts Receivable',
          pdfCurrency(ex.totalSalesRevenue, currency),
          pdfCurrency(ex.totalSalesReceived, currency),
          pdfCurrency(ex.totalReceivables, currency),
        ],
        [
          'Supplier Purchases & Payables',
          pdfCurrency(ex.totalPurchasesCost, currency),
          pdfCurrency(ex.totalPurchasesPaid, currency),
          pdfCurrency(ex.totalPayables, currency),
        ],
        [
          'Staff Payroll Commitment',
          pdfCurrency(ex.totalSalary, currency),
          pdfCurrency(ex.totalSalaryPaid, currency),
          pdfCurrency(ex.totalSalaryPending, currency),
        ],
        [
          'Daily Operating Expenses',
          pdfCurrency(ex.totalExpenses, currency),
          pdfCurrency(ex.totalExpenses, currency),
          pdfCurrency(0, currency),
        ],
        [
          'Loans & Bank EMI Facilities',
          `EMI: ${pdfCurrency(ex.monthlyEMITotal, currency)}/mo`,
          'Active Facilities',
          pdfCurrency(ex.totalLoansOutstanding, currency),
        ],
        [
          'Pending Cheques Clearance',
          `Receivable: ${pdfCurrency(ex.pendingReceivedCheques, currency)}`,
          `Issued: ${pdfCurrency(ex.pendingIssuedCheques, currency)}`,
          pdfCurrency(ex.pendingReceivedCheques - ex.pendingIssuedCheques, currency),
        ],
      ],
      foot: [
        [
          'NET OPERATING PROFIT (Sales − Purchases − Expenses − Payroll)',
          '',
          '',
          pdfCurrency(ex.netProfit, currency),
        ],
      ],
      theme: 'grid',
      headStyles: { fillColor: RGB.slate900, textColor: RGB.white, fontSize: 8, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8, textColor: RGB.slate900, cellPadding: 3.2 },
      footStyles: { fillColor: RGB.slate100, textColor: RGB.slate900, fontSize: 8.5, fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 'auto', fontStyle: 'bold' },
        1: { halign: 'right', cellWidth: 36 },
        2: { halign: 'right', cellWidth: 36 },
        3: { halign: 'right', cellWidth: 38, fontStyle: 'bold' },
      },
    });

    if (ex.expenseCategories.length > 0) {
      y = getLastTableY(pdf, y + 60) + 8;
      if (y > pdf.internal.pageSize.getHeight() - 48) {
        pdf.addPage();
        y = 18;
      }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.5);
      pdf.setTextColor(...RGB.slate900);
      pdf.text('Operating Overhead Distribution', margin, y);
      y += 3;

      autoTable(pdf, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Category', 'Vouchers', 'Share', 'Amount']],
        body: ex.expenseCategories.map((c) => [
          c.category,
          String(c.count),
          `${c.sharePercent.toFixed(1)}%`,
          pdfCurrency(c.amount, currency),
        ]),
        theme: 'striped',
        headStyles: { fillColor: RGB.slate700, textColor: RGB.white, fontSize: 7.8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 7.8, textColor: RGB.slate900, cellPadding: 2.6 },
        columnStyles: {
          0: { cellWidth: 'auto' },
          1: { halign: 'right', cellWidth: 22 },
          2: { halign: 'right', cellWidth: 24 },
          3: { halign: 'right', cellWidth: 36, fontStyle: 'bold' },
        },
      });
    }
  }

  // =========================================================================
  // 10. ACTIVITY HISTORY & AUDIT TRAIL REPORT (A4)
  // =========================================================================
  else if (doc.type === 'historyReport') {
    const h = doc.data;
    y = drawKpiStrip(pdf, y, [
      {
        label: 'TOTAL AUDIT RECORDS',
        value: `${h.rows.length} Events`,
        sub: h.filterSummary,
      },
      {
        label: 'OPERATOR FILTER',
        value: h.operatorFilter === 'all' ? 'All Operators' : h.operatorFilter,
        sub: 'Full Who & When Compliance Trail',
      },
    ]);

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['#', 'Date & Time (When)', 'Operator (Who)', 'Action', 'Module', 'Ref #', 'Entity / Party', 'Details', 'Amount']],
      body: h.rows.map((row, idx) => [
        String(h.rows.length - idx),
        row.timestamp,
        row.user,
        row.action,
        row.module,
        row.referenceNo || '—',
        row.partyOrSubject,
        row.details,
        row.amount !== undefined && row.amount > 0 ? pdfCurrency(row.amount, currency) : '—',
      ]),
      theme: 'striped',
      headStyles: { fillColor: RGB.slate900, textColor: RGB.white, fontSize: 7, fontStyle: 'bold' },
      bodyStyles: { fontSize: 6.8, textColor: RGB.slate900, cellPadding: 2.2 },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 34 },
        2: { cellWidth: 36, fontStyle: 'bold' },
        3: { cellWidth: 20 },
        4: { cellWidth: 22 },
        5: { cellWidth: 20 },
        6: { cellWidth: 30 },
        7: { cellWidth: 'auto' },
        8: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
      },
    });
  }

  // =========================================================================
  // 11. LINKED ENTITY ACCOUNT STATEMENT (STAFF / CUSTOMER / SUPPLIER / LENDER)
  // =========================================================================
  else if (doc.type === 'entityStatement') {
    const p = doc.data.profile;

    if (p.type === 'staff') {
      y = drawKpiStrip(pdf, y, [
        {
          label: 'STAFF ID & POSITION',
          value: p.codeOrId || 'STAFF',
          sub: `${p.subtitle} · ${pdfCurrency(p.dailyRate || 0, currency)}/day`,
        },
        {
          label: 'TOTAL SALARY PAID',
          value: pdfCurrency(p.totalPaid, currency),
          sub: `${p.totalDaysWorked} Days Worked · Earned: ${pdfCurrency(p.totalBilledOrEarned, currency)}`,
          accent: RGB.emerald700,
        },
        {
          label: 'PENDING SALARY',
          value: pdfCurrency(p.outstandingBalance, currency),
          sub: `Bonus: ${pdfCurrency(p.totalBonus, currency)}`,
          accent: p.outstandingBalance > 0 ? RGB.amber600 : RGB.slate900,
        },
        {
          label: 'STAFF LOAN BALANCE',
          value: pdfCurrency(p.loanBalance, currency),
          sub: `Issued: ${pdfCurrency(p.loanIssued, currency)} · Repaid: ${pdfCurrency(p.loanRepaid, currency)}`,
          accent: p.loanBalance > 0 ? RGB.rose700 : RGB.emerald700,
        },
      ]);

      if (p.salaryRecords.length > 0) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.setTextColor(...RGB.slate900);
        pdf.text('Linked Salary Records', margin, y);
        y += 3;
        autoTable(pdf, {
          startY: y,
          margin: { left: margin, right: margin },
          head: [['Period', 'Days', 'Rate', 'Earned', 'Bonus', 'Adv Ded', 'Loan Ded', 'Net Payable', 'Status']],
          body: p.salaryRecords.map((s) => [
            s.monthYear,
            String(s.attendanceDays),
            pdfCurrency(s.dailyRate, currency),
            pdfCurrency(s.baseSalary, currency),
            pdfCurrency(s.overtimeBonus, currency),
            pdfCurrency(s.advanceDeductions, currency),
            pdfCurrency(s.loanDeductions || 0, currency),
            pdfCurrency(s.netPayable, currency),
            s.paymentStatus,
          ]),
          theme: 'striped',
          headStyles: { fillColor: RGB.slate900, textColor: RGB.white, fontSize: 7.2 },
          bodyStyles: { fontSize: 7.2, textColor: RGB.slate900, cellPadding: 2.2 },
        });
        y = getLastTableY(pdf, y + 30) + 7;
      }

      if (p.staffLoanRecords.length > 0) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.setTextColor(...RGB.slate900);
        pdf.text('Linked Staff Loan Ledger', margin, y);
        y += 3;
        autoTable(pdf, {
          startY: y,
          margin: { left: margin, right: margin },
          head: [['Loan ID', 'Date', 'Notes', 'Loan Amount', 'Total Repaid', 'Balance Remaining', 'Status']],
          body: p.staffLoanRecords.map((l) => [
            l.loanId,
            formatDate(l.date),
            l.notes,
            pdfCurrency(l.loanAmount, currency),
            pdfCurrency(l.totalRepaid, currency),
            pdfCurrency(l.balanceRemaining, currency),
            l.status,
          ]),
          theme: 'grid',
          headStyles: { fillColor: RGB.slate700, textColor: RGB.white, fontSize: 7.4 },
          bodyStyles: { fontSize: 7.4, textColor: RGB.slate900, cellPadding: 2.4 },
        });
        y = getLastTableY(pdf, y + 24) + 7;
      }
    } else if (p.type === 'customer') {
      y = drawKpiStrip(pdf, y, [
        {
          label: 'CUSTOMER PROFILE',
          value: p.displayName,
          sub: p.contactNo ? `Phone: ${p.contactNo}` : `${p.salesRecords.length} Invoices`,
        },
        {
          label: 'TOTAL SALES BILLED',
          value: pdfCurrency(p.totalBilledOrEarned, currency),
          sub: `${p.salesRecords.length} Sales Invoices`,
        },
        {
          label: 'TOTAL COLLECTED',
          value: pdfCurrency(p.totalPaid, currency),
          sub: `Day Book In: ${pdfCurrency(p.dayBookInflow, currency)}`,
          accent: RGB.emerald700,
        },
        {
          label: 'BALANCE RECEIVABLE DUE',
          value: pdfCurrency(p.outstandingBalance, currency),
          sub: `Pending Cheques: ${p.pendingChequesCount}`,
          accent: p.outstandingBalance > 0 ? RGB.amber600 : RGB.emerald700,
        },
      ]);

      if (p.salesRecords.length > 0) {
        autoTable(pdf, {
          startY: y,
          margin: { left: margin, right: margin },
          head: [['Invoice #', 'Date', 'Items', 'Total Amount', 'Paid', 'Balance Due', 'Status']],
          body: p.salesRecords.map((s) => [
            s.invoiceNo,
            formatDate(s.date),
            s.itemsDescription,
            pdfCurrency(s.totalAmount, currency),
            pdfCurrency(s.amountPaid, currency),
            pdfCurrency(s.balanceDue, currency),
            s.paymentStatus,
          ]),
          theme: 'striped',
          headStyles: { fillColor: RGB.slate900, textColor: RGB.white, fontSize: 7.5 },
          bodyStyles: { fontSize: 7.5, textColor: RGB.slate900, cellPadding: 2.5 },
        });
        y = getLastTableY(pdf, y + 30) + 7;
      }
    } else if (p.type === 'supplier') {
      y = drawKpiStrip(pdf, y, [
        {
          label: 'SUPPLIER PROFILE',
          value: p.displayName,
          sub: p.category ? `Category: ${p.category}` : `${p.purchaseRecords.length} Bills`,
        },
        {
          label: 'TOTAL PURCHASES',
          value: pdfCurrency(p.totalBilledOrEarned, currency),
          sub: `${p.purchaseRecords.length} Purchase Bills`,
        },
        {
          label: 'TOTAL PAID TO SUPPLIER',
          value: pdfCurrency(p.totalPaid, currency),
          sub: `Day Book Out: ${pdfCurrency(p.dayBookOutflow, currency)}`,
          accent: RGB.emerald700,
        },
        {
          label: 'PAYABLE BALANCE DUE',
          value: pdfCurrency(p.outstandingBalance, currency),
          sub: `Pending Cheques: ${p.pendingChequesCount}`,
          accent: p.outstandingBalance > 0 ? RGB.rose700 : RGB.emerald700,
        },
      ]);

      if (p.purchaseRecords.length > 0) {
        autoTable(pdf, {
          startY: y,
          margin: { left: margin, right: margin },
          head: [['Bill #', 'Date', 'Items / Stock', 'Bill Total', 'Amount Paid', 'Balance Due', 'Status']],
          body: p.purchaseRecords.map((b) => [
            b.billNo,
            formatDate(b.date),
            b.itemsDescription,
            pdfCurrency(b.totalAmount, currency),
            pdfCurrency(b.amountPaid, currency),
            pdfCurrency(b.balanceDue, currency),
            b.paymentStatus,
          ]),
          theme: 'striped',
          headStyles: { fillColor: RGB.slate900, textColor: RGB.white, fontSize: 7.5 },
          bodyStyles: { fontSize: 7.5, textColor: RGB.slate900, cellPadding: 2.5 },
        });
        y = getLastTableY(pdf, y + 30) + 7;
      }
    } else {
      y = drawKpiStrip(pdf, y, [
        { label: 'PARTY / ENTITY', value: p.displayName, sub: p.subtitle },
        {
          label: 'TOTAL INFLOW / PRINCIPAL',
          value: pdfCurrency(p.totalBilledOrEarned, currency),
          accent: RGB.emerald700,
        },
        {
          label: 'TOTAL OUTFLOW / PAID',
          value: pdfCurrency(p.totalPaid, currency),
        },
        {
          label: 'OUTSTANDING / NET BALANCE',
          value: pdfCurrency(p.outstandingBalance, currency),
          accent: p.outstandingBalance >= 0 ? RGB.blue700 : RGB.rose700,
        },
      ]);
    }

    if (p.dayBookRecords.length > 0) {
      if (y > pdf.internal.pageSize.getHeight() - 48) {
        pdf.addPage();
        y = 18;
      }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      pdf.setTextColor(...RGB.slate900);
      pdf.text('Linked Day Book Cash & Bank Vouchers', margin, y);
      y += 3;
      autoTable(pdf, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Date', 'Voucher #', 'Particulars', 'Type', 'Cash In', 'Cash Out', 'Bank In', 'Bank Out']],
        body: p.dayBookRecords.map((d) => [
          formatDate(d.date),
          d.voucherNo,
          d.particulars,
          d.accountType,
          d.cashIn > 0 ? pdfCurrency(d.cashIn, currency) : '—',
          d.cashOut > 0 ? pdfCurrency(d.cashOut, currency) : '—',
          d.bankIn > 0 ? pdfCurrency(d.bankIn, currency) : '—',
          d.bankOut > 0 ? pdfCurrency(d.bankOut, currency) : '—',
        ]),
        theme: 'grid',
        headStyles: { fillColor: RGB.slate700, textColor: RGB.white, fontSize: 7.2 },
        bodyStyles: { fontSize: 7.2, textColor: RGB.slate900, cellPadding: 2.2 },
      });
    }
  }

  addPageFooters(pdf, company, footerLogoDataUrl);
  return pdf;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Generates a crisp vector PDF, caches a shareable download link on the server
 * when available, and triggers an immediate file download.
 */
export async function generateAndSavePdf(
  doc: PrintableDocument,
  company: CompanyProfile,
  currency: string,
  options?: PdfGenerationOptions
): Promise<GeneratedPdfResult> {
  const meta = getDocumentMeta(doc);
  const loadLogoDataUrl = async (fileName: string): Promise<string | undefined> => {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}assets/${fileName}`);
      if (!response.ok) return undefined;
      const blob = await response.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Unable to read logo asset.'));
        reader.readAsDataURL(blob);
      });
    } catch {
      return undefined;
    }
  };
  const [documentLogo, footerLogo] = await Promise.all([
    loadLogoDataUrl('rss_account_ledger_logo_only.png'),
    loadLogoDataUrl('razeen_smart_solution_logo.png'),
  ]);
  const pdfCompany = documentLogo ? { ...company, logoDataUrl: documentLogo } : company;
  const pdf = buildPdfInstance(doc, pdfCompany, currency, options, footerLogo);
  const pageCount = pdf.getNumberOfPages();
  const arrayBuffer = pdf.output('arraybuffer');
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);

  let serverUrl: string | undefined;
  try {
    const base64 = arrayBufferToBase64(arrayBuffer);
    const resp = await fetch('/api/prepare-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: meta.suggestedFileName,
        pdfBase64: base64,
      }),
    });
    if (resp.ok) {
      const payload = (await resp.json()) as { downloadUrl?: string };
      if (payload.downloadUrl) {
        serverUrl = payload.downloadUrl;
      }
    }
  } catch {
    // Graceful fallback to local Blob URL download
  }

  const downloadHref = serverUrl || blobUrl;
  const link = document.createElement('a');
  link.href = downloadHref;
  link.download = meta.suggestedFileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return {
    fileName: meta.suggestedFileName,
    blobUrl,
    serverUrl,
    pageCount,
  };
}
