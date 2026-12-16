import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  formatAmount,
  formatCount,
  formatDate,
  formatDateTime,
  formatDueDate,
} from '@/features/dashboard/format';

describe('numbers', () => {
  it('formatAmount always shows two decimals and thousands separators, with no currency', () => {
    expect(formatAmount(0)).toBe('0.00');
    expect(formatAmount(10500.5)).toBe('10,500.50');
    expect(formatAmount(1234567.891)).toBe('1,234,567.89');
    expect(formatAmount(7)).toBe('7.00');
    expect(formatAmount(1234)).not.toMatch(/[$€£¥]/);
  });

  it('formatCount uses thousands separators', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(1234567)).toBe('1,234,567');
  });
});

describe('dates', () => {
  it('formatDueDate shows only the date for midnight UTC', () => {
    expect(formatDueDate('2026-12-20T00:00:00.000Z')).toBe('20 Dec 2026');
  });

  it('formatDueDate shows the UTC time when there is one', () => {
    expect(formatDueDate('2026-12-20T14:30:00.000Z')).toBe('20 Dec 2026, 14:30 UTC');
  });

  it('formatDueDate does not depend on the machine time zone', () => {
    // 23:30 UTC is already the next day in Tokyo; the UTC reading must win.
    expect(formatDueDate('2026-12-20T23:30:00.000Z')).toBe('20 Dec 2026, 23:30 UTC');
  });

  it('formatDate and formatDateTime honour a given time zone', () => {
    expect(formatDate('2026-12-20T23:30:00.000Z', 'Asia/Tokyo')).toBe('21 Dec 2026');
    expect(formatDateTime('2026-12-20T23:30:00.000Z', 'Asia/Tokyo')).toBe('21 Dec 2026, 08:30');
    expect(formatDateTime('2026-12-20T23:30:00.000Z', 'UTC')).toBe('20 Dec 2026, 23:30');
  });

  it('an invalid date does not throw', () => {
    expect(formatDueDate('nope')).toBe('Invalid date');
    expect(formatDate('nope')).toBe('Invalid date');
    expect(formatDateTime('nope')).toBe('Invalid date');
  });
});

// The machine's own zone must not leak into a UTC reading. Setting TZ at run time changes the zone
// of this test process, so the check does not depend on where the suite is run.
describe('formatDueDate in a zone behind UTC', () => {
  const original = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'America/New_York';
  });
  afterAll(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });

  it('shows midnight UTC as the same calendar day', () => {
    expect(new Date('2026-12-20T00:00:00.000Z').getDate()).toBe(19); // the zone really changed
    expect(formatDueDate('2026-12-20T00:00:00.000Z')).toBe('20 Dec 2026');
    expect(formatDueDate('2026-12-20T02:00:00.000Z')).toBe('20 Dec 2026, 02:00 UTC');
  });
});
