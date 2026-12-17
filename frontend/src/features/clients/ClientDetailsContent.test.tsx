import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  ClientCard,
  ClientDetailsContent,
  ClientNotFound,
} from '@/features/clients/ClientDetailsContent';
import { ApiError } from '@/lib/api/errors';
import { client } from '@/test/fixtures';

type Props = Parameters<typeof ClientDetailsContent>[0];
const reload = vi.fn();
const BACK = <a href="/clients">Back to clients</a>;
const html = (resource: Partial<Props['resource']>) =>
  renderToStaticMarkup(
    <ClientDetailsContent
      back={BACK}
      resource={
        { status: 'success', data: null, error: null, reload, ...resource } as Props['resource']
      }
    />,
  );

describe('ClientDetailsContent', () => {
  it('shows a labelled skeleton while nothing has arrived', () => {
    const out = html({ status: 'loading' });
    expect(out).toContain('aria-label="Loading client"');
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toContain('Client not found');
  });

  it('shows every field the API provides and nothing it does not', () => {
    const out = html({
      data: client({
        name: 'Acme Ltd',
        email: 'a@acme.com',
        phone: '+34 600 000 000',
        status: 'ACTIVE',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-05T10:00:00Z',
        userId: 4242,
      }),
    });
    for (const text of ['Acme Ltd', 'a@acme.com', '+34 600 000 000', 'Active', 'Email', 'Phone'])
      expect(out).toContain(text);
    expect(out).toContain('Created');
    expect(out).toContain('Last updated');
    expect(out).toContain('1 Dec 2026');
    // The creator is an id the API gives no name for, and deletedAt is always null here.
    expect(out).not.toContain('4242');
    expect(out).not.toContain('deletedAt');
  });

  it('shows a dash with a hidden text for a missing email and phone, never "null"', () => {
    const out = html({ data: client({ email: null, phone: null }) });
    expect(out).not.toContain('null');
    expect(out.match(/Not provided/g)).toHaveLength(2);
  });

  it('keeps a hostile name as text', () => {
    const out = html({ data: client({ name: '<img src=x onerror=alert(1)>' }) });
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });

  it('shows "Client not found" with the way back for a 404', () => {
    const out = html({
      status: 'error',
      error: new ApiError({ kind: 'not_found', status: 404, message: 'Client not found' }),
    });
    expect(out).toContain('Client not found');
    expect(out).toContain('Back to clients');
    expect(out).not.toContain('Try again');
  });

  it('shows the message and Try again for any other failure', () => {
    for (const kind of ['server', 'network', 'timeout'] as const) {
      const out = html({
        status: 'error',
        error: new ApiError({ kind, message: 'Something broke' }),
      });
      expect(out).toContain('Something broke');
      expect(out).toContain('Try again');
      expect(out).toContain('role="alert"');
      expect(out).not.toContain('Client not found');
    }
  });

  it('keeps the old card while a reload is in flight', () => {
    const out = html({ status: 'loading', data: client({ name: 'Old Name' }) });
    expect(out).toContain('Old Name');
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toContain('Loading client');
  });

  it('draws a loaded client with the card the page gives, and plain by default', () => {
    const out = renderToStaticMarkup(
      <ClientDetailsContent
        back={BACK}
        resource={{ status: 'success', data: client({ name: 'Acme' }), error: null, reload }}
        renderCard={(c) => <p>custom {c.name}</p>}
      />,
    );
    expect(out).toContain('custom Acme');
    expect(out).not.toContain('Last updated');
    expect(html({ data: client({ name: 'Acme' }) })).toContain('Last updated');
  });

  it('puts the card action (Edit) next to the name, and shows the status without a way to change it', () => {
    const out = renderToStaticMarkup(
      <ClientCard client={client({ status: 'ACTIVE' })} action={<button>Edit</button>} />,
    );
    expect(out).toContain('<button>Edit</button>');
    expect(out).toContain('Active');
    expect(out).not.toContain('<select');
    expect(out).not.toContain('<input');
    expect(renderToStaticMarkup(<ClientCard client={client()} />)).not.toContain('<button');
  });

  it('renders the not-found card alone (an id that cannot exist)', () => {
    const out = renderToStaticMarkup(<ClientNotFound back={BACK} />);
    expect(out).toContain('Client not found');
    expect(out).toContain('Back to clients');
  });
});
