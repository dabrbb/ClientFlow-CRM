import { describe, expect, it } from 'vitest';
import { closedNote, dealTasks } from '@/features/tasks/deal-tasks';
import { task } from '@/test/fixtures';

const on = (dealId: number) => ({ id: dealId, title: 'D', stage: 'NEW' as const, value: null });
const ids = (tasks: readonly { id: number }[]) => tasks.map((t) => t.id);

describe('dealTasks', () => {
  it('keeps this deal only: open by deadline, closed by the last change', () => {
    const { open, closed } = dealTasks(
      [
        task({ id: 1, deal: on(5) }),
        task({ id: 2, deal: on(5), dueDate: '2026-12-20T00:00:00.000Z' }),
        task({ id: 3, deal: on(5), dueDate: '2026-12-20T09:00:00.000Z', status: 'IN_PROGRESS' }),
        task({ id: 4, deal: on(6) }),
        task({ id: 5 }),
        task({ id: 6, deal: on(5), status: 'DONE', updatedAt: '2026-12-02T00:00:00.000Z' }),
        task({ id: 7, deal: on(5), status: 'CANCELLED', updatedAt: '2026-12-03T00:00:00.000Z' }),
      ],
      5,
    );
    expect(ids(open)).toEqual([3, 2, 1]);
    expect(ids(closed)).toEqual([7, 6]);
  });
});

it('closedNote speaks only of a closed task that is folded away', () => {
  const row = { title: 'Call', assigneeId: 1 };
  expect(closedNote(false)({ ...row, status: 'DONE' })).toMatch(/closed tasks/);
  expect(closedNote(true)({ ...row, status: 'DONE' })).toBe('');
  expect(closedNote(false)({ ...row, status: 'TODO' })).toBe('');
});
