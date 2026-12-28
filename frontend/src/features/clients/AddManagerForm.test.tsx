import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AddManagerForm } from '@/features/clients/AddManagerForm';
import type { ClientManager } from '@/lib/api/endpoints/clients';
import type { Colleague } from '@/lib/api/endpoints/users';
import { ApiError } from '@/lib/api/errors';

type Props = Parameters<typeof AddManagerForm>[0];
const reload = vi.fn();
const people: Colleague[] = [
  { id: 1, name: 'Root Admin', role: 'ADMIN' },
  { id: 3, name: 'Anna Petrova', role: 'MANAGER' },
  { id: 4, name: 'Boris Ivanov', role: 'MANAGER' },
];
const link = (id: number): ClientManager => ({
  id,
  name: 'x',
  role: 'MANAGER',
  disabled: false,
  assignedAt: '',
});
const many = (n: number): Colleague[] =>
  Array.from({ length: n }, (_, i) => ({ id: i + 10, name: `Person ${i + 10}`, role: 'MANAGER' }));

const html = (
  overrides: Partial<Omit<Props, 'users'>> & {
    data?: Colleague[] | null;
    status?: 'loading' | 'success' | 'error';
    error?: ApiError | null;
  } = {},
) => {
  const { data = people, status = 'success', error = null, ...rest } = overrides;
  return renderToStaticMarkup(
    <AddManagerForm
      users={{ status, data, error, reload }}
      assigned={[]}
      query=""
      selected={null}
      pending={false}
      notice={null}
      noticeKey={0}
      onQuery={vi.fn()}
      onSelect={vi.fn()}
      onSubmit={vi.fn()}
      onCancel={vi.fn()}
      onDismissNotice={vi.fn()}
      {...rest}
    />,
  );
};
const radios = (out: string) =>
  [...out.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map((m) => m[0]);
const submit = (out: string) => /<button[^>]*type="submit"[^>]*>/.exec(out)?.[0] ?? '';

describe('AddManagerForm', () => {
  it('shows a labelled skeleton while the users load', () => {
    const out = html({ data: null, status: 'loading' });
    expect(out).toContain('aria-label="Loading users"');
    expect(radios(out)).toHaveLength(0);
    expect(submit(out)).toContain('disabled=""');
  });

  it('lists users with their roles, and nothing but name and role', () => {
    const out = html();
    expect(radios(out)).toHaveLength(3);
    for (const text of ['Root Admin', 'Anna Petrova', 'Boris Ivanov', '>Admin<', '>Manager<'])
      expect(out).toContain(text);
    expect(out).not.toContain('@');
  });

  it('leaves out users already assigned to the client', () => {
    const out = html({ assigned: [link(3)] });
    expect(out).not.toContain('Anna Petrova');
    expect(radios(out)).toHaveLength(2);
    expect(out).toContain('Root Admin');
  });

  it('offers an admin who is not assigned yet', () => {
    expect(html({ assigned: [link(3), link(4)] })).toContain('Root Admin');
  });

  it('says so when everyone is assigned, and when there are no users at all', () => {
    expect(html({ assigned: people.map((p) => link(p.id)) })).toContain(
      'Everyone is already assigned to this client.',
    );
    expect(html({ data: [] })).toContain('There are no users to add.');
    expect(radios(html({ data: [] }))).toHaveLength(0);
  });

  it('shows the message and Try again when the users could not be loaded', () => {
    const out = html({
      data: null,
      status: 'error',
      error: new ApiError({ kind: 'server', message: 'Boom' }),
    });
    expect(out).toContain('Boom');
    expect(out).toContain('Try again');
    expect(out).toContain('role="alert"');
    expect(radios(out)).toHaveLength(0);
  });

  it('shows a search only from the ninth candidate, and not for a short list', () => {
    expect(html({ data: many(8) })).not.toContain('Search users by name');
    expect(html({ data: many(9) })).toContain('Search users by name');
    // counted after leaving out the assigned ones
    expect(html({ data: many(9), assigned: [link(10)] })).not.toContain('Search users by name');
  });

  it('filters by the query and says when nothing matches', () => {
    const out = html({ data: many(12), query: 'person 11' });
    expect(radios(out)).toHaveLength(1);
    expect(out).toContain('Person 11');
    const none = html({ data: many(12), query: 'zzz' });
    expect(none).toContain('No users match your search.');
    expect(radios(none)).toHaveLength(0);
  });

  it('marks the chosen user and turns the button on only then', () => {
    const idle = html();
    expect(radios(idle).every((r) => !r.includes('checked'))).toBe(true);
    expect(submit(idle)).toContain('disabled=""');
    const picked = html({ selected: 3 });
    expect(radios(picked).filter((r) => r.includes('checked'))).toHaveLength(1);
    expect(submit(picked)).not.toContain('disabled=""');
  });

  it('ignores a choice that is no longer in the list (assigned meanwhile)', () => {
    const out = html({ selected: 3, assigned: [link(3)] });
    expect(radios(out).some((r) => r.includes('checked'))).toBe(false);
    expect(submit(out)).toContain('disabled=""');
  });

  it('locks everything and says "Adding…" while the request runs', () => {
    const out = html({ selected: 3, pending: true });
    expect(out).toContain('Adding…');
    expect(out).toContain('aria-busy="true"');
    expect(submit(out)).toContain('disabled=""');
    expect(out).toMatch(/<fieldset[^>]*disabled/);
    expect(/<button[^>]*type="button"[^>]*>Cancel/.exec(out)?.[0]).toContain('disabled=""');
    expect(html({ data: many(12), pending: true })).toMatch(
      /<input[^>]*type="search"[^>]*disabled/,
    );
  });

  it('shows what the API refused, as an alert', () => {
    const out = html({ notice: 'Anna is already a manager of this client.' });
    expect(out).toContain('Anna is already a manager of this client.');
    expect(out).toContain('role="alert"');
    expect(html()).not.toContain('role="alert"');
  });

  it('keeps a hostile name as text', () => {
    const out = html({ data: [{ id: 5, name: '<img src=x onerror=alert(1)>', role: 'MANAGER' }] });
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });
});
