import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  ClientManagersCard,
  NO_MANAGERS_TEXT,
  POOL_TEXT,
} from '@/features/clients/ClientManagersCard';
import type { ClientManager } from '@/lib/api/endpoints/clients';
import { ApiError } from '@/lib/api/errors';

type Props = Parameters<typeof ClientManagersCard>[0];
const reload = vi.fn();
const html = (resource: Partial<Props['resource']>, isAdmin = true) =>
  renderToStaticMarkup(
    <ClientManagersCard
      isAdmin={isAdmin}
      resource={
        { status: 'success', data: null, error: null, reload, ...resource } as Props['resource']
      }
    />,
  );

const manager = (overrides: Partial<ClientManager> = {}): ClientManager => ({
  id: 3,
  name: 'Anna Petrova',
  role: 'MANAGER',
  disabled: false,
  assignedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

describe('ClientManagersCard', () => {
  it('shows a labelled skeleton while loading', () => {
    const out = html({ status: 'loading' });
    expect(out).toContain('aria-label="Loading managers"');
    expect(out).toContain('Assigned managers');
    expect(out).not.toContain(POOL_TEXT);
  });

  it('lists one manager with name, role and the assignment date', () => {
    const out = html({ data: [manager()] });
    expect(out).toContain('Anna Petrova');
    expect(out).toContain('>Manager</span>');
    expect(out).toContain('Assigned 1 Dec 2026');
    expect(out.match(/<li/g)).toHaveLength(1);
  });

  it('marks a disabled manager, and only that one', () => {
    const out = html({ data: [manager(), manager({ id: 9, name: 'Boris', disabled: true })] });
    expect(out.match(/>Disabled</g)).toHaveLength(1);
    expect(out.indexOf('>Disabled<')).toBeGreaterThan(out.indexOf('Boris'));
  });

  it('lists several managers in the order given, admins included', () => {
    const out = html({
      data: [
        manager({ id: 3, name: 'Anna Petrova' }),
        manager({ id: 1, name: 'Root Admin', role: 'ADMIN' }),
        manager({ id: 9, name: 'Boris' }),
      ],
    });
    expect(out.match(/<li/g)).toHaveLength(3);
    expect(out.indexOf('Anna Petrova')).toBeLessThan(out.indexOf('Root Admin'));
    expect(out.indexOf('Root Admin')).toBeLessThan(out.indexOf('Boris'));
    expect(out).toContain('>Admin</span>');
  });

  it('shows only what the API provides: no email, no id', () => {
    const out = html({ data: [manager({ id: 4242 })] });
    expect(out).not.toContain('@');
    expect(out).not.toContain('4242');
    expect(out).not.toMatch(/null|undefined/);
  });

  it('says "Unassigned — in the pool" for an admin when the list is empty', () => {
    const out = html({ data: [] }, true);
    expect(out).toContain('Unassigned — in the pool');
    expect(out).not.toContain('<li');
  });

  it('says something neutral to a manager when the list is empty, with no word of the pool', () => {
    const out = html({ data: [] }, false);
    expect(out).toContain(NO_MANAGERS_TEXT);
    expect(out.toLowerCase()).not.toContain('pool');
    expect(out).not.toContain('Unassigned');
  });

  it('shows the message and Try again for a failure, as an alert', () => {
    for (const kind of ['server', 'network', 'timeout'] as const) {
      const out = html({ status: 'error', error: new ApiError({ kind, message: 'It broke' }) });
      expect(out).toContain('It broke');
      expect(out).toContain('Try again');
      expect(out).toContain('role="alert"');
    }
  });

  it('shows no retry for a 404 (the client is gone for this user)', () => {
    const out = html({
      status: 'error',
      error: new ApiError({ kind: 'not_found', status: 404, message: 'Client not found' }),
    });
    expect(out).toContain('no longer available');
    expect(out).not.toContain('Try again');
  });

  it('keeps the old list while a reload is in flight', () => {
    const out = html({ status: 'loading', data: [manager({ name: 'Old Name' })] });
    expect(out).toContain('Old Name');
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toContain('Loading managers');
  });

  it('keeps a hostile name as text', () => {
    const out = html({ data: [manager({ name: '<img src=x onerror=alert(1)>' })] });
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });

  it('puts the action next to the heading and the notice above the list', () => {
    const out = renderToStaticMarkup(
      <ClientManagersCard
        isAdmin
        resource={{ status: 'success', data: [manager()], error: null, reload }}
        action={<button>Add manager</button>}
        notice={<p>Anna was added.</p>}
      />,
    );
    expect(out.indexOf('Assigned managers')).toBeLessThan(out.indexOf('Add manager'));
    expect(out.indexOf('Add manager')).toBeLessThan(out.indexOf('Anna was added.'));
    expect(out.indexOf('Anna was added.')).toBeLessThan(out.indexOf('Anna Petrova'));
  });

  it('shows neither when none are given', () => {
    const out = html({ data: [manager()] });
    expect(out).not.toContain('<button');
  });

  it('without removal the rows have no Remove button and no You mark', () => {
    const out = html({ data: [manager()] });
    expect(out).not.toContain('Remove');
    expect(out).not.toContain('(You)');
  });

  it('with removal: a Remove button per row, named, and (You) on the own row only', () => {
    const out = renderToStaticMarkup(
      <ClientManagersCard
        isAdmin
        resource={{
          status: 'success',
          data: [manager(), { ...manager(), id: 9, name: 'Boris Ivanov' }],
          error: null,
          reload,
        }}
        removal={{ selfId: 9, disabled: false, onRemove: () => undefined }}
      />,
    );
    expect(out.match(/>Remove</g)).toHaveLength(2);
    expect(out).toContain('aria-label="Remove Boris Ivanov (you)"');
    expect(out).toContain(`aria-label="Remove ${manager().name}"`);
    expect(out.match(/\(You\)/g)).toHaveLength(1);
    expect(out).toContain('id="remove-manager-9"');
  });

  it('turns every Remove button off while a request runs', () => {
    const out = renderToStaticMarkup(
      <ClientManagersCard
        isAdmin
        resource={{ status: 'success', data: [manager()], error: null, reload }}
        removal={{ selfId: null, disabled: true, onRemove: () => undefined }}
      />,
    );
    expect(/<button[^>]*id="remove-manager-[^>]*>/.exec(out)?.[0]).toContain('disabled=""');
  });
});
