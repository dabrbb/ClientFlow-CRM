import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { RemoveManagerConfirm } from '@/features/clients/RemoveManagerConfirm';

const html = (over: Partial<Parameters<typeof RemoveManagerConfirm>[0]> = {}) =>
  renderToStaticMarkup(
    <RemoveManagerConfirm
      pending={false}
      notice={null}
      noticeKey={0}
      onKeep={vi.fn()}
      onRemove={vi.fn()}
      onDismissNotice={vi.fn()}
      {...over}
    />,
  );
const button = (out: string, label: string) =>
  new RegExp(`<button[^>]*>(?:(?!</button>).)*${label}`, 's').exec(out)?.[0] ?? '';

describe('RemoveManagerConfirm', () => {
  it('has a Keep and a Remove manager button, both on', () => {
    const out = html();
    expect(button(out, 'Remove manager')).not.toContain('disabled=""');
    expect(button(out, 'Keep')).not.toContain('disabled=""');
    expect(out).not.toContain('role="alert"');
  });

  it('locks both buttons and says Removing… while the request runs', () => {
    const out = html({ pending: true });
    expect(out).toContain('Removing…');
    expect(out).not.toContain('>Remove manager<');
    expect(out).toContain('aria-busy="true"');
    expect(button(out, 'Removing…')).toContain('disabled=""');
    expect(button(out, 'Keep')).toContain('disabled=""');
  });

  it('shows what the API refused, as an alert', () => {
    const out = html({ notice: 'This manager still has 2 open tasks on this client.' });
    expect(out).toContain('This manager still has 2 open tasks on this client.');
    expect(out).toContain('role="alert"');
  });

  it('keeps hostile text as text', () => {
    const out = html({ notice: '<img src=x onerror=alert(1)>' });
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });
});
