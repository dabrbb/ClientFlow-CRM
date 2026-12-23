import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { dealStageValues } from '@/api/schema';
import { DealsContent } from '@/features/deals/DealsContent';
import { DEALS_PAGE_DEFAULTS, type DealsPageParams } from '@/features/deals/deals-query';
import { ApiError } from '@/lib/api/errors';
import { STAGE_LABELS } from '@/lib/labels';
import { deal } from '@/test/fixtures';

type Props = Parameters<typeof DealsContent>[0];
const reload = vi.fn();
const html = (
  resource: Partial<Props['resource']>,
  params: Partial<DealsPageParams> = {},
  isAdmin = true,
) =>
  renderToStaticMarkup(
    <DealsContent
      isAdmin={isAdmin}
      params={{ ...DEALS_PAGE_DEFAULTS, ...params }}
      onSort={vi.fn()}
      onPage={vi.fn()}
      onClear={vi.fn()}
      resource={
        { status: 'success', data: null, error: null, reload, ...resource } as Props['resource']
      }
    />,
  );

const many = (count: number) =>
  Array.from({ length: count }, (_, i) => deal({ id: i + 1, title: `Deal ${i + 1}` }));

describe('DealsContent', () => {
  it('shows the skeleton with an accessible name while loading', () => {
    const out = html({ status: 'loading' });
    expect(out).toContain('aria-label="Loading deals"');
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toContain('Try again');
  });

  it('shows the error and a Try again button when the load failed', () => {
    const out = html({
      status: 'error',
      error: new ApiError({ kind: 'server', message: 'Server is down' }),
    });
    expect(out).toContain('role="alert"');
    expect(out).toContain('Server is down');
    expect(out).toContain('>Try again</button>');
  });

  it('shows every stage with its label in the table', () => {
    const out = html({ data: dealStageValues.map((stage, i) => deal({ id: i + 1, stage })) });
    for (const stage of dealStageValues) expect(out).toContain(`>${STAGE_LABELS[stage]}</span>`);
  });

  it('passes titleLink and clientLink on to the table', () => {
    const out = renderToStaticMarkup(
      <DealsContent
        isAdmin
        params={DEALS_PAGE_DEFAULTS}
        onSort={vi.fn()}
        onPage={vi.fn()}
        resource={{
          status: 'success',
          data: [deal({ id: 31, title: 'Linked' })],
          error: null,
          reload,
        }}
        titleLink={(d, children) => <a href={`/deals/${d.id}`}>{children}</a>}
        clientLink={(c, children) => <a href={`/clients/${c.id}`}>{children}</a>}
      />,
    );
    expect(out).toContain('href="/deals/31"');
    expect(out).toContain('href="/clients/1"');
  });

  it('says there are no deals, differently for an admin and a manager', () => {
    expect(html({ data: [] }, {}, true)).toContain('There are no deals yet.');
    expect(html({ data: [] }, {}, false)).toContain('There are no deals on your clients yet.');
    expect(html({ data: [] })).not.toContain('<table');
  });

  it('says nothing matches, with Clear filters, when the filters leave no deal', () => {
    const out = html({ data: many(3) }, { search: 'zzz' });
    expect(out).toContain('No deals match your search or filters.');
    expect(out).toContain('>Clear filters</button>');
    expect(out).not.toContain('<table');
  });

  it('an empty stage filter is the same "nothing matches", not "no deals yet"', () => {
    const out = html({ data: many(3) }, { stage: 'LOST' });
    expect(out).toContain('No deals match');
    expect(out).not.toContain('There are no deals');
  });

  it('shows the first page of 10 with its range and page count', () => {
    const out = html({ data: many(23) });
    expect(out.match(/<tr/g)).toHaveLength(11);
    expect(out).toContain('1–10 of 23');
    expect(out).toContain('Page 1 of 3');
  });

  it('shows the requested page, from the URL state', () => {
    const out = html({ data: many(23) }, { page: 3, sort: 'title', order: 'asc' });
    expect(out.match(/<tr/g)).toHaveLength(4);
    expect(out).toContain('21–23 of 23');
    expect(out).toContain('Page 3 of 3');
    expect(out).toMatch(/<button[^>]*disabled=""[^>]*>Next/);
  });

  it('the page size comes from the URL state', () => {
    expect(html({ data: many(23) }, { limit: 25 }).match(/<tr/g)).toHaveLength(24);
    expect(html({ data: many(23) }, { limit: 25 })).toContain('1–23 of 23');
  });

  it('counts the range after filtering', () => {
    const data = [...many(5), deal({ id: 99, title: 'Special', stage: 'WON' })];
    const out = html({ data }, { stage: 'WON' });
    expect(out).toContain('1 of 1');
    expect(out).toContain('Special');
    expect(out).not.toContain('Deal 1<');
  });

  it('a page past the end says so and offers the last page', () => {
    const out = html({ data: many(23) }, { page: 9 });
    expect(out).toContain('This page does not exist.');
    expect(out).toContain('>Go to the last page</button>');
    expect(out).not.toContain('<table');
  });

  it('keeps the old rows, dimmed, while a reload runs', () => {
    const out = html({ status: 'loading', data: many(3) });
    expect(out).toContain('Deal 1');
    expect(out).toContain('opacity-60');
    expect(out).not.toContain('Loading deals');
  });
});
