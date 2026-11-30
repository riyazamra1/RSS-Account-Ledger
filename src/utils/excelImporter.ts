import * as XLSX from 'xlsx';
import { DayBookEntry, SalesEntry, PurchaseEntry, StaffSalaryEntry, DailyExpenseEntry } from '../types';

export interface ImportResult {
  dayBook?: DayBookEntry[];
  sales?: SalesEntry[];
  purchases?: PurchaseEntry[];
  salary?: StaffSalaryEntry[];
  expenses?: DailyExpenseEntry[];
  sheetNames: string[];
}

export function parseExcelFile(file: File): Promise<ImportResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const result: ImportResult = {
          sheetNames: workbook.SheetNames,
        };

        // Try to identify sheets by name
        workbook.SheetNames.forEach((sheetName) => {
          const ws = workbook.Sheets[sheetName];
          const rows: any[] = XLSX.utils.sheet_to_json(ws, { header: 1 });

          const lowerName = sheetName.toLowerCase();

          if (lowerName.includes('day') || lowerName.includes('book')) {
            // parse day book
            const entries: DayBookEntry[] = [];
            // find header row
            let headerIdx = -1;
            for (let i = 0; i < Math.min(rows.length, 5); i++) {
              if (rows[i] && rows[i].some((cell: any) => String(cell).toLowerCase().includes('voucher') || String(cell).toLowerCase().includes('particulars'))) {
                headerIdx = i;
                break;
              }
            }

            if (headerIdx !== -1) {
              for (let i = headerIdx + 1; i < rows.length; i++) {
                const r = rows[i];
                if (!r || !r[0] || String(r[0]).toUpperCase().includes('TOTAL')) continue;
                entries.push({
                  id: `imported-db-${Date.now()}-${i}`,
                  date: String(r[0] || new Date().toISOString().slice(0, 10)),
                  voucherNo: String(r[1] || `VR-${i}`),
                  particulars: String(r[2] || 'Imported Entry'),
                  partyName: String(r[3] || 'General'),
                  accountType: 'Customer Receipt',
                  cashIn: Number(r[5]) || 0,
                  cashOut: Number(r[6]) || 0,
                  bankIn: Number(r[8]) || 0,
                  bankOut: Number(r[9]) || 0,
                  remarks: String(r[11] || 'Imported from Excel'),
                });
              }
              result.dayBook = entries;
            }
          }
        });

        resolve(result);
      } catch (err) {
        reject(err);
      }
    };

    reader.onerror = (err) => reject(err);
    reader.readAsArrayBuffer(file);
  });
}
