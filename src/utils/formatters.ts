export function formatCurrency(amount: number, symbol: string = 'Rs.'): string {
  const prefix = symbol.length > 1 && !symbol.endsWith(' ') ? `${symbol} ` : symbol;
  if (isNaN(amount) || amount === null || amount === undefined) {
    return `${prefix}0.00`;
  }
  const formatted = Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-${prefix}${formatted}` : `${prefix}${formatted}`;
}

export function formatDate(dateString: string): string {
  if (!dateString) return '-';
  try {
    const parts = dateString.split('-');
    if (parts.length === 3) {
      const year = parts[0];
      const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][parseInt(parts[1], 10) - 1];
      const day = parts[2].slice(0, 2).padStart(2, '0');
      if (month) return `${day}-${month}-${year}`;
    }
    return dateString;
  } catch {
    return dateString;
  }
}

export function numberToWords(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const wholePart = Math.floor(rounded);
  const decimalPart = Math.round((rounded - wholePart) * 100);

  const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertChunk(num: number): string {
    let result = '';
    if (num >= 100) {
      result += units[Math.floor(num / 100)] + ' Hundred ';
      num %= 100;
    }
    if (num >= 20) {
      result += tens[Math.floor(num / 10)] + ' ';
      num %= 10;
    } else if (num >= 10) {
      result += teens[num - 10] + ' ';
      num = 0;
    }
    if (num > 0) {
      result += units[num] + ' ';
    }
    return result.trim();
  }

  if (wholePart === 0) {
    return decimalPart > 0 ? `Zero and ${decimalPart}/100 Only` : 'Zero Only';
  }

  let words = '';
  const millions = Math.floor(wholePart / 1000000);
  const thousands = Math.floor((wholePart % 1000000) / 1000);
  const remainder = wholePart % 1000;

  if (millions > 0) {
    words += convertChunk(millions) + ' Million ';
  }
  if (thousands > 0) {
    words += convertChunk(thousands) + ' Thousand ';
  }
  if (remainder > 0) {
    words += convertChunk(remainder) + ' ';
  }

  words = words.trim();
  if (decimalPart > 0) {
    words += ` and ${decimalPart}/100`;
  }
  return words + ' Only';
}


export function formatDateTime(value: string): string {
  if (!value) return '-';
  const existing = value.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})(.*)$/);
  if (existing) return `${existing[1].padStart(2, '0')}-${existing[2]}-${existing[3]}${existing[4]}`;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const date = formatDate(parsed.toISOString().slice(0, 10));
  const time = parsed.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  return `${date} ${time}`;
}
