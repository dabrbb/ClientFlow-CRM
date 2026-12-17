import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ClientArchived } from '@/features/clients/ClientArchived';

const html = (name = 'Acme Ltd') =>
  renderToStaticMarkup(
    <ClientArchived
      name={name}
      back={<a href="/clients">Back to clients</a>}
      archive={<a href="/clients/archived">View archive</a>}
    />,
  );

describe('ClientArchived', () => {
  it('says the client was archived, hidden and not deleted', () => {
    const out = html();
    expect(out).toContain('Client archived');
    expect(out).toContain('Acme Ltd was archived.');
    expect(out).toContain('hidden from everyone');
    expect(out).toContain('Nothing was deleted');
  });

  it('offers both ways on, and takes focus as a status', () => {
    const out = html();
    expect(out).toContain('href="/clients"');
    expect(out).toContain('Back to clients');
    expect(out).toContain('href="/clients/archived"');
    expect(out).toContain('View archive');
    expect(out).toContain('role="status"');
    expect(out).toContain('tabindex="-1"');
  });

  it('keeps a hostile name as text', () => {
    const out = html('<img src=x onerror=alert(1)>');
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });
});
