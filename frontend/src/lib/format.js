/**
 * Formatting helpers. The backend does all the maths; the frontend only formats numbers and dates.
 */
import { endOfMonth, format, isValid, parseISO, startOfMonth, subDays, subMonths } from 'date-fns';

const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inrExact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inrCompact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 });

/** ₹1,23,456 (Indian grouping). `exact` shows paise when the amount has them. */
export function inr(value, { exact = false } = {}) {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '₹0';
  if (exact && Math.round(n * 100) % 100 !== 0) return inrExact.format(n);
  return inrWhole.format(Math.round(n));
}

/** ₹1.2L / ₹45K for chart axes. */
export function inrShort(value) {
  return inrCompact.format(Number(value ?? 0));
}

export function percent(value, digits = 0) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '–';
  return `${Number(value).toFixed(digits)}%`;
}

/**
 * Local calendar date as YYYY-MM-DD.
 * (Never use toISOString() for this: it converts to UTC, which is "yesterday" before
 * 5:30 AM in India. That was bug B11 in the old app.)
 */
/**
 * Greeting for the time on the user's DEVICE (getHours() uses the phone/computer's own clock
 * and time zone). Morning starts at 05:00; before that it is still the evening, so 1 am
 * says "Good evening" (before this fix, every hour until noon said "Good morning").
 */
export function greetingFor(now = new Date()) {
  const h = now.getHours();
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  return 'Good evening'; // 17:00 to 04:59, including late night
}

export function isoDate(date = new Date()) {
  return format(date, 'yyyy-MM-dd');
}

export function parseDate(value) {
  if (!value) return null;
  let v = value;
  // Server timestamps are UTC. SQLite (development) returns them without a zone suffix, so add
  // "Z" to stop the browser reading them as local time (which would be 5h30m off in India).
  if (typeof v === 'string' && v.includes('T') && !/(Z|[+-]\d{2}:?\d{2})$/.test(v)) v += 'Z';
  const d = typeof v === 'string' ? parseISO(v) : v;
  return isValid(d) ? d : null;
}

export function fmtDate(value, pattern = 'd MMM yyyy') {
  const d = parseDate(value);
  return d ? format(d, pattern) : '–';
}

export function fmtDateTime(value) {
  const d = parseDate(value);
  return d ? format(d, 'd MMM yyyy, h:mm a') : '–';
}

export function monthName(year, month) {
  return format(new Date(year, month - 1, 1), 'MMMM yyyy');
}

/** Date-range presets for filters. Returns {start, end} as YYYY-MM-DD, or nulls for "all time". */
export function rangePreset(key, today = new Date()) {
  switch (key) {
    case 'this_month':
      return { start: isoDate(startOfMonth(today)), end: isoDate(endOfMonth(today)) };
    case 'last_month': {
      const prev = subMonths(today, 1);
      return { start: isoDate(startOfMonth(prev)), end: isoDate(endOfMonth(prev)) };
    }
    case 'last_30':
      return { start: isoDate(subDays(today, 29)), end: isoDate(today) };
    case 'last_90':
      return { start: isoDate(subDays(today, 89)), end: isoDate(today) };
    case 'all':
    default:
      return { start: null, end: null };
  }
}


export const PAYMENT_LABELS = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  netbanking: 'Net banking',
  wallet: 'Wallet',
  other: 'Other',
};

export const USER_TYPE_LABELS = {
  student: 'Student',
  professional: 'Working professional',
  businessman: 'Business owner',
  general: 'General',
};

export function capitalize(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

/** Colour follows the usage: green < 80% < amber < 100% < red. */
export function toneForPercent(p) {
  if (p >= 100) return 'red';
  if (p >= 80) return 'amber';
  return 'green';
}
