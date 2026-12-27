import { describe, expect, it } from 'vitest';
import {
  countByStage,
  isOverdue,
  openDealsValue,
  pickUpcomingTasks,
  stageShares,
} from '@/features/dashboard/compute';
import { deal, task } from '@/test/fixtures';

describe('countByStage', () => {
  it('returns all five stages in pipeline order, also with no deals', () => {
    const stats = countByStage([]);
    expect(stats.map((s) => s.stage)).toEqual([
      'NEW',
      'QUALIFICATION',
      'NEGOTIATION',
      'WON',
      'LOST',
    ]);
    expect(stats.every((s) => s.count === 0 && s.value === 0)).toBe(true);
  });

  it('counts deals per stage and sums values, treating null as nothing', () => {
    const stats = countByStage([
      deal({ id: 1, stage: 'NEW', value: 100 }),
      deal({ id: 2, stage: 'NEW', value: null }),
      deal({ id: 3, stage: 'WON', value: 250.5 }),
      deal({ id: 4, stage: 'LOST', value: 40 }),
    ]);
    const by = Object.fromEntries(stats.map((s) => [s.stage, s]));
    expect(by.NEW).toMatchObject({ count: 2, value: 100 });
    expect(by.WON).toMatchObject({ count: 1, value: 250.5 });
    expect(by.LOST).toMatchObject({ count: 1, value: 40 });
    expect(by.QUALIFICATION).toMatchObject({ count: 0, value: 0 });
  });

  it('ignores a stage it does not know instead of failing', () => {
    const stats = countByStage([deal({ stage: 'ARCHIVED' as never })]);
    expect(stats.reduce((n, s) => n + s.count, 0)).toBe(0);
  });
});

describe('openDealsValue', () => {
  it('adds only the three open stages and removes float noise', () => {
    const stats = countByStage([
      deal({ id: 1, stage: 'NEW', value: 0.1 }),
      deal({ id: 2, stage: 'QUALIFICATION', value: 0.2 }),
      deal({ id: 3, stage: 'NEGOTIATION', value: 100 }),
      deal({ id: 4, stage: 'WON', value: 9999 }),
      deal({ id: 5, stage: 'LOST', value: 8888 }),
    ]);
    expect(openDealsValue(stats)).toBe(100.3);
  });
});

describe('stageShares', () => {
  it('gives percentages that add up to 100', () => {
    const shares = stageShares(
      countByStage([
        deal({ id: 1, stage: 'NEW' }),
        deal({ id: 2, stage: 'WON' }),
        deal({ id: 3, stage: 'WON' }),
        deal({ id: 4, stage: 'LOST' }),
      ]),
    );
    expect(shares[0]).toBeCloseTo(25);
    expect(shares[3]).toBeCloseTo(50);
    expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
  });

  it('is all zeros with no deals (no division by zero)', () => {
    expect(stageShares(countByStage([]))).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('pickUpcomingTasks', () => {
  it('keeps only open tasks', () => {
    const { tasks, openCount } = pickUpcomingTasks(
      [
        task({ id: 1, status: 'TODO' }),
        task({ id: 2, status: 'IN_PROGRESS' }),
        task({ id: 3, status: 'DONE' }),
        task({ id: 4, status: 'CANCELLED' }),
      ],
      5,
    );
    expect(tasks.map((t) => t.id)).toEqual([1, 2]);
    expect(openCount).toBe(2);
  });

  it('sorts by due date, undated last, ties by id', () => {
    const { tasks } = pickUpcomingTasks(
      [
        task({ id: 1, dueDate: null }),
        task({ id: 2, dueDate: '2026-12-20T00:00:00.000Z' }),
        task({ id: 3, dueDate: '2026-12-10T00:00:00.000Z' }),
        task({ id: 4, dueDate: '2026-12-10T00:00:00.000Z' }),
        task({ id: 5, dueDate: null }),
      ],
      10,
    );
    expect(tasks.map((t) => t.id)).toEqual([3, 4, 2, 1, 5]);
  });

  it('cuts to the limit but reports how many are open', () => {
    const many = Array.from({ length: 8 }, (_, i) =>
      task({ id: i + 1, dueDate: `2026-12-${10 + i}T00:00:00.000Z` }),
    );
    const { tasks, openCount } = pickUpcomingTasks(many, 5);
    expect(tasks).toHaveLength(5);
    expect(openCount).toBe(8);
  });

  it('does not change the list it was given', () => {
    const input = [
      task({ id: 2, dueDate: '2026-12-20T00:00:00.000Z' }),
      task({ id: 1, dueDate: '2026-12-10T00:00:00.000Z' }),
    ];
    pickUpcomingTasks(input, 5);
    expect(input.map((t) => t.id)).toEqual([2, 1]);
  });

  it('handles an empty list', () => {
    expect(pickUpcomingTasks([], 5)).toEqual({ tasks: [], openCount: 0 });
  });
});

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
