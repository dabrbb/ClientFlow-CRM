import { describe, expect, it, vi } from 'vitest';
import { hasChange, updateTask } from '@/features/tasks/task-update';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';
import { task } from '@/test/fixtures';

const fail = (kind: ApiErrorKind) => Promise.reject(new ApiError({ kind, message: kind }));

describe('hasChange', () => {
  it('compares a day with the stored moment, and null with null', () => {
    const stored = task({ dueDate: '2026-12-20T00:00:00.000Z' });
    expect(hasChange(stored, { dueDate: '2026-12-20' })).toBe(true);
    expect(hasChange(stored, { dueDate: '2026-12-21' })).toBe(false);
    expect(hasChange(stored, { dueDate: null })).toBe(false);
    expect(hasChange(task(), { dueDate: null, description: null })).toBe(true);
  });
  it('needs every field', () => {
    expect(hasChange(task(), { status: 'TODO', assigneeId: 1 })).toBe(true);
    expect(hasChange(task(), { status: 'TODO', assigneeId: 2 })).toBe(false);
    expect(hasChange(task(), { title: 'Other' })).toBe(false);
  });
});

describe('updateTask', () => {
  const done = task({ status: 'DONE' });
  it('a clear answer needs no read', async () => {
    const get = vi.fn();
    const ok = await updateTask({ update: () => Promise.resolve(done), get }, 1, {
      status: 'DONE',
    });
    expect(ok).toEqual({ kind: 'saved', task: done });
    for (const kind of ['validation', 'forbidden', 'not_found', 'conflict'] as const) {
      const no = await updateTask({ update: () => fail(kind), get }, 1, { status: 'DONE' });
      expect(no.kind).toBe('refused');
    }
    expect(get).not.toHaveBeenCalled();
  });
  it.each<ApiErrorKind>(['network', 'timeout', 'server'])(
    '%s: one read decides, the PATCH is not repeated',
    async (kind) => {
      const update = vi.fn(() => fail(kind));
      const read = (get: () => Promise<typeof done>) =>
        updateTask({ update, get }, 1, { status: 'DONE' });
      expect((await read(() => Promise.resolve(done))).kind).toBe('saved');
      expect((await read(() => Promise.resolve(task()))).kind).toBe('not_saved');
      expect((await read(() => fail('network'))).kind).toBe('unsure');
      expect(update).toHaveBeenCalledTimes(3);
    },
  );
});
