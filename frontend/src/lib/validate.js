/**
 * Client-side checks give instant feedback. The backend validates everything again;
 * these only exist so the user does not have to wait for a round trip.
 */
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
export function collectErrors(checks) {
  const out = {};
  for (const [key, msg] of Object.entries(checks)) if (msg) out[key] = msg;
  return out;
}
