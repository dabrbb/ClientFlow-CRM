import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DealForm } from '@/features/deals/DealForm';
import { client, clientsPage } from '@/test/fixtures';

type Props = Parameters<typeof DealForm>[0];

const base = (over: Partial<Props> = {}): Props => ({
  values: { title: '', value: '', expectedCloseDate: '' },
  stage: 'NEW',
  errors: {},
  pending: false,
  blocked: false,
  notice: null,
  noticeKey: 0,
  picker: {
    clients: {
      status: 'success',
      data: clientsPage([client({ id: 1, name: 'Acme' })], { limit: 100 }),
      error: null,
      reload: vi.fn(),
    },
    search: '',
    selected: null,
    isAdmin: true,
    poolLink: null,
    onSearch: vi.fn(),
    onSelect: vi.fn(),
  },
  fieldRef: () => () => undefined,
  onChange: vi.fn(),
  onStage: vi.fn(),
  onBlur: vi.fn(),
  onSubmit: vi.fn(),
  onCancel: vi.fn(),
  onDismissNotice: vi.fn(),
  ...over,
});

const input = (out: string, name: string) =>
  out.match(new RegExp(`<input[^>]*name="${name}"[^>]*>`))?.[0] ?? '';

const html = (over: Partial<Props> = {}) => renderToStaticMarkup(<DealForm {...base(over)} />);

describe('DealForm', () => {
  it('shows every field with a label and a hint', () => {
    const out = html();
    for (const text of ['Title', 'Client', 'Value', 'Expected close date', 'Stage']) {
      expect(out).toContain(text);
    }
    expect(out).toContain('Required, 2 to 100 characters.');
    expect(out).toContain('Digits and one dot, up to 2 decimals');
    expect(out).toContain('type="date"');
    expect(out).toContain('inputMode="decimal"');
    expect(out).toContain('>Create deal</button>');
  });

  it('shows a fixed client as text, with nothing to choose or search', () => {
    const out = html({ picker: null, fixedClient: 'Acme <b>' });
    expect(out).toContain('Acme &lt;b&gt;');
    expect(out).not.toContain('type="radio"');
    expect(out).not.toContain('Search clients by name');
    expect(html({ picker: null, errors: { clientId: 'Bad client' } })).toContain('Bad client');
  });

  it('the title is required and the optional fields are not', () => {
    const out = html();
    expect(out.match(/aria-required="true"/g)).toHaveLength(1);
    expect(input(out, 'title')).toContain('required');
    expect(input(out, 'value')).not.toContain('required');
    expect(input(out, 'expectedCloseDate')).not.toContain('required');
  });

  it('shows the typed values', () => {
    const out = html({
      values: { title: 'Big deal', value: '3500.50', expectedCloseDate: '2027-01-31' },
    });
    expect(out).toContain('value="Big deal"');
    expect(out).toContain('value="3500.50"');
    expect(out).toContain('value="2027-01-31"');
  });

  it('links each error to its field: aria-invalid, describedby and the text', () => {
    const out = html({
      errors: { title: 'Enter the deal title.', value: 'Use a dot as the decimal separator.' },
    });
    expect(out.match(/aria-invalid="true"/g)).toHaveLength(2);
    expect(out).toContain('id="create-deal-title-error"');
    expect(out).toContain('aria-describedby="create-deal-title-hint create-deal-title-error"');
    expect(out).toContain('Use a dot as the decimal separator.');
    expect(html()).not.toContain('aria-invalid="true"');
  });

  it('shows the choice error under the client chooser and a stage error under the stage', () => {
    const out = html({ errors: { clientId: 'Choose a client.', stage: 'Choose a stage.' } });
    expect(out).toContain('Choose a client.');
    expect(out).toContain('Choose a stage.');
  });

  it('turns everything off and says "Creating…" while a request runs', () => {
    const out = html({ pending: true });
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain('Creating…');
    for (const name of ['title', 'value', 'expectedCloseDate']) {
      expect(input(out, name)).toContain('disabled');
    }
    expect(out).toMatch(/<button[^>]*disabled[^>]*>Cancel/);
    expect(out).toMatch(/type="submit"[^>]*disabled/);
    expect(out).not.toContain('>Create deal</button>');
  });

  it('the submit button is off when sending is blocked, but the form is not busy', () => {
    const out = html({ blocked: true });
    expect(out).toMatch(/type="submit"[^>]*disabled/);
    expect(out).not.toContain('Creating…');
  });

  it('shows a request-level message as an alert', () => {
    const out = html({ notice: 'This client is no longer available to you.' });
    expect(out).toContain('role="alert"');
    expect(out).toContain('This client is no longer available to you.');
    expect(html()).not.toContain('role="alert"');
  });

  it('is a form that is not validated by the browser, so our messages show', () => {
    expect(html()).toContain('noValidate');
  });

  it('shows a hostile title as text', () => {
    const out = html({ values: { title: '"><img src=x>', value: '', expectedCloseDate: '' } });
    expect(out).not.toContain('<img');
  });
});
