import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ClientDealsCard } from '@/features/deals/ClientDealsCard';
import { ApiError } from '@/lib/api/errors';
import { deal } from '@/test/fixtures';

type Props = Parameters<typeof ClientDealsCard>[0];
const html = (resource: Partial<Props['resource']>) =>
  renderToStaticMarkup(
    <ClientDealsCard
      resource={{ status: 'success', data: null, error: null, reload: vi.fn(), ...resource }}
      action={<i>NEW DEAL</i>}
      titleLink={(d, children) => <a href={`/deals/${d.id}`}>{children}</a>}
      allLink={(children) => <a href="/deals">{children}</a>}
    />,
  );
const many = (count: number) =>
  Array.from({ length: count }, (_, i) => deal({ id: i + 1, title: `Deal ${i + 1}` }));

describe('ClientDealsCard', () => {
  it('shows a deal with a link, stage, amount and close date', () => {
    const out = html({
      data: [
        deal({ id: 7, title: 'Site', stage: 'WON', value: 3500, expectedCloseDate: '2027-01-31' }),
      ],
    });
    expect(out).toContain('href="/deals/7"');
    expect(out).toContain('Won');
    expect(out).toMatch(/3.?500/);
    expect(out).toContain('Close date');
  });

  it('leaves out a missing amount and date', () => {
    const out = html({ data: [deal()] });
    expect(out).not.toContain('Close date');
    expect(out).not.toContain('null');
  });

  it('links to the full list only from the 11th deal', () => {
    const ten = html({ data: many(10) });
    expect(ten.match(/<li/g)).toHaveLength(10);
    expect(ten).not.toContain('View all');
    const eleven = html({ data: many(11) });
    expect(eleven.match(/<li/g)).toHaveLength(10);
    expect(eleven).toContain('View all 11 deals');
  });

  it('empty, loading and failed keep the New deal button', () => {
    expect(html({ data: [] })).toContain('No deals yet.');
    expect(html({ status: 'loading' })).toContain('aria-label="Loading deals"');
    const failed = html({
      status: 'error',
      error: new ApiError({ kind: 'server', message: 'Broken' }),
    });
    expect(failed).toContain('Broken');
    expect(failed).toContain('Try again');
    expect(failed).toContain('NEW DEAL');
  });
});
