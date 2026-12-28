import { describe, expect, it } from 'vitest';
import {
  SEARCH_THRESHOLD,
  addManagerNotice,
  candidates,
  filterByName,
  validSelection,
} from '@/features/clients/add-manager';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';

const people = [
  { id: 1, name: 'Root Admin', role: 'ADMIN' as const },
  { id: 3, name: 'Anna Petrova', role: 'MANAGER' as const },
  { id: 4, name: 'Boris Ivanov', role: 'MANAGER' as const },
];
const link = (id: number) => ({
  id,
  name: 'x',
  role: 'MANAGER' as const,
  disabled: false,
  assignedAt: '',
});

describe('candidates', () => {
  it('leaves out everyone already assigned and keeps the order', () => {
    expect(candidates(people, [link(3)]).map((p) => p.id)).toEqual([1, 4]);
    expect(candidates(people, [link(3), link(1)]).map((p) => p.id)).toEqual([4]);
  });

  it('keeps an admin who is not assigned, and everybody when nobody is', () => {
    expect(candidates(people, []).map((p) => p.role)).toEqual(['ADMIN', 'MANAGER', 'MANAGER']);
  });

  it('is empty when everyone is assigned or there are no users', () => {
    expect(
      candidates(
        people,
        people.map((p) => link(p.id)),
      ),
    ).toEqual([]);
    expect(candidates([], [link(1)])).toEqual([]);
  });

  it('does not change its input', () => {
    const copy = [...people];
    candidates(people, [link(3)]);
    expect(people).toEqual(copy);
  });
});

describe('filterByName', () => {
  it('matches any part of the name, ignoring case and surrounding spaces', () => {
    expect(filterByName(people, 'ANNA').map((p) => p.id)).toEqual([3]);
    expect(filterByName(people, '  iva ').map((p) => p.id)).toEqual([4]);
    expect(filterByName(people, 'o').map((p) => p.id)).toEqual([1, 3, 4]);
  });

  it('returns everyone for a blank query and nobody for no match', () => {
    expect(filterByName(people, '   ')).toHaveLength(3);
    expect(filterByName(people, 'zzz')).toEqual([]);
  });

  it('does not treat the query as a pattern', () => {
    expect(filterByName(people, '.*')).toEqual([]);
    expect(filterByName(people, '(')).toEqual([]);
  });
});

describe('validSelection', () => {
  it('keeps a choice that can still be made and drops one that cannot', () => {
    expect(validSelection(3, people)).toBe(3);
    expect(validSelection(99, people)).toBeNull();
    expect(validSelection(null, people)).toBeNull();
  });
});

it('shows the search from the ninth user on', () => {
  expect(SEARCH_THRESHOLD).toBe(8);
});

describe('addManagerNotice', () => {
  const fail = (kind: ApiErrorKind, message = 'SERVER TEXT') => ({
    ok: false as const,
    error: new ApiError({ kind, message }),
  });

  it('reports an added manager and asks for the list again', () => {
    expect(addManagerNotice({ ok: true, data: link(3) }, 'Anna')).toEqual({
      outcome: 'added',
      tone: 'success',
      message: 'Anna was added as a manager.',
      refresh: true,
    });
  });

  it('treats network, timeout and 5xx as unknown: a warning, a refresh, never the server text', () => {
    for (const kind of ['network', 'timeout', 'server'] as const) {
      const notice = addManagerNotice(fail(kind), 'Anna');
      expect(notice).toMatchObject({ outcome: 'unknown', tone: 'warning', refresh: true });
      expect(notice.message).toContain('Could not confirm that Anna was added');
      expect(notice.message).toContain('check it before adding again');
      expect(notice.message).not.toContain('SERVER TEXT');
      expect(notice.message).not.toMatch(/failed|not added|could not add/i);
    }
  });

  it('409 and 404 stay in the dialog and refresh the list; 400, 403 and the rest do not refresh', () => {
    expect(addManagerNotice(fail('conflict'), 'Anna')).toMatchObject({
      outcome: 'rejected',
      refresh: true,
      message: 'Anna is already a manager of this client. The list was refreshed.',
    });
    expect(addManagerNotice(fail('not_found'), 'Anna')).toMatchObject({
      outcome: 'rejected',
      refresh: true,
    });
    for (const kind of ['validation', 'forbidden', 'client_error'] as const) {
      expect(addManagerNotice(fail(kind), 'Anna')).toMatchObject({
        outcome: 'rejected',
        tone: 'error',
        refresh: false,
      });
    }
    expect(addManagerNotice(fail('client_error', 'Too many'), 'A').message).toBe('Too many');
  });

  it('cuts a very long name', () => {
    const notice = addManagerNotice({ ok: true, data: link(1) }, 'N'.repeat(300));
    expect(notice.message.length).toBeLessThan(120);
  });
});
