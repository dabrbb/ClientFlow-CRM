import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ClientsToolbar, type ClientsToolbarProps } from '@/features/clients/ClientsToolbar';

const html = (overrides: Partial<ClientsToolbarProps> = {}) =>
  renderToStaticMarkup(
    <ClientsToolbar
      params={{ search: '', status: undefined, limit: 10 }}
      canClear={false}
      onSearch={vi.fn()}
      onStatus={vi.fn()}
      onLimit={vi.fn()}
      onClear={vi.fn()}
      {...overrides}
    />,
  );

describe('ClientsToolbar', () => {
  it('shows the search from the URL in the input', () => {
    const out = html({ params: { search: 'Zoë & Co', status: undefined, limit: 10 } });
    expect(out).toContain('value="Zoë &amp; Co"');
    expect(out).toContain('aria-label="Search clients"');
  });

  // The selected texts of the two Selects are only rendered in a browser (Radix fills them in on
  // the client); the browser check covers them.
  it('has a status filter and a page-size select, both labelled', () => {
    const out = html({ params: { search: '', status: 'LOST', limit: 50 } });
    expect(out).toContain('aria-label="Filter by status"');
    expect(out).toContain('aria-label="Rows per page"');
    expect(out.match(/role="combobox"/g)).toHaveLength(2);
  });

  it('Clear filters is disabled when there is nothing to clear and enabled otherwise', () => {
    expect(html({ canClear: false })).toMatch(/<button[^>]*disabled=""[^>]*>Clear filters/);
    expect(html({ canClear: true })).not.toMatch(/<button[^>]*disabled=""[^>]*>Clear filters/);
  });

  it('has no manager filter', () => {
    expect(html().toLowerCase()).not.toContain('manager');
  });
});
