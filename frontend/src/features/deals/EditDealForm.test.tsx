import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { EditDealForm } from '@/features/deals/EditDealForm';

type Props = Parameters<typeof EditDealForm>[0];

const base = (over: Partial<Props> = {}): Props => ({
  values: { title: 'Big deal', value: '100', expectedCloseDate: '2026-12-31' },
  errors: {},
  pending: false,
  checking: false,
  canSave: true,
  notice: null,
  noticeKey: 0,
  fieldRef: () => () => undefined,
  onChange: vi.fn(),
  onBlur: vi.fn(),
  onSubmit: vi.fn(),
  onCancel: vi.fn(),
  onDismissNotice: vi.fn(),
  ...over,
});
const html = (over: Partial<Props> = {}) => renderToStaticMarkup(<EditDealForm {...base(over)} />);
const tag = (markup: string, name: string) =>
  markup.match(new RegExp(`<input[^>]*name="${name}"[^>]*>`))?.[0] ?? '';
const submit = (markup: string) => markup.match(/<button[^>]*type="submit"[^>]*>/)?.[0] ?? '';

describe('EditDealForm', () => {
  it('shows the current values in three fields and no client or stage field', () => {
    const markup = html();
    expect(tag(markup, 'title')).toContain('value="Big deal"');
    expect(tag(markup, 'value')).toContain('value="100"');
    expect(tag(markup, 'expectedCloseDate')).toContain('type="date"');
    expect(markup).not.toMatch(/name="(stage|clientId)"/);
    expect(tag(markup, 'title')).toContain('required');
  });

  it('turns Save off when nothing changed', () => {
    expect(submit(html({ canSave: false }))).toContain('disabled=""');
    expect(submit(html())).not.toContain('disabled=""');
  });

  it('disables everything while saving and says so', () => {
    const markup = html({ pending: true });
    expect(markup).toContain('Saving…');
    expect(tag(markup, 'title')).toContain('disabled');
    expect(submit(markup)).toContain('disabled=""');
    expect(markup).toContain('aria-busy="true"');
  });

  it('disables everything while the deal is read again', () => {
    const markup = html({ checking: true });
    expect(markup).toContain('Checking…');
    expect(tag(markup, 'value')).toContain('disabled');
  });

  it('marks a wrong field and links its message', () => {
    const markup = html({ errors: { value: 'Too many decimals' } });
    expect(tag(markup, 'value')).toContain('aria-invalid="true"');
    expect(tag(markup, 'value')).toContain('edit-deal-value-error');
    expect(markup).toContain('Too many decimals');
    expect(tag(markup, 'title')).not.toContain('aria-invalid="true"');
  });

  it('shows a notice with its tone and escapes hostile text', () => {
    const markup = html({ notice: { tone: 'warning', message: '<img src=x onerror=1>' } });
    expect(markup).not.toContain('<img');
    expect(markup).toContain('&lt;img');
  });
});
