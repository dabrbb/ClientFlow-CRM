import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { dealStageValues } from '@/api/schema';
import { DealsTable, DealsTableSkeleton } from '@/features/deals/DealsTable';
import { STAGE_LABELS } from '@/lib/labels';
import { deal } from '@/test/fixtures';

type Props = Parameters<typeof DealsTable>[0];
const html = (deals: Props['deals'], extra: Partial<Props> = {}) =>
  renderToStaticMarkup(
    <DealsTable
      deals={deals}
      sorting={{ sort: 'createdAt', order: 'desc' }}
      onSort={vi.fn()}
      {...extra}
    />,
  );

const headers = (out: string) =>
  [...out.matchAll(new RegExp('<th[^>]*>(.*?)</th>', 'g'))].map((m) =>
    (m[1] ?? '').replace(new RegExp('<[^>]+>', 'g'), ''),
  );

describe('DealsTable', () => {
  it('has the six columns', () => {
    expect(headers(html([deal()]))).toEqual([
      'Title',
      'Client',
      'Stage',
      'Value',
      'Close date',
      'Created',
    ]);
  });

  it('shows title, client, amount, close date and created date', () => {
    const out = html([
      deal({
        title: 'Website redesign',
        value: 3500,
        expectedCloseDate: '2026-12-31',
        createdAt: '2026-12-01T10:00:00Z',
        client: { id: 4, name: 'Acme Ltd', email: null, phone: null, status: 'ACTIVE' },
      }),
    ]);
    for (const text of ['Website redesign', 'Acme Ltd', '3,500.00', '31 Dec 2026', '1 Dec 2026']) {
      expect(out).toContain(text);
    }
  });

  it('shows every stage with its label', () => {
    const out = html(dealStageValues.map((stage, i) => deal({ id: i + 1, stage })));
    for (const stage of dealStageValues) expect(out).toContain(`>${STAGE_LABELS[stage]}</span>`);
  });

  it('shows a dash, never null or undefined, for a missing amount and close date', () => {
    const out = html([deal({ value: null, expectedCloseDate: null })]);
    expect(out).not.toMatch(/null|undefined|NaN/);
    expect(out.match(/—/g)).toHaveLength(2);
    expect(out.split('<span class="sr-only">Not provided').length - 1).toBe(2);
  });

  it('a date-only close date keeps its day whatever the time zone', () => {
    expect(html([deal({ expectedCloseDate: '2026-03-01' })])).toContain('1 Mar 2026');
    expect(html([deal({ expectedCloseDate: '2026-12-31' })])).toContain('31 Dec 2026');
  });

  it('shows a zero amount as 0.00 (only null is "no value")', () => {
    expect(html([deal({ value: 0 })])).toContain('0.00');
  });

  it('the active column carries aria-sort, the others "none"', () => {
    const out = html([deal()], { sorting: { sort: 'value', order: 'asc' } });
    expect(out.match(/aria-sort="ascending"/g)).toHaveLength(1);
    expect(out.match(/aria-sort="none"/g)).toHaveLength(3);
    expect(html([deal()]).match(/aria-sort="descending"/g)).toHaveLength(1);
  });

  it('wraps the client name with clientLink, in the column and in the narrow-screen line', () => {
    const out = html(
      [deal({ client: { id: 7, name: 'Zed', email: null, phone: null, status: 'LEAD' } })],
      {
        clientLink: (client, children) => (
          <a href={`/clients/${client.id}`} data-test="client-link">
            {children}
          </a>
        ),
      },
    );
    expect(out.match(/href="\/clients\/7"/g)).toHaveLength(2);
  });

  it('wraps the title with titleLink, and shows plain text without it', () => {
    const out = html([deal({ id: 12, title: 'Big one' })], {
      titleLink: (d, children) => <a href={`/deals/${d.id}`}>{children}</a>,
    });
    expect(out).toContain('<a href="/deals/12">');
    expect(out.match(/href="\/deals\/12"/g)).toHaveLength(1);
    expect(html([deal({ title: 'Big one' })])).not.toContain('href="/deals/');
  });

  it('renders the client name as plain text without clientLink', () => {
    expect(html([deal()])).not.toContain('<a ');
  });

  it('shows the amount under the title only when there is one (for screens too narrow for its column)', () => {
    expect(html([deal({ value: 12 })])).toContain('· 12.00');
    expect(html([deal({ value: null })])).not.toContain('·');
  });

  it('escapes a hostile title', () => {
    const out = html([deal({ title: '<img src=x onerror=alert(1)>' })]);
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });

  it('the skeleton has the same headers and no sort buttons', () => {
    const out = renderToStaticMarkup(<DealsTableSkeleton />);
    expect(headers(out)).toEqual(['Title', 'Client', 'Stage', 'Value', 'Close date', 'Created']);
    expect(out).not.toContain('<button');
  });
});
