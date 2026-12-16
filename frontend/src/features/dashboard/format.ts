const COUNT = new Intl.NumberFormat('en-US');
// The API has no currency, so amounts are plain numbers with two decimals.
const AMOUNT = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatCount = (value: number): string => COUNT.format(value);
export const formatAmount = (value: number): string => AMOUNT.format(value);

const INVALID = 'Invalid date';

function datePart(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(date);
}

function timePart(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(date);
}

// A task's due date, in UTC like the "Tasks today" number. The time is shown only when there is
// one (a date-only value is stored as midnight UTC).
export function formatDueDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return INVALID;
  const midnight =
    date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0;
  return midnight
    ? datePart(date, 'UTC')
    : `${datePart(date, 'UTC')}, ${timePart(date, 'UTC')} UTC`;
}

// A moment that happened (created, changed), in the viewer's time zone.
export function formatDate(iso: string, timeZone?: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? INVALID : datePart(date, timeZone);
}

export function formatDateTime(iso: string, timeZone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return INVALID;
  return `${datePart(date, timeZone)}, ${timePart(date, timeZone)}`;
}
