import { ExcelWorkbookData, buildExcelWorkbook } from './excelExporter';
import * as XLSX from 'xlsx';

export async function backupToGoogleDrive(
  workbookData: ExcelWorkbookData,
  accessToken?: string
): Promise<{ success: boolean; message: string; fileId?: string }> {
  try {
    const wb = buildExcelWorkbook(workbookData);
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const dateStr = new Date().toISOString().slice(0, 10);
    const safeName = (workbookData.company.name || 'RSS_Account_Ledger')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const fileName = `${safeName}_EOD_Backup_${dateStr}.xlsx`;

    const metadata = {
      name: fileName,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };

    if (!accessToken) {
      // Offline fallback / local download archive
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      return {
        success: true,
        message: `Offline End-of-Day Backup downloaded (${fileName}) successfully!`,
      };
    }

    const form = new FormData();
    form.append(
      'metadata',
      new Blob([JSON.stringify(metadata)], { type: 'application/json' })
    );
    form.append('file', blob);

    const response = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: form,
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Google Drive error: ${errText}`);
    }

    const data = await response.json();
    return {
      success: true,
      message: `End-of-day backup successfully uploaded to Google Drive (${fileName})!`,
      fileId: data.id,
    };
  } catch (err: any) {
    console.error('Google Drive backup error:', err);
    return {
      success: false,
      message: err.message || 'Google Drive backup failed.',
    };
  }
}
