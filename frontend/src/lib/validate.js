/**
 * Client-side checks give instant feedback. The backend validates everything again;
 * these only exist so the user does not have to wait for a round trip.
 */
import { isoDate } from './format';

export function validateAmount(value, { allowZero = false, label = 'Amount' } = {}) {
  const s = String(value ?? '').trim();
  if (!s) return allowZero ? null : `${label} is required`;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return `${label} must be a number with at most 2 decimals`;
  const n = Number(s);
  if (!allowZero && n <= 0) return `${label} must be greater than 0`;
  if (n > 9999999999.99) return `${label} is too large`;
  return null;
}

export function validateEmail(value) {
  if (!value?.trim()) return 'Email is required';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'Enter a valid email address';
  return null;
}

/** Mirrors the backend rule: 8–72 bytes, letters and numbers, no leading/trailing spaces. */
export function validateNewPassword(value) {
  if (!value) return 'Password is required';
  if (value.length < 8) return 'Use at least 8 characters';
  if (new TextEncoder().encode(value).length > 72) return 'Password is too long';
  if (value.trim() !== value) return 'Remove spaces at the start or end';
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return 'Use both letters and numbers';
  return null;
}

/** Returns only the keys that have an error. */
/**
 * Money can be recorded for today or earlier, never for a future day (the backend enforces the
 * same rule in the user's time zone). `original` lets an existing entry keep the date it already
 * has, so an old entry is never blocked from being edited.
 * Dates are 'yyyy-MM-dd' strings, which compare correctly as text.
 */
export function validateEntryDate(value, original = null, today = isoDate()) {
  if (!value) return 'Choose a date';
  if (value > today && value !== original) return "Date can't be in the future";
  return null;
}

/** The latest date the calendar may offer: today, or an entry's existing later date. */
export function maxEntryDate(original = null, today = isoDate()) {
  return original && original > today ? original : today;
}

export function collectErrors(checks) {
  const out = {};
  for (const [key, msg] of Object.entries(checks)) if (msg) out[key] = msg;
  return out;
}
