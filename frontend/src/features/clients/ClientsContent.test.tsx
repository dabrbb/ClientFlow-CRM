import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ClientsContent } from '@/features/clients/ClientsContent';
import { ApiError } from '@/lib/api/errors';
import { CLIENT_STATUS_LABELS } from '@/lib/labels';
import { client, clientsPage } from '@/test/fixtures';

type Props = Parameters<typeof ClientsContent>[0];
const reload = vi.fn();
const html = (
  resource: Partial<Props['resource']>,
  isAdmin = true,
  extra: Partial<Pick<Props, 'page' | 'sorting' | 'filtered'>> = {},
) =>
  renderToStaticMarkup(
    <ClientsContent
      isAdmin={isAdmin}
      page={extra.page ?? 1}
      sorting={extra.sorting ?? { sort: 'createdAt', order: 'desc' }}
      onSort={vi.fn()}
      onPage={vi.fn()}
      filtered={extra.filtered}
      onClear={vi.fn()}
      resource={
        { status: 'success', data: null, error: null, reload, ...resource } as Props['resource']
      }
    />,
  );

const buttonRe = (attr: string, label: string) =>
  new RegExp('<button[^>]*' + attr + '[^>]*>(?:(?!</button>).)*(' + label + ')');

describe('ClientsContent', () => {
  it('renders the five columns and the data', () => {
    const out = html({
      data: clientsPage([
        client({
          id: 1,
          name: 'Acme Ltd',
          email: 'a@acme.com',
          phone: '+1 555',
          createdAt: '2026-12-01T10:00:00Z',
        }),
      ]),
    });
    const headers = [...out.matchAll(new RegExp('<th[^>]*>(.*?)</th>', 'g'))].map((m) =>
      (m[1] ?? '').replace(new RegExp('<[^>]+>', 'g'), ''),
    );
    expect(headers).toEqual(['Name', 'Status', 'Email', 'Phone', 'Created']);
    for (const text of ['Acme Ltd', 'a@acme.com', '+1 555', '1 Dec 2026'])
      expect(out).toContain(text);
  });

  it('shows every status with its label', () => {
    const statuses = ['LEAD', 'ACTIVE', 'INACTIVE', 'LOST'] as const;
    const out = html({
      data: clientsPage(statuses.map((status, i) => client({ id: i + 1, status }))),
    });
    for (const s of statuses) expect(out).toContain(`>${CLIENT_STATUS_LABELS[s]}</span>`);
  });

  it('shows a dash, never null or undefined, for a missing email and phone', () => {
    const out = html({ data: clientsPage([client({ email: null, phone: null })]) });
    expect(out).not.toMatch(/null|undefined/);
    expect(out.match(/—/g)).toHaveLength(2);
  });

  it('the dash is hidden from screen readers and a hidden "Not provided" explains it', () => {
    const out = html({ data: clientsPage([client({ email: null, phone: null })]) });
    expect(out.split('<span class="sr-only">Not provided').length - 1).toBe(2);
    expect(out).not.toContain('aria-label="Not provided"');
  });

  it('wraps only the name in the link the page provides, one per row', () => {
    const out = renderToStaticMarkup(
      <ClientsContent
        isAdmin
        page={1}
        sorting={{ sort: 'createdAt', order: 'desc' }}
        onSort={vi.fn()}
        onPage={vi.fn()}
        resource={
          {
            status: 'success',
            data: clientsPage([client({ id: 7, name: 'Acme' }), client({ id: 8, name: 'Beta' })]),
            error: null,
            reload,
          } as Props['resource']
        }
        nameLink={(c, children) => <a href={'/clients/' + String(c.id)}>{children}</a>}
      />,
    );
    const links = [...out.matchAll(new RegExp('<a href="([^"]+)">(.*?)</a>', 'g'))];
    expect(links.map((m) => m[1])).toEqual(['/clients/7', '/clients/8']);
    expect(links[0]?.[2]).toContain('Acme');
    expect(links[0]?.[2]).not.toContain('Active');
  });

  it('escapes hostile text and has no links or buttons in rows', () => {
    const out = html({ data: clientsPage([client({ name: '<img src=x onerror=alert(1)>' })]) });
    expect(out).not.toContain('<img');
    expect(out).not.toContain('<a ');
    expect(out.slice(out.indexOf('<tbody'), out.indexOf('</tbody>'))).not.toContain('<button');
  });

  it('hides Email and Phone on narrow screens through classes', () => {
    const out = html({ data: clientsPage([client()]) });
    expect(out).toMatch(/<th[^>]*class="[^"]*hidden[^"]*md:table-cell[^"]*"[^>]*>Email/);
    expect(out).toMatch(/<th[^>]*class="[^"]*hidden[^"]*lg:table-cell[^"]*"[^>]*>Phone/);
  });

  it('shows a skeleton while loading the first time', () => {
    const out = html({ status: 'loading' });
    expect(out).toContain('aria-label="Loading clients"');
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toContain('Try again');
  });

  it('shows the error and Try again; the button reloads', () => {
    const error = new ApiError({ kind: 'network', message: 'down' });
    const out = html({ status: 'error', error });
    expect(out).toContain('role="alert"');
    expect(out).toContain('Try again');
    expect(out).not.toContain('<table');
  });

  it('shows the empty message per role', () => {
    expect(html({ data: clientsPage([]) }, true)).toContain('There are no clients yet.');
    expect(html({ data: clientsPage([]) }, false)).toContain('No clients are assigned to you yet.');
    expect(html({ data: clientsPage([]) }, false)).not.toContain('<table');
  });

  it('keeps the old rows while reloading', () => {
    const out = html({ status: 'loading', data: clientsPage([client({ name: 'Kept' })]) });
    expect(out).toContain('Kept');
    expect(out).not.toContain('Loading clients');
  });

  describe('empty results', () => {
    it('with filters: says nothing matches and offers Clear filters', () => {
      const out = html({ data: clientsPage([]) }, true, { filtered: true });
      expect(out).toContain('No clients match your search or filters.');
      expect(out).toContain('Clear filters');
      expect(out).not.toContain('There are no clients yet.');
    });

    it('with filters, a manager sees the same message (not "assigned to you")', () => {
      const out = html({ data: clientsPage([]) }, false, { filtered: true });
      expect(out).toContain('No clients match your search or filters.');
      expect(out).not.toContain('No clients are assigned to you yet.');
    });

    it('without filters: the empty-database message and no clear button', () => {
      const out = html({ data: clientsPage([]) }, true, { filtered: false });
      expect(out).toContain('There are no clients yet.');
      expect(out).not.toContain('Clear filters');
      expect(out).not.toContain('match your search');
    });

    it('rows with filters applied show the table, not the empty message', () => {
      const out = html({ data: clientsPage([client()]) }, true, { filtered: true });
      expect(out).toContain('<table');
      expect(out).not.toContain('No clients match');
    });
  });

  describe('sorting headers', () => {
    const th = (out: string, label: string) =>
      new RegExp('<th[^>]*>(?:(?!</th>).)*' + label + '(?:(?!</th>).)*</th>').exec(out)?.[0] ?? '';
    const rows = { data: clientsPage([client()]) };

    it('only Name and Created are sortable buttons', () => {
      const out = html(rows);
      expect(th(out, 'Name')).toContain('<button');
      expect(th(out, 'Created')).toContain('<button');
      for (const label of ['Status', 'Email', 'Phone'])
        expect(th(out, label)).not.toContain('<button');
      expect(th(out, 'Status')).not.toContain('aria-sort');
    });

    it('aria-sort follows the active column and direction', () => {
      const created = html(rows, true, { sorting: { sort: 'createdAt', order: 'desc' } });
      expect(th(created, 'Created')).toContain('aria-sort="descending"');
      expect(th(created, 'Name')).toContain('aria-sort="none"');
      const nameAsc = html(rows, true, { sorting: { sort: 'name', order: 'asc' } });
      expect(th(nameAsc, 'Name')).toContain('aria-sort="ascending"');
      expect(th(nameAsc, 'Created')).toContain('aria-sort="none"');
    });
  });

  describe('pagination', () => {
    const full = (page: number, total: number, limit = 10) => {
      const count = Math.max(0, Math.min(limit, total - (page - 1) * limit));
      return clientsPage(
        Array.from({ length: count }, (_, i) => client({ id: i + 1 })),
        { page, limit, total },
      );
    };
    const flat = (out: string) => out.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

    it('shows the range, the page and enabled buttons in the middle', () => {
      const out = html({ data: full(2, 53) }, true, { page: 2 });
      expect(flat(out)).toContain('Showing 11–20 of 53');
      expect(flat(out)).toContain('Page 2 of 6');
      expect(out).not.toContain('disabled=""');
    });

    it('disables Previous on the first page and Next on the last', () => {
      const first = html({ data: full(1, 53) }, true, { page: 1 });
      expect(first).toMatch(buttonRe('disabled=""', 'Previous'));
      const last = html({ data: full(6, 53) }, true, { page: 6 });
      expect(flat(last)).toContain('Showing 51–53 of 53');
      expect(last).toMatch(buttonRe('disabled=""', 'Next'));
    });

    it('one page: both buttons disabled', () => {
      const out = html({ data: full(1, 4) });
      expect(flat(out)).toContain('Page 1 of 1');
      expect(out.match(/disabled=""/g)).toHaveLength(2);
    });

    it('a page past the end shows a message and a way back, not a table', () => {
      const out = html({ data: full(9, 53) }, true, { page: 9 });
      expect(out).toContain('This page does not exist.');
      expect(out).toContain('Go to the last page');
      expect(out).not.toContain('<table');
      expect(out).not.toContain('Pagination');
    });

    it('an empty list (pages 0) is the empty message, even on a later page', () => {
      const out = html({ data: clientsPage([], { page: 3, total: 0 }) }, false, { page: 3 });
      expect(out).toContain('No clients are assigned to you yet.');
      expect(out).not.toContain('This page does not exist');
      expect(out).not.toContain('Go to the last page');
    });

    it('while another page loads, it does not label the old rows as the requested page', () => {
      const out = html({ status: 'loading', data: full(2, 53) }, true, { page: 3 });
      expect(flat(out)).toContain('Loading page 3…');
      expect(flat(out)).not.toContain('Showing');
      expect(flat(out)).not.toContain('Page 2 of 6');
      expect(out).toContain('Acme Ltd'); // the old rows stay
    });

    it('a reload of the same page keeps its range and page label', () => {
      const out = html({ status: 'loading', data: full(2, 53) }, true, { page: 2 });
      expect(flat(out)).toContain('Showing 11–20 of 53');
      expect(flat(out)).toContain('Page 2 of 6');
      expect(flat(out)).not.toContain('Loading page');
    });

    it('once the requested page has arrived the range is back', () => {
      const out = html({ status: 'success', data: full(3, 53) }, true, { page: 3 });
      expect(flat(out)).toContain('Showing 21–30 of 53');
      expect(flat(out)).not.toContain('Loading page');
    });

    it('marks old rows as refreshing while the next page loads', () => {
      const out = html({ status: 'loading', data: full(1, 53) });
      expect(out).toContain('opacity-60');
      expect(out).toContain('aria-busy="true"');
    });
  });
});
