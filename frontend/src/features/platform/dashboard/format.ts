const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const inrPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat('en-IN');
const dateTime = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const shortDate = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' });

export function formatPaise(value: number) { return (value % 100 === 0 ? inrWhole : inrPaise).format(value / 100); }
export function formatCount(value: number) { return integer.format(value); }
export function pluralize(value: number, singular: string, plural = `${singular}s`) { return `${formatCount(value)} ${value === 1 ? singular : plural}`; }
export function formatIstDateTime(value: string | number | Date) { return dateTime.format(new Date(value)); }
export function formatShortIstDate(value: string | number | Date) { return shortDate.format(new Date(value)); }
export function formatIstDateKey(value: string | number | Date) { return datePartsInIst(new Date(value)); }

function datePartsInIst(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function dashboardDateRange(days: number, now = new Date()) {
  const to = datePartsInIst(now);
  const fromDate = new Date(now);
  fromDate.setUTCDate(fromDate.getUTCDate() - (days - 1));
  return { from: datePartsInIst(fromDate), to };
}

export function titleCase(value: string) { return value.split('_').map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`).join(' '); }
