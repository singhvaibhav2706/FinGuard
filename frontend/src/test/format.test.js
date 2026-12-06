import { describe, expect, it } from 'vitest';
import { maxEntryDate, validateEntryDate } from '../lib/validate';
import { fmtDateTime, greetingFor, inr, isoDate, parseDate, percent, rangePreset } from '../lib/format';
import { validateAmount, validateEmail, validateNewPassword } from '../lib/validate';

describe('inr', () => {
  it('uses Indian digit grouping and no decimals by default', () => {
    expect(inr(123456)).toBe('₹1,23,456');
    expect(inr(1234567.4)).toBe('₹12,34,567');
  });
  it('shows paise only when exact and needed', () => {
    expect(inr(99.5, { exact: true })).toBe('₹99.50');
    expect(inr(100, { exact: true })).toBe('₹100');
  });
  it('handles empty and invalid values', () => {
    expect(inr(null)).toBe('₹0');
    expect(inr('abc')).toBe('₹0');
    expect(inr(-500)).toBe('-₹500');
  });
});

describe('dates', () => {
  it('isoDate uses the LOCAL calendar day (bug B11)', () => {
    // 00:30 local time must stay on the same calendar day, whatever the UTC offset is.
    expect(isoDate(new Date(2026, 11, 6, 0, 30))).toBe('2026-12-06');
    expect(isoDate(new Date(2026, 11, 6, 23, 59))).toBe('2026-12-06');
  });
  it('treats zone-less server timestamps as UTC', () => {
    expect(parseDate('2026-12-06T10:00:00').getTime()).toBe(Date.UTC(2026, 11, 6, 10));
    expect(parseDate('2026-12-06T10:00:00+00:00').getTime()).toBe(Date.UTC(2026, 11, 6, 10));
    expect(parseDate('2026-12-06T10:00:00Z').getTime()).toBe(Date.UTC(2026, 11, 6, 10));
    expect(fmtDateTime(null)).toBe('–');
  });
  it('builds date-range presets', () => {
    const today = new Date(2026, 2, 15); // 15 March 2026
    expect(rangePreset('this_month', today)).toEqual({ start: '2026-03-01', end: '2026-03-31' });
    expect(rangePreset('last_month', today)).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(rangePreset('last_30', today)).toEqual({ start: '2026-02-14', end: '2026-03-15' });
    expect(rangePreset('all', today)).toEqual({ start: null, end: null });
  });
  it('formats percentages', () => {
    expect(percent(12.345, 1)).toBe('12.3%');
    expect(percent(null)).toBe('–');
  });
});

describe('validation mirrors the backend rules', () => {
  it('amounts', () => {
    expect(validateAmount('')).toMatch(/required/);
    expect(validateAmount('0')).toMatch(/greater than 0/);
    expect(validateAmount('12.345')).toMatch(/2 decimals/);
    expect(validateAmount('-5')).toBeTruthy();
    expect(validateAmount('1e5')).toBeTruthy();
    expect(validateAmount('250.50')).toBeNull();
    expect(validateAmount('', { allowZero: true })).toBeNull();
    expect(validateAmount('0', { allowZero: true })).toBeNull();
  });
  it('emails', () => {
    expect(validateEmail('a@b.co')).toBeNull();
    expect(validateEmail('nope')).toBeTruthy();
  });
  it('passwords', () => {
    expect(validateNewPassword('short1')).toMatch(/8/);
    expect(validateNewPassword('onlyletters')).toMatch(/letters and numbers/);
    expect(validateNewPassword(' spaced123')).toMatch(/spaces/);
    expect(validateNewPassword('a'.repeat(70) + '12345')).toMatch(/too long/);
    expect(validateNewPassword('goodpass123')).toBeNull();
  });
});

describe('entry dates (today or earlier)', () => {
  const today = '2026-12-15';

  it('accepts today and past days, refuses future days', () => {
    expect(validateEntryDate('2026-12-15', null, today)).toBeNull();
    expect(validateEntryDate('2026-11-30', null, today)).toBeNull();
    expect(validateEntryDate('2026-12-16', null, today)).toBe("Date can't be in the future");
    expect(validateEntryDate('', null, today)).toBe('Choose a date');
  });

  it('lets an existing entry keep its own (older-rule) future date, but not pick another', () => {
    expect(validateEntryDate('2026-12-20', '2026-12-20', today)).toBeNull();
    expect(validateEntryDate('2026-12-21', '2026-12-20', today)).toBe("Date can't be in the future");
  });

  it('limits the calendar to today (or the entry\'s existing later date)', () => {
    expect(maxEntryDate(null, today)).toBe('2026-12-15');
    expect(maxEntryDate('2026-12-01', today)).toBe('2026-12-15');
    expect(maxEntryDate('2026-12-20', today)).toBe('2026-12-20');
  });
});

describe('greetingFor (device local time)', () => {
  // new Date(y, m, d, h, min) is in the device's own time zone, like the real app.
  const at = (h, min = 0) => greetingFor(new Date(2026, 11, 7, h, min));

  it('says good evening late at night instead of good morning', () => {
    expect(at(4, 25)).toBe('Good evening'); // the screenshot that showed the bug
    expect(at(0, 0)).toBe('Good evening');
    expect(at(23, 30)).toBe('Good evening');
    expect(at(4, 59)).toBe('Good evening');
  });

  it('uses morning, afternoon and evening at the right hours', () => {
    expect(at(5, 0)).toBe('Good morning');
    expect(at(11, 59)).toBe('Good morning');
    expect(at(12, 0)).toBe('Good afternoon');
    expect(at(16, 59)).toBe('Good afternoon');
    expect(at(17, 0)).toBe('Good evening');
    expect(at(21, 59)).toBe('Good evening');
  });
});
