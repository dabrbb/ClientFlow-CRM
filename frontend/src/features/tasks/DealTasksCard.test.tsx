import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DealTasksCard } from '@/features/tasks/DealTasksCard';
import { ApiError } from '@/lib/api/errors';
import { task } from '@/test/fixtures';

type Props = Parameters<typeof DealTasksCard>[0];
const deal = { id: 5, title: 'Site', stage: 'WON' as const, value: null };
const html = (resource: Partial<Props['resource']>, showClosed = false) =>
  renderToStaticMarkup(
    <DealTasksCard
      resource={{ status: 'success', data: null, error: null, reload: vi.fn(), ...resource }}
      dealId={5}
      selfId={1}
      showClosed={showClosed}
      onShowClosed={vi.fn()}
      actions={{ savingId: null, onStatus: vi.fn(), onOpen: vi.fn() }}
      action={<i>NEW TASK</i>}
    />,
  );
const open = task({ deal, title: 'Call <b>', dueDate: '2020-01-01T00:00:00.000Z' });
const done = task({ id: 2, deal, title: 'Finished', status: 'DONE' });

describe('DealTasksCard', () => {
  it('shows the open tasks with the due date and the assignee, never an email', () => {
    const out = html({ data: [open, task({ id: 9, title: 'Elsewhere' })] });
    for (const text of ['Call &lt;b&gt;', 'Due 1 Jan 2020', 'Overdue', 'Ann (You)', 'To do']) {
      expect(out).toContain(text);
    }
    expect(out).not.toContain('Elsewhere');
    expect(out).not.toContain('@example.com');
    expect(out).not.toContain('Show closed');
  });

  it('folds the closed tasks away until asked', () => {
    expect(html({ data: [open, done] })).toContain('Show closed (1)');
    expect(html({ data: [open, done] })).not.toContain('Finished');
    const shown = html({ data: [open, done] }, true);
    expect(shown).toContain('Finished');
    expect(shown).toContain('aria-expanded="true"');
  });

  it('empty, only closed, loading and failed', () => {
    expect(html({ data: [] })).toContain('No tasks yet.');
    expect(html({ data: [done] })).toContain('No open tasks.');
    expect(html({ status: 'loading' })).toContain('aria-label="Loading tasks"');
    const error = new ApiError({ kind: 'server', message: 'Broken' });
    const failed = html({ status: 'error', error });
    expect(failed).toContain('Try again');
    expect(failed).toContain('NEW TASK');
  });
});
