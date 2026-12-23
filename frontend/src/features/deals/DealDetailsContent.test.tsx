import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { dealStageValues } from '@/api/schema';
import { DealDetailsContent } from '@/features/deals/DealDetailsContent';
import { ApiError } from '@/lib/api/errors';
import { STAGE_LABELS } from '@/lib/labels';
import { deal } from '@/test/fixtures';

type Props = Parameters<typeof DealDetailsContent>[0];
const reload = vi.fn();
const html = (resource: Partial<Props['resource']>, extra: Partial<Props> = {}) =>
  renderToStaticMarkup(
    <DealDetailsContent
      back={<a href="/deals">Back to deals</a>}
      resource={
        { status: 'success', data: null, error: null, reload, ...resource } as Props['resource']
      }
      {...extra}
    />,
  );

const acme = {
  id: 4,
  name: 'Acme Ltd',
  email: 'secret@acme.com',
  phone: '+1 555 0100',
  status: 'ACTIVE' as const,
};

describe('DealDetailsContent', () => {
  it('shows a named skeleton while loading', () => {
    const out = html({ status: 'loading' });
    expect(out).toContain('aria-label="Loading deal"');
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toContain('Try again');
  });

  it('shows the deal: title, stage, client, value, dates', () => {
    const out = html({
      data: deal({
        title: 'Website redesign',
        stage: 'NEGOTIATION',
        value: 3500,
        expectedCloseDate: '2026-12-31',
        createdAt: '2026-12-01T10:00:00Z',
        client: acme,
      }),
    });
    for (const text of [
      'Website redesign',
      '>Negotiation</span>',
      'Acme Ltd',
      '>Active</span>',
      '3,500.00',
      '31 Dec 2026',
      'Created',
      'Last updated',
    ]) {
      expect(out).toContain(text);
    }
  });

  it("does not repeat the client's email or phone", () => {
    const out = html({ data: deal({ client: acme }) });
    expect(out).not.toContain('secret@acme.com');
    expect(out).not.toContain('+1 555 0100');
  });

  it('shows every stage with its label', () => {
    for (const stage of dealStageValues) {
      expect(html({ data: deal({ stage }) })).toContain(`>${STAGE_LABELS[stage]}</span>`);
    }
  });

  it('shows a dash, never null, for a missing value and close date; zero is 0.00', () => {
    const out = html({ data: deal({ value: null, expectedCloseDate: null }) });
    expect(out).not.toMatch(/null|undefined|NaN/);
    expect(out.match(/—/g)).toHaveLength(2);
    expect(html({ data: deal({ value: 0 }) })).toContain('0.00');
  });

  it('wraps the client with clientLink, or shows plain text without it', () => {
    const linked = html(
      { data: deal({ client: acme }) },
      { clientLink: (c, children) => <a href={`/clients/${c.id}`}>{children}</a> },
    );
    expect(linked).toContain('<a href="/clients/4">');
    expect(html({ data: deal({ client: acme }) })).not.toContain('<a href="/clients/');
  });

  it('escapes a hostile title', () => {
    const out = html({ data: deal({ title: '<img src=x onerror=alert(1)>' }) });
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });

  it('shows "Deal not found" with the way back for a 404', () => {
    const out = html({
      status: 'error',
      error: new ApiError({ kind: 'not_found', status: 404, message: 'Deal not found' }),
    });
    expect(out).toContain('Deal not found');
    expect(out).toContain('Back to deals');
    expect(out).not.toContain('Try again');
  });

  it('shows the error and Try again for any other failure', () => {
    const out = html({
      status: 'error',
      error: new ApiError({ kind: 'server', message: 'Server is down' }),
    });
    expect(out).toContain('role="alert"');
    expect(out).toContain('Server is down');
    expect(out).toContain('>Try again</button>');
    expect(out).not.toContain('Deal not found');
  });

  it('keeps the old card, marked busy, while a reload runs', () => {
    const out = html({ status: 'loading', data: deal({ title: 'Kept' }) });
    expect(out).toContain('Kept');
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toContain('Loading deal');
  });
});
