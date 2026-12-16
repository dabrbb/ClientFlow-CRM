import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { POOL_EMPTY_MESSAGE, PoolContent } from '@/features/clients/PoolContent';
import { ApiError } from '@/lib/api/errors';
import { poolClient, poolPage } from '@/test/fixtures';

type Props = Parameters<typeof PoolContent>[0];
const reload = vi.fn();
const html = (resource: Partial<Props['resource']>, page = 1) =>
  renderToStaticMarkup(
    <PoolContent
      page={page}
      onPage={vi.fn()}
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
const full = (page: number, total: number, limit = 10) =>
  poolPage(
    Array.from({ length: Math.max(0, Math.min(limit, total - (page - 1) * limit)) }, (_, i) =>
      poolClient({ id: i + 1, name: `Pool ${page}-${i + 1}` }),
    ),
    { page, limit, total },
  );

describe('PoolContent', () => {
  it('shows the columns Name, Status, Added and Actions, and no contacts', () => {
    const out = html({
      data: poolPage([
        poolClient({ name: 'Acme Ltd', status: 'LEAD', createdAt: '2026-12-01T10:00:00Z' }),
      ]),
    });
    const headers = [...out.matchAll(new RegExp('<th [^>]*>(.*?)</th>', 'g'))].map((m) => m[1]);
    expect(headers).toEqual(['Name', 'Status', 'Added', 'Actions']);
    for (const text of ['Acme Ltd', 'Lead', '1 Dec 2026']) expect(out).toContain(text);
    expect(out.toLowerCase()).not.toContain('email');
    expect(out.toLowerCase()).not.toContain('phone');
  });

  it('shows every status label', () => {
    const statuses = ['LEAD', 'ACTIVE', 'INACTIVE', 'LOST'] as const;
    const out = html({
      data: poolPage(statuses.map((status, i) => poolClient({ id: i + 1, status }))),
    });
    for (const label of ['Lead', 'Active', 'Inactive', 'Lost'])
      expect(out).toContain(`>${label}</span>`);
  });

  it('escapes hostile text; without a claim control the rows have no links or buttons', () => {
    const out = html({ data: poolPage([poolClient({ name: '<img src=x onerror=alert(1)>' })]) });
    expect(out).not.toContain('<img');
    const rows = out.slice(out.indexOf('<tbody'), out.indexOf('</tbody>'));
    expect(rows).not.toContain('<a ');
    expect(rows).not.toContain('<button');
  });

  it('shows the skeleton with an accessible name while loading, and is aria-busy', () => {
    const out = html({ status: 'loading' });
    expect(out).toContain('aria-label="Loading the pool"');
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain('data-slot="skeleton"');
    expect(out).not.toContain('Try again');
  });

  it('shows the error and Try again, not a table', () => {
    const out = html({
      status: 'error',
      error: new ApiError({ kind: 'network', message: 'down' }),
    });
    expect(out).toContain('role="alert"');
    expect(out).toContain('Try again');
    expect(out).not.toContain('<table');
  });

  it('an empty pool says every client is taken', () => {
    const out = html({ data: poolPage([]) });
    expect(out).toContain('The pool is empty. Every client is taken.');
    expect(POOL_EMPTY_MESSAGE).toBe('The pool is empty. Every client is taken.');
    expect(out).not.toContain('<table');
    expect(out).not.toContain('Pagination');
  });

  it('an empty pool on a later page is still the empty message (pages is 0)', () => {
    const out = html({ data: poolPage([], { page: 4, total: 0 }) }, 4);
    expect(out).toContain('The pool is empty');
    expect(out).not.toContain('This page does not exist');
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
    expect(html({ data: full(6, 53) }, 6).split('disabled=""').length - 1).toBe(1);
  });

  it('while another page loads: old rows stay, dimmed, and the footer says which page is coming', () => {
    const out = html({ status: 'loading', data: full(2, 53) }, 3);
    expect(flat(out)).toContain('Loading page 3…');
    expect(flat(out)).not.toContain('Page 2 of 6');
    expect(out).toContain('Pool 2-1');
    expect(out).toContain('opacity-60');
    expect(out).toContain('aria-busy="true"');
  });

  it('a reload of the same page keeps its range', () => {
    const out = html({ status: 'loading', data: full(2, 53) }, 2);
    expect(flat(out)).toContain('Showing 11–20 of 53');
    expect(flat(out)).not.toContain('Loading page');
  });
});

describe('PoolContent with Claim buttons', () => {
  const clients = [
    poolClient({ id: 1, name: 'Acme Ltd' }),
    poolClient({ id: 2, name: 'Beta Inc' }),
    poolClient({ id: 3, name: 'Gamma' }),
  ];
  const withClaim = (pendingId: number | null) =>
    renderToStaticMarkup(
      <PoolContent
        page={1}
        onPage={vi.fn()}
        claim={{ pendingId, onClaim: vi.fn() }}
        resource={
          { status: 'success', data: poolPage(clients), error: null, reload } as Props['resource']
        }
      />,
    );
  const buttons = (out: string) =>
    [
      ...out.matchAll(
        new RegExp('<button [^>]*aria-label="(?:Claim|Claiming) [^>]*>.*?</button>', 'g'),
      ),
    ].map((m) => m[0]);

  it('every row has a Claim button named after its client', () => {
    const list = buttons(withClaim(null));
    expect(list).toHaveLength(3);
    expect(list[0]).toContain('aria-label="Claim Acme Ltd"');
    expect(list[1]).toContain('aria-label="Claim Beta Inc"');
    for (const button of list) {
      expect(button).toContain('>Claim</button>');
      expect(button).not.toContain('disabled=""');
      expect(button).toContain('aria-busy="false"');
    }
  });

  it('while one is claimed: it says Claiming…, shows a spinner and is busy; all buttons are disabled', () => {
    const list = buttons(withClaim(2));
    expect(list).toHaveLength(3);
    expect(list.every((b) => b.includes('disabled=""'))).toBe(true);
    expect(list[1]).toContain('aria-label="Claiming Beta Inc"');
    expect(list[1]).toContain('aria-busy="true"');
    expect(list[1]).toContain('Claiming…');
    expect(list[1]).toContain('animate-spin');
    expect(list[0]).toContain('>Claim</button>');
    expect(list[0]).toContain('aria-busy="false"');
    expect(list[2]).toContain('>Claim</button>');
  });

  it('Status and Added are hidden on narrow screens and repeated as a compact line under the name', () => {
    const out = withClaim(null);
    expect(out).toContain('hidden w-28 sm:table-cell');
    expect(out).toContain('hidden w-32 sm:table-cell');
    expect(out).toContain('sm:hidden');
  });

  it('the skeleton has the same four columns', () => {
    const out = html({ status: 'loading' });
    expect(out.split('<th ').length - 1).toBe(4);
  });
});
