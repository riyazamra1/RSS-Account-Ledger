import React, { useState, useMemo, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { buildExcelWorkbook, ExcelWorkbookData } from '../utils/excelExporter';
import {
  X,
  Download,
  Upload,
  FileSpreadsheet,
  Calculator,
  RotateCcw,
  Printer,
} from 'lucide-react';

interface ExcelPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  workbookData: ExcelWorkbookData;
  initialSheetName?: string;
  onExportExcel: () => void;
}

function getColLetter(index: number): string {
  let letter = '';
  let n = index;
  while (n >= 0) {
    letter = String.fromCharCode((n % 26) + 65) + letter;
    n = Math.floor(n / 26) - 1;
  }
  return letter;
}

function colLetterToIndex(col: string): number {
  let idx = 0;
  for (let i = 0; i < col.length; i++) {
    idx = idx * 26 + (col.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function evaluateSimpleFormula(formula: string, rows: (string | number)[][]): string | number {
  const sumMatch = formula.match(/^=SUM\(([A-Z]+)(\d+):([A-Z]+)(\d+)\)$/i);
  if (sumMatch) {
    const startCol = colLetterToIndex(sumMatch[1].toUpperCase());
    const startRow = parseInt(sumMatch[2], 10) - 1;
    const endCol = colLetterToIndex(sumMatch[3].toUpperCase());
    const endRow = parseInt(sumMatch[4], 10) - 1;
    let total = 0;
    for (let r = startRow; r <= endRow; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const val = rows[r]?.[c];
        const num = typeof val === 'number' ? val : parseFloat(String(val || ''));
        if (!isNaN(num)) total += num;
      }
    }
    return total;
  }
  return formula;
}

export const ExcelPreviewModal: React.FC<ExcelPreviewModalProps> = ({
  isOpen,
  onClose,
  workbookData,
  initialSheetName,
  onExportExcel,
}) => {
  const [uploadedWorkbook, setUploadedWorkbook] = useState<{
    name: string;
    workbook: XLSX.WorkBook;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showFormulas, setShowFormulas] = useState(false);
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const liveWorkbook = useMemo(() => buildExcelWorkbook(workbookData), [workbookData]);
  const activeWorkbook = uploadedWorkbook ? uploadedWorkbook.workbook : liveWorkbook;
  const sheetNames = activeWorkbook.SheetNames;

  const [activeSheet, setActiveSheet] = useState<string>(
    initialSheetName && sheetNames.includes(initialSheetName)
      ? initialSheetName
      : sheetNames[0] || 'Dashboard'
  );

  useEffect(() => {
    if (!isOpen) return;
    if (!uploadedWorkbook && initialSheetName && sheetNames.includes(initialSheetName)) {
      setActiveSheet(initialSheetName);
    } else if (!sheetNames.includes(activeSheet) && sheetNames.length > 0) {
      setActiveSheet(sheetNames[0]);
    }
    setSelectedCell({ r: 0, c: 0 });
  }, [isOpen, initialSheetName, uploadedWorkbook, sheetNames, activeSheet]);

  const sheetMatrix = useMemo(() => {
    const ws = activeWorkbook.Sheets[activeSheet];
    if (!ws) return { rows: [] as (string | number)[][], colCount: 0 };
    const rawRows = XLSX.utils.sheet_to_json<(string | number | undefined)[]>(ws, {
      header: 1,
      defval: '',
    });
    const colCount = Math.max(
      6,
      rawRows.reduce((max, row) => Math.max(max, row.length), 0)
    );
    const normalized = rawRows.map((row) => {
      const padded: (string | number)[] = [];
      for (let c = 0; c < colCount; c++) {
        const cell = row[c];
        padded.push(cell === undefined || cell === null ? '' : cell);
      }
      return padded;
    });
    return { rows: normalized, colCount };
  }, [activeWorkbook, activeSheet]);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = new Uint8Array(ev.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        if (!wb.SheetNames.length) {
          setUploadError('The uploaded file does not contain any readable sheets.');
          return;
        }
        setUploadedWorkbook({ name: file.name, workbook: wb });
        setActiveSheet(wb.SheetNames[0]);
        setSelectedCell({ r: 0, c: 0 });
      } catch {
        setUploadError('Unable to read this file. Please choose a valid .xlsx, .xls, or .csv sheet.');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const selectedRawValue = sheetMatrix.rows[selectedCell.r]?.[selectedCell.c] ?? '';
  const selectedCellAddress = `${getColLetter(selectedCell.c)}${selectedCell.r + 1}`;

  const formatCellDisplay = (val: string | number, isHeaderRow: boolean) => {
    if (typeof val === 'string' && val.startsWith('=')) {
      if (showFormulas) return val;
      const evaluated = evaluateSimpleFormula(val, sheetMatrix.rows);
      if (typeof evaluated === 'number') {
        return evaluated.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
      }
      return evaluated;
    }
    if (typeof val === 'number' && !isHeaderRow) {
      return Number.isInteger(val) && Math.abs(val) < 1000
        ? val.toString()
        : val.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          });
    }
    return String(val);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-[96vw] h-[90vh] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Excel Preview Toolbar */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {uploadedWorkbook
                  ? `Previewing File: ${uploadedWorkbook.name}`
                  : `${workbookData.company.name} — Excel Workbook Preview (.xlsx)`}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {sheetNames.length} worksheets · {sheetMatrix.rows.length} rows × {sheetMatrix.colCount} columns in "{activeSheet}"
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowFormulas((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                showFormulas
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>{showFormulas ? 'Showing Formulas' : 'Show Formulas'}</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Preview Local .xlsx</span>
            </button>

            {uploadedWorkbook && (
              <button
                type="button"
                onClick={() => {
                  setUploadedWorkbook(null);
                  setActiveSheet(liveWorkbook.SheetNames[0] || 'Dashboard');
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-md hover:bg-amber-100 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Back to Live Workbook</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={onExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .xlsx</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
              aria-label="Close Excel preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Excel Formula Bar */}
        <div className="px-4 py-1.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs shrink-0">
          <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-0.5 min-w-[54px] text-center">
            {selectedCellAddress}
          </span>
          <span className="font-serif italic font-bold text-slate-400 px-1 select-none">ƒx</span>
          <div className="flex-1 font-mono text-xs bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1 text-slate-800 dark:text-slate-200 truncate">
            {String(selectedRawValue) || <span className="text-slate-400 italic">Empty cell</span>}
          </div>
        </div>

        {uploadError && (
          <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 shrink-0">
            {uploadError}
          </div>
        )}

        {/* Excel Grid Viewport */}
        <div className="flex-1 overflow-auto bg-white dark:bg-slate-950">
          <table className="border-collapse text-xs min-w-full">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-mono text-[11px] select-none">
                <th className="w-11 py-1.5 px-2 border border-slate-300 dark:border-slate-700 bg-slate-200/70 dark:bg-slate-800 text-center sticky left-0 z-20">
                  #
                </th>
                {Array.from({ length: sheetMatrix.colCount }).map((_, cIdx) => (
                  <th
                    key={cIdx}
                    className={`py-1.5 px-3 border border-slate-300 dark:border-slate-700 text-center font-semibold min-w-[110px] ${
                      selectedCell.c === cIdx
                        ? 'bg-emerald-100/70 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        : ''
                    }`}
                  >
                    {getColLetter(cIdx)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sheetMatrix.rows.map((row, rIdx) => {
                const isTitleRow = rIdx === 0 && !uploadedWorkbook;
                const isHeaderRow = rIdx === 1 && !uploadedWorkbook;
                const firstCellStr = String(row[0] ?? '').toUpperCase();
                const isTotalRow =
                  firstCellStr.startsWith('TOTAL') || firstCellStr.includes('NET PROFIT');

                return (
                  <tr
                    key={rIdx}
                    className={
                      isTitleRow
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-bold text-emerald-900 dark:text-emerald-200'
                        : isHeaderRow
                        ? 'bg-slate-100/90 dark:bg-slate-800/90 font-semibold text-slate-800 dark:text-slate-100'
                        : isTotalRow
                        ? 'bg-slate-100 dark:bg-slate-800/80 font-bold text-slate-900 dark:text-slate-100'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/60'
                    }
                  >
                    <td
                      className={`py-1.5 px-2 border border-slate-200 dark:border-slate-800 text-center font-mono text-[11px] select-none sticky left-0 z-10 ${
                        selectedCell.r === rIdx
                          ? 'bg-emerald-100/80 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-semibold'
                          : 'bg-slate-100 dark:bg-slate-900 text-slate-400'
                      }`}
                    >
                      {rIdx + 1}
                    </td>
                    {row.map((cell, cIdx) => {
                      const isSelected = selectedCell.r === rIdx && selectedCell.c === cIdx;
                      const isFormula = typeof cell === 'string' && cell.startsWith('=');
                      const isNumeric =
                        typeof cell === 'number' ||
                        (isFormula && !showFormulas && typeof evaluateSimpleFormula(cell, sheetMatrix.rows) === 'number');

                      return (
                        <td
                          key={cIdx}
                          onClick={() => setSelectedCell({ r: rIdx, c: cIdx })}
                          className={`py-1.5 px-3 border border-slate-200 dark:border-slate-800 whitespace-nowrap cursor-cell max-w-[320px] truncate ${
                            isNumeric ? 'text-right font-mono tabular-nums' : 'text-left'
                          } ${
                            isFormula && showFormulas
                              ? 'font-mono text-emerald-700 dark:text-emerald-400 font-semibold'
                              : ''
                          } ${
                            isSelected
                              ? 'outline-2 outline-emerald-600 -outline-offset-2 bg-emerald-50/40 dark:bg-emerald-950/30'
                              : ''
                          }`}
                          title={String(cell)}
                        >
                          {formatCellDisplay(cell, isHeaderRow || isTitleRow)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bottom Excel Worksheet Tabs */}
        <div className="px-3 py-2 bg-slate-100 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto shrink-0">
          {sheetNames.map((name) => {
            const isCurrent = name === activeSheet;
            return (
              <button
                key={name}
                type="button"
                onClick={() => {
                  setActiveSheet(name);
                  setSelectedCell({ r: 0, c: 0 });
                }}
                className={`px-3 py-1.5 text-xs rounded-md whitespace-nowrap transition-colors ${
                  isCurrent
                    ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 font-semibold border border-slate-300 dark:border-slate-700 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
