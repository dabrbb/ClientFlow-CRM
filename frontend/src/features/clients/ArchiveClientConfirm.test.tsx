import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ArchiveClientConfirm } from '@/features/clients/ArchiveClientConfirm';

const html = (over: Partial<Parameters<typeof ArchiveClientConfirm>[0]> = {}) =>
  renderToStaticMarkup(
    <ArchiveClientConfirm
      pending={false}
      notice={null}
      noticeKey={0}
      onKeep={vi.fn()}
      onArchive={vi.fn()}
      onDismissNotice={vi.fn()}
      {...over}
    />,
  );
const button = (out: string, label: string) =>
  new RegExp(`<button[^>]*>(?:(?!</button>).)*${label}`, 's').exec(out)?.[0] ?? '';

describe('ArchiveClientConfirm', () => {
  it('has Keep and Archive client, both on', () => {
    const out = html();
    expect(button(out, 'Archive client')).not.toContain('disabled=""');
    expect(button(out, 'Keep')).not.toContain('disabled=""');
    expect(out).not.toContain('role="alert"');
  });

  it('locks both buttons and says Archiving… while the request runs', () => {
    const out = html({ pending: true });
    expect(out).toContain('Archiving…');
    expect(out).not.toContain('>Archive client<');
    expect(out).toContain('aria-busy="true"');
    expect(button(out, 'Archiving…')).toContain('disabled=""');
    expect(button(out, 'Keep')).toContain('disabled=""');
  });

  it('shows what the API refused, as an alert', () => {
    const out = html({ notice: 'Only administrators can archive clients.' });
    expect(out).toContain('Only administrators can archive clients.');
    expect(out).toContain('role="alert"');
  });

  it('keeps hostile text as text', () => {
    const out = html({ notice: '<img src=x onerror=alert(1)>' });
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });
});
