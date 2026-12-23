import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DealsToolbar, type DealsToolbarProps } from '@/features/deals/DealsToolbar';

const html = (overrides: Partial<DealsToolbarProps> = {}) =>
  renderToStaticMarkup(
    <DealsToolbar
      params={{
        search: '',
        stage: undefined,
        client: undefined,
        sort: 'createdAt',
        order: 'desc',
        limit: 10,
      }}
      clients={[]}
      canClear={false}
      onSearch={vi.fn()}
      onStage={vi.fn()}
      onClient={vi.fn()}
      onSort={vi.fn()}
      onLimit={vi.fn()}
      onClear={vi.fn()}
      {...overrides}
    />,
  );

describe('DealsToolbar', () => {
  it('shows the search from the URL in the input', () => {
    const out = html({
      params: {
        search: 'Zoë & Co',
        stage: undefined,
        client: undefined,
        sort: 'createdAt',
        order: 'desc',
        limit: 10,
      },
    });
    expect(out).toContain('value="Zoë &amp; Co"');
    expect(out).toContain('aria-label="Search deals"');
  });

  // The selected texts of the Selects are only rendered in a browser (Radix fills them in on the
  // client); the browser check covers them.
  it('has a stage, a client, a sort and a page-size select, all labelled', () => {
    const out = html();
    for (const label of ['Filter by stage', 'Filter by client', 'Sort deals', 'Rows per page']) {
      expect(out).toContain(`aria-label="${label}"`);
    }
    expect(out.match(/role="combobox"/g)).toHaveLength(4);
  });

  it('Clear filters is disabled when there is nothing to clear and enabled otherwise', () => {
    expect(html({ canClear: false })).toMatch(/<button[^>]*disabled=""[^>]*>Clear filters/);
    expect(html({ canClear: true })).not.toMatch(/<button[^>]*disabled=""[^>]*>Clear filters/);
  });
});
