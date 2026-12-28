import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  buildView,
  hasFilters,
  sortToggle,
  USERS_PAGE_DEFAULTS,
  validateUsersSearch,
} from '@/features/users/users-query';
import { UsersContent } from '@/features/users/UsersContent';
import type { User } from '@/lib/api/endpoints/users';

const user = (over: Partial<User> = {}): User => ({
  id: 1,
  name: 'Ann',
  email: 'ann@example.com',
  role: 'ADMIN',
  disabledAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  ...over,
});
const users = [
  user(),
  user({
    id: 2,
    name: 'boris',
    email: 'b@corp.test',
    role: 'MANAGER',
    createdAt: '2026-12-03T00:00:00.000Z',
  }),
  user({
    id: 3,
    name: 'Carl',
    email: 'carl@example.com',
    role: 'MANAGER',
    disabledAt: '2026-12-20T00:00:00.000Z',
  }),
];
const params = (over = {}) => ({ ...USERS_PAGE_DEFAULTS, ...over });
const ids = (over = {}) => buildView(users, params(over)).rows.map((u) => u.id);

describe('users-query', () => {
  it('repairs junk and keeps valid values', () => {
    const good = {
      page: 2,
      limit: 25,
      search: 'a',
      role: 'MANAGER',
      sort: 'createdAt',
      order: 'desc',
    };
    expect(validateUsersSearch(good)).toEqual(good);
    expect(validateUsersSearch({ page: 0, limit: 3, role: 'BOSS', sort: 'email' })).toEqual(
      USERS_PAGE_DEFAULTS,
    );
  });
  it('searches the name and the email, filters by role, sorts and pages', () => {
    expect(ids()).toEqual([1, 2, 3]);
    expect(ids({ search: ' CORP ' })).toEqual([2]);
    expect(ids({ search: 'carl' })).toEqual([3]);
    expect(ids({ role: 'MANAGER' })).toEqual([2, 3]);
    expect(ids({ sort: 'createdAt', order: 'desc' })).toEqual([2, 3, 1]);
    expect(buildView(users, params({ page: 2 }))).toEqual({ rows: [], total: 3, pages: 1 });
  });
  it('header clicks and filters', () => {
    expect(sortToggle(params(), 'name').order).toBe('desc');
    expect(sortToggle(params(), 'createdAt')).toEqual({ sort: 'createdAt', order: 'desc' });
    expect(hasFilters(params({ limit: 50 }))).toBe(false);
    expect(hasFilters(params({ role: 'ADMIN' }))).toBe(true);
  });
});

it('UsersContent shows the people, marks me, and explains an empty result', () => {
  const html = (over = {}) =>
    renderToStaticMarkup(
      <UsersContent
        resource={{ status: 'success', data: users, error: null, reload: vi.fn() }}
        params={params(over)}
        selfId={1}
        access={{ pending: false, onChange: vi.fn() }}
        onSort={vi.fn()}
        onPage={vi.fn()}
        onClear={vi.fn()}
        activityLink={(u) => <a href={`/activity?user=${u.id}`}>Activity</a>}
      />,
    );
  const out = html();
  expect(out).toContain('b@corp.test');
  expect(out).toContain('Admin<');
  expect(out.match(/\(You\)/g)).toHaveLength(1);
  expect(out).toContain('/activity?user=2');
  // Not on my own row: nobody can disable themselves.
  expect(out).not.toContain('aria-label="Disable Ann"');
  expect(out).toContain('aria-label="Disable boris"');
  expect(out).toContain('aria-label="Enable Carl"');
  expect(out.match(/>\s*Disabled\s*</g)).toHaveLength(1);
  expect(html({ search: 'zzz' })).toContain('No users match');
  expect(html({ page: 4 })).toContain('This page does not exist.');
});
