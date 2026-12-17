import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ARCHIVED_EMPTY_MESSAGE, ArchivedContent } from '@/features/clients/ArchivedContent';
import { ApiError } from '@/lib/api/errors';
import { client, clientsPage } from '@/test/fixtures';

type Props = Parameters<typeof ArchivedContent>[0];
const reload = vi.fn();
const html = (resource: Partial<Props['resource']>, page = 1, restore?: Props['restore']) =>
  renderToStaticMarkup(
    <ArchivedContent
      page={page}
      onPage={vi.fn()}
      restore={restore}
      resource={
        { status: 'success', data: null, error: null, reload, ...resource } as Props['resource']
      }
    />,
  );
const flat = (out: string) =>
  out
    .split('<')
    .map((part) => part.slice(part.indexOf('>') + 1))
    .join(' ')
    .split(' ')
    .filter(Boolean)
    .join(' ');
const archived = (id: number, name = `Client ${id}`) =>
  client({ id, name, deletedAt: '2026-12-10T12:00:00.000Z' });
const full = (page: number, total: number, limit = 10) =>
  clientsPage(
    Array.from({ length: Math.max(0, Math.min(limit, total - (page - 1) * limit)) }, (_, i) =>
      archived(i + 1, `Old ${page}-${i + 1}`),
    ),
    { page, limit, total },
  );

