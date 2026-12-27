import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ACTIVITY_PAGE_DEFAULTS } from '@/features/activity/activity-query';
import { ActivityContent } from '@/features/activity/ActivityContent';
import type { Activity } from '@/lib/api/endpoints/activity';
import { ApiError } from '@/lib/api/errors';
import { activity } from '@/test/fixtures';

type Props = Parameters<typeof ActivityContent>[0];
const page = (data: Activity[], total = data.length) => ({
  data,
  meta: { page: 1, limit: 20, total, pages: Math.ceil(total / 20) },
});
const html = (resource: Partial<Props['resource']>, params = {}) =>
  renderToStaticMarkup(
    <ActivityContent
      resource={{ status: 'success', data: null, error: null, reload: vi.fn(), ...resource }}
      params={{ ...ACTIVITY_PAGE_DEFAULTS, ...params }}
      nameOf={(id) => (id === 5 ? 'Boris' : `user #${id}`)}
      recordLink={({ entity }, children) =>
        entity === 'Client' ? <a href="/c">{children}</a> : children
      }
      onPage={vi.fn()}
      onClear={vi.fn()}
    />,
  );

describe('ActivityContent', () => {
  it('names people, links the record, and lists the changed fields', () => {
    const out = html({
      data: page([
        activity({ action: 'ADD_MANAGER', details: { userId: 5 } }),
        activity({ id: 2, action: 'UPDATE', details: { fields: ['name', 'dueDate'] } }),
        activity({
          id: 3,
          action: 'ASSIGN',
          entity: 'Task',
          entityId: 9,
          details: { assigneeId: 6 },
        }),
      ]),
    });
    expect(out).toContain('<a href="/c">client #12</a> (Boris)');
    expect(out).toContain('(name, due date)');
    expect(out).toContain('assigned task #9 to user #6');
    expect(out).not.toContain('@example.com');
  });

  it('tells the empty states apart', () => {
    expect(html({ data: page([]) })).toContain('Nothing has been logged yet.');
    expect(html({ data: page([]) }, { user: 3 })).toContain('No records match your filters.');
    expect(html({ data: page([], 30) }, { page: 9 })).toContain('This page does not exist.');
    expect(html({ status: 'loading' })).toContain('aria-label="Loading activity"');
    const error = new ApiError({ kind: 'server', message: 'Broken' });
    expect(html({ status: 'error', error })).toContain('Try again');
  });
});
