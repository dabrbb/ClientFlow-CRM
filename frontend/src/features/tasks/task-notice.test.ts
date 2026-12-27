import { describe, expect, it } from 'vitest';
import {
  createTaskResult,
  editNotice,
  hiddenNote,
  savedNotice,
  statusNotice,
  type Listed,
} from '@/features/tasks/task-notice';
import { TASKS_PAGE_DEFAULTS } from '@/features/tasks/tasks-query';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';
import { task } from '@/test/fixtures';

const mine = TASKS_PAGE_DEFAULTS;
const all = { ...mine, scope: 'all' as const };
const inMine = (selfId: number) => (task: Listed) => hiddenNote(task, mine, selfId);
const err = (kind: ApiErrorKind) => new ApiError({ kind, message: 'SERVER TEXT' });
const row = { title: 'Call', status: 'TODO' as const, assigneeId: 1 };

it('hiddenNote: another person, a closed status or the search hide the task', () => {
  expect(hiddenNote(row, mine, 1)).toBe('');
  expect(hiddenNote(row, mine, 2)).not.toBe('');
  expect(hiddenNote(row, all, 2)).toBe('');
  expect(hiddenNote({ ...row, status: 'DONE' }, all, 1)).not.toBe('');
  expect(hiddenNote(row, { ...all, search: 'zzz' }, 1)).not.toBe('');
});

describe('createTaskResult', () => {
  it('created', () => {
    const result = createTaskResult({ ok: true, data: row }, row, inMine(1));
    expect(result).toEqual({
      kind: 'settled',
      notice: { tone: 'success', message: 'Call was created.' },
    });
  });
  it.each<ApiErrorKind>(['network', 'timeout', 'server'])('%s: a warning about a copy', (kind) => {
    const result = createTaskResult({ ok: false, error: err(kind) }, row, inMine(1));
    expect(result.kind === 'settled' && result.notice.tone).toBe('warning');
    expect(JSON.stringify(result)).toMatch(/duplicate/);
    expect(JSON.stringify(result)).not.toContain('SERVER TEXT');
    // Among my tasks a task for someone else would not show up: the check must look wider.
    expect(JSON.stringify(result)).not.toMatch(/look wider/);
    const other = createTaskResult({ ok: false, error: err(kind) }, row, inMine(2));
    expect(JSON.stringify(other)).toMatch(/look wider/);
  });
  it.each<ApiErrorKind>(['validation', 'forbidden', 'not_found'])('%s: the form stays', (kind) => {
    expect(createTaskResult({ ok: false, error: err(kind) }, row, inMine(1)).kind).toBe('refused');
  });
});

describe('statusNotice', () => {
  const say = (result: Parameters<typeof statusNotice>[0]) =>
    statusNotice(result, task(), 'DONE', inMine(1));
  it('says the real status', () => {
    const saved = say({ kind: 'saved', task: task({ status: 'DONE' }) });
    expect(saved.message).toContain('“Done”');
    expect(saved.message).toContain('not in the current list');
    expect(say({ kind: 'not_saved', task: task() }).message).toContain('still “To do”');
    expect(say({ kind: 'unsure' }).tone).toBe('warning');
    expect(say({ kind: 'refused', error: err('not_found') }).message).toMatch(/no longer/);
  });
});

it('saved and failed edits', () => {
  expect(savedNotice(task(), inMine(1)).message).toBe('Task was saved.');
  expect(savedNotice(task(), inMine(2)).message).toContain('not in the current list');
  expect(editNotice({ kind: 'not_saved', task: task() }).message).toMatch(/not saved/);
  expect(editNotice({ kind: 'unsure' }).message).toMatch(/twice is safe/);
  expect(editNotice({ kind: 'refused', error: err('conflict') }).message).toMatch(
    /choose another assignee/,
  );
});