describe('ArchivedContent', () => {
  it('shows the columns Name, Status, Archived and Added, and no contacts or actions', () => {
    const out = html({
      data: clientsPage([
        client({
          name: 'Acme Ltd',
          status: 'LEAD',
          email: 'office@acme.com',
          phone: '+34 600 000 000',
          createdAt: '2026-12-01T10:00:00Z',
          deletedAt: '2026-12-10T12:00:00Z',
        }),
      ]),
    });
    const headers = [...out.matchAll(new RegExp('<th [^>]*>(.*?)</th>', 'g'))].map((m) => m[1]);
    expect(headers).toEqual(['Name', 'Status', 'Archived', 'Added']);
    for (const text of ['Acme Ltd', 'Lead', '10 Dec 2026', '1 Dec 2026'])
      expect(out).toContain(text);
    expect(out).not.toContain('office@acme.com');
    expect(out).not.toContain('+34 600');
    const rows = out.slice(out.indexOf('<tbody'), out.indexOf('</tbody>'));
    expect(rows).not.toContain('<button');
  });

  it('keeps the order the API sent (most recently archived first)', () => {
    const out = html({ data: clientsPage([archived(3, 'Third'), archived(2, 'Second')]) });
    expect(out.indexOf('Third')).toBeLessThan(out.indexOf('Second'));
  });

  it('rows are plain text: an archived client cannot be opened, so there is no link', () => {
    const out = html({ data: clientsPage([archived(1)]) });
    const rows = out.slice(out.indexOf('<tbody'), out.indexOf('</tbody>'));
    expect(rows).not.toContain('<a ');
    expect(rows).not.toContain('<button');
  });

  it('puts the archive date under the name on narrow screens, and a dash for a missing date', () => {
    expect(html({ data: clientsPage([archived(1)]) })).toContain('Archived 10 Dec 2026');
    const odd = html({ data: clientsPage([client({ id: 5, deletedAt: null })]) });
    expect(odd).toContain('Archived —');
    expect(odd).not.toContain('1970');
  });

  it('shows every status label', () => {
    const statuses = ['LEAD', 'ACTIVE', 'INACTIVE', 'LOST'] as const;
    const out = html({
      data: clientsPage(
        statuses.map((status, i) =>
          client({ id: i + 1, status, deletedAt: '2026-12-10T12:00:00Z' }),
        ),
      ),
    });
    for (const label of ['Lead', 'Active', 'Inactive', 'Lost'])
      expect(out).toContain(`>${label}</span>`);
  });

  it('escapes hostile text', () => {
    const out = html({ data: clientsPage([archived(1, '<img src=x onerror=alert(1)>')]) });
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });

  it('shows the skeleton with an accessible name while loading, and is aria-busy', () => {
    const out = html({ status: 'loading' });
    expect(out).toContain('aria-label="Loading archived clients"');
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain('data-slot="skeleton"');
    expect(out).not.toContain('Try again');
  });

  it('shows the error and Try again, not a table', () => {
    const out = html({
      status: 'error',
      error: new ApiError({ kind: 'forbidden', message: 'Forbidden resource' }),
    });
    expect(out).toContain('role="alert"');
    expect(out).toContain('Forbidden resource');
    expect(out).toContain('Try again');
    expect(out).not.toContain('<table');
  });

  it('an empty archive says so, also on a later page (pages is 0)', () => {
    const out = html({ data: clientsPage([]) });
    expect(out).toContain('No archived clients.');
    expect(ARCHIVED_EMPTY_MESSAGE).toBe('No archived clients.');
    expect(out).not.toContain('<table');
    expect(out).not.toContain('Pagination');
    const later = html({ data: clientsPage([], { page: 4, total: 0 }) }, 4);
    expect(later).toContain('No archived clients.');
    expect(later).not.toContain('This page does not exist');
  });

  it('a page past the end offers the last page, not a table', () => {
    const out = html({ data: full(9, 53) }, 9);
    expect(out).toContain('This page does not exist.');
    expect(out).toContain('Go to the last page');
    expect(out).not.toContain('<table');
  });

  it('shows range, page and enabled buttons in the middle; first and last disable one side', () => {
    const mid = html({ data: full(2, 53) }, 2);
    expect(flat(mid)).toContain('Showing 11–20 of 53');
    expect(flat(mid)).toContain('Page 2 of 6');
    expect(mid).not.toContain('disabled=""');
    expect(html({ data: full(1, 53) }, 1).split('disabled=""').length - 1).toBe(1);
    expect(flat(html({ data: full(6, 53) }, 6))).toContain('Showing 51–53 of 53');
  });

  it('while another page loads: old rows stay, dimmed, and the footer says which page is coming', () => {
    const out = html({ status: 'loading', data: full(2, 53) }, 3);
    expect(flat(out)).toContain('Loading page 3…');
    expect(out).toContain('Old 2-1');
    expect(out).toContain('opacity-60');
  });

  describe('with Restore buttons', () => {
    const control = (pendingId: number | null = null) => ({ pendingId, onRestore: vi.fn() });
    const two = clientsPage([archived(1, 'Alpha'), archived(2, 'Beta')]);
    const buttons = (out: string) => [
      ...out.matchAll(/<button[^>]*aria-label="(Restor\w+) [^"]*"[^>]*>/g),
    ];

    it('adds an Actions column and one named Restore button per row', () => {
      const out = html({ data: two }, 1, control());
      const headers = [...out.matchAll(new RegExp('<th [^>]*>(.*?)</th>', 'g'))].map((m) => m[1]);
      expect(headers).toEqual(['Name', 'Status', 'Archived', 'Added', 'Actions']);
      expect(out).toContain('aria-label="Restore Alpha"');
      expect(out).toContain('aria-label="Restore Beta"');
      expect(buttons(out)).toHaveLength(2);
      expect(buttons(out).every((m) => !m[0].includes('disabled=""'))).toBe(true);
    });

    it('without a control there are no buttons and no Actions column', () => {
      const out = html({ data: two });
      expect(out).not.toContain('Restore');
      expect(out).not.toContain('Actions');
    });

    it('while one restore runs: that row says Restoring…, every button is off', () => {
      const out = html({ data: two }, 1, control(2));
      expect(out).toContain('Restoring…');
      expect(out).toContain('aria-label="Restoring Beta"');
      expect(out).toContain('aria-busy="true"');
      expect(buttons(out)).toHaveLength(2);
      expect(buttons(out).every((m) => m[0].includes('disabled=""'))).toBe(true);
    });

    it('keeps a hostile name in the button label as text', () => {
      const out = html(
        { data: clientsPage([archived(1, '<img src=x onerror=alert(1)>')]) },
        1,
        control(),
      );
      expect(out).not.toContain('<img');
      expect(out).toContain('Restore &lt;img');
    });

    it('the loading skeleton has the Actions column too', () => {
      const out = html({ status: 'loading' }, 1, control());
      expect(out).toContain('Actions');
    });
  });
});
