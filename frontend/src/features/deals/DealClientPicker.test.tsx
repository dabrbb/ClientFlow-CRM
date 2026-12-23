import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DealClientPicker } from '@/features/deals/DealClientPicker';
import { ApiError } from '@/lib/api/errors';
import { client, clientsPage } from '@/test/fixtures';

type Props = Parameters<typeof DealClientPicker>[0];

const reload = vi.fn();
const page = (names: string[], meta: Parameters<typeof clientsPage>[1] = {}) =>
  clientsPage(
    names.map((name, index) => client({ id: index + 1, name })),
    { limit: 100, ...meta },
  );

const radio = (out: string, id: number) =>
  out.match(new RegExp(`<input[^>]*value="${id}"[^>]*>`))?.[0] ?? '';

const html = (over: Partial<Props> & { data?: ReturnType<typeof page> | null } = {}) => {
  const { data = page(['Acme', 'Beta']), ...rest } = over;
  return renderToStaticMarkup(
    <DealClientPicker
      id="pick"
      clients={{ status: data ? 'success' : 'loading', data, error: null, reload }}
      search=""
      selected={null}
      pending={false}
      isAdmin={false}
      poolLink={<a href="/clients/pool">Client pool</a>}
      onSearch={vi.fn()}
      onSelect={vi.fn()}
      {...rest}
    />,
  );
};

describe('DealClientPicker', () => {
  it('lists the clients as radio buttons and shows a search box', () => {
    const out = html();
    expect(out.match(/type="radio"/g)).toHaveLength(2);
    expect(out).toContain('Acme');
    expect(out).toContain('aria-label="Search clients by name"');
    expect(out).toContain('None chosen yet.');
    expect(out).toContain('overflow-y-auto');
    expect(out).not.toContain('Showing the first');
  });

  it('marks the chosen client and names it, even when it is not in the list', () => {
    const inList = html({ selected: { id: 2, name: 'Beta' } });
    expect(radio(inList, 2)).toContain('checked');
    expect(radio(inList, 1)).not.toContain('checked');
    expect(inList).toContain('Chosen: ');
    const apart = html({ selected: { id: 77, name: 'Elsewhere Inc' }, search: 'ac' });
    expect(apart).toContain('Elsewhere Inc');
    expect(apart).not.toContain('checked=""');
  });

  it('100 of 100 clients is complete; 100 of 101 says the list is cut short', () => {
    const hundred = Array.from({ length: 100 }, (_, i) => `Client ${i}`);
    expect(html({ data: page(hundred) })).not.toContain('Showing the first');
    const cut = html({ data: page(hundred, { total: 101 }) });
    expect(cut).toContain('Showing the first 100 of 101 clients.');
    expect(cut.match(/type="radio"/g)).toHaveLength(100);
  });

  it('the cut-short warning mentions the search while one is active', () => {
    const cut = html({ data: page(['A', 'B'], { total: 150 }), search: 'a' });
    expect(cut).toContain('that match');
  });

  it('shows a named skeleton while the first load runs', () => {
    const out = html({ data: null });
    expect(out).toContain('aria-label="Loading clients"');
    expect(out).not.toContain('type="radio"');
  });

  it('shows the error with Try again when nothing could be loaded', () => {
    const out = renderToStaticMarkup(
      <DealClientPicker
        id="pick"
        clients={{
          status: 'error',
          data: null,
          error: new ApiError({ kind: 'server', message: 'Server is down' }),
          reload,
        }}
        search=""
        selected={null}
        pending={false}
        isAdmin
        poolLink={null}
        onSearch={vi.fn()}
        onSelect={vi.fn()}
      />,
    );
    expect(out).toContain('role="alert"');
    expect(out).toContain('Server is down');
    expect(out).toContain('>Try again</button>');
  });

  it('keeps the old list, dimmed and busy, while a new search loads', () => {
    const out = renderToStaticMarkup(
      <DealClientPicker
        id="pick"
        clients={{ status: 'loading', data: page(['Acme']), error: null, reload }}
        search="ac"
        selected={null}
        pending={false}
        isAdmin
        poolLink={null}
        onSearch={vi.fn()}
        onSelect={vi.fn()}
      />,
    );
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain('opacity-60');
    expect(out).toContain('Acme');
    expect(out).not.toContain('Loading clients');
  });

  it('a manager with no clients at all gets the pool link and no search box', () => {
    const out = html({ data: page([]) });
    expect(out).toContain('You have no clients yet.');
    expect(out).toContain('<a href="/clients/pool">Client pool</a>');
    expect(out).not.toContain('type="search"');
    expect(out).not.toContain('type="radio"');
  });

  it('an admin with no clients is told to create one, with no pool link', () => {
    const out = html({ data: page([]), isAdmin: true });
    expect(out).toContain('There are no clients yet. Create one first.');
    expect(out).not.toContain('Client pool');
  });

  it('a search with no match is a different message, and keeps the search box', () => {
    const out = html({ data: page([]), search: 'zzz' });
    expect(out).toContain('No clients match your search.');
    expect(out).toContain('type="search"');
    expect(out).not.toContain('You have no clients yet');
  });

  it('turns the radios and the search off while a request runs', () => {
    const out = html({ pending: true });
    expect(out.match(/<fieldset[^>]*disabled/g)).toHaveLength(2);
  });

  it('shows what is wrong with the choice', () => {
    expect(html({ error: 'Choose a client.' })).toContain('Choose a client.');
    expect(html()).not.toContain('Choose a client.');
  });

  it('escapes a hostile client name', () => {
    const out = html({ data: page(['<img src=x onerror=alert(1)>']) });
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });
});
