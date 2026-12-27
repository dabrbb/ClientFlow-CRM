import { describe, expect, it } from 'vitest';
import { isOverdue } from '@/features/tasks/task-rules';
import { task } from '@/test/fixtures';

describe('isOverdue', () => {
  const now = new Date('2026-12-16T12:00:00.000Z');
  it('is true only for an open task due in the past', () => {
    expect(isOverdue(task({ dueDate: '2026-12-15T00:00:00.000Z' }), now)).toBe(true);
    expect(isOverdue(task({ dueDate: '2026-12-17T00:00:00.000Z' }), now)).toBe(false);
    expect(isOverdue(task({ dueDate: null }), now)).toBe(false);
    expect(isOverdue(task({ status: 'DONE', dueDate: '2026-12-15T00:00:00.000Z' }), now)).toBe(
      false,
    );
  });

  it.each([
    ['at the start of the day', '2026-12-16T00:00:00.000Z', false],
    ['during the day', '2026-12-16T12:00:00.000Z', false],
    ['in the last millisecond of the day', '2026-12-16T23:59:59.999Z', false],
    ['when the next UTC day starts', '2026-12-17T00:00:00.000Z', true],
  ])('a task due on a day, checked %s: %s -> %s', (_, at, expected) => {
    const dueToday = task({ dueDate: '2026-12-16T00:00:00.000Z' });
    expect(isOverdue(dueToday, new Date(at))).toBe(expected);
  });

  it.each([
    ['before it', '2026-12-16T09:59:59.999Z', false],
    ['at that moment', '2026-12-16T10:00:00.000Z', false],
    ['right after it', '2026-12-16T10:00:00.001Z', true],
  ])('a task due at an exact time, checked %s: %s -> %s', (_, at, expected) => {
    const dueAtTen = task({ dueDate: '2026-12-16T10:00:00.000Z' });
    expect(isOverdue(dueAtTen, new Date(at))).toBe(expected);
  });
});
