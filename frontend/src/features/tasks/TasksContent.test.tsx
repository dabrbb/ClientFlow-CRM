import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TasksContent } from '@/features/tasks/TasksContent';
import { TASKS_PAGE_DEFAULTS, type TasksPageParams } from '@/features/tasks/tasks-query';
import { ApiError } from '@/lib/api/errors';
import { task } from '@/test/fixtures';

type Props = Parameters<typeof TasksContent>[0];
const html = (resource: Partial<Props['resource']>, params: Partial<TasksPageParams> = {}) =>
  renderToStaticMarkup(
    <TasksContent
      resource={{ status: 'success', data: null, error: null, reload: vi.fn(), ...resource }}
      params={{ ...TASKS_PAGE_DEFAULTS, ...params }}
      selfId={1}
      onSort={vi.fn()}
      onPage={vi.fn()}
      onClear={vi.fn()}
      onAllStatuses={vi.fn()}
      actions={{ savingId: null, onStatus: vi.fn(), onOpen: vi.fn() }}
      dealLink={(deal, children) => <a href={`/deals/${deal.id}`}>{children}</a>}
    />,
  );
const website = { id: 7, title: 'Website', stage: 'NEW' as const, value: null };

describe('TasksContent', () => {
  it('shows the title, description, status and a link to the deal, never an email', () => {
    const out = html({
      data: [task({ title: 'Call', description: 'Ask <b>price</b>', deal: website })],
    });
    for (const text of ['Call', 'Ask &lt;b&gt;', 'To do', 'href="/deals/7"', 'Website']) {
      expect(out).toContain(text);
    }
    expect(out).not.toContain('@example.com');
  });

  it('names the assignee only among all tasks, and marks me', () => {
    const boris = { id: 2, name: 'Boris', email: 'b@example.com', role: 'MANAGER' as const };
    const data = [task(), task({ id: 2, assignee: boris })];
    expect(html({ data })).not.toContain('Boris');
    const all = html({ data }, { scope: 'all' });
    expect(all).toContain('Ann (You)');
    expect(all).toContain('Boris');
    expect(all).not.toContain('Boris (You)');
  });

  it('marks an open late task as overdue, not a closed one', () => {
    const dueDate = '2020-01-01T00:00:00.000Z';
    expect(html({ data: [task({ dueDate })] })).toContain('Overdue');
    expect(html({ data: [task({ dueDate, status: 'DONE' })] }, { status: 'ALL' })).not.toContain(
      'Overdue',
    );
  });

  it('tells the empty lists apart', () => {
    expect(html({ data: [] })).toContain('You have no tasks yet.');
    expect(html({ data: [] }, { scope: 'all' })).toContain('There are no tasks yet.');
    const closed = [task({ status: 'DONE' })];
    expect(html({ data: closed })).toContain('You have no open tasks.');
    expect(html({ data: closed })).toContain('Show all statuses');
    expect(html({ data: closed }, { search: 'zzz' })).toContain('No tasks match');
    expect(html({ data: [task()] }, { page: 5 })).toContain('This page does not exist.');
  });

  it('loading and failed', () => {
    expect(html({ status: 'loading' })).toContain('aria-label="Loading tasks"');
    const error = new ApiError({ kind: 'server', message: 'Broken' });
    expect(html({ status: 'error', error })).toContain('Try again');
  });
});
