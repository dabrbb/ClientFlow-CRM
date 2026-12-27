import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ClientStatusField } from '@/features/clients/ClientStatusField';

const html = (disabled = false) =>
  renderToStaticMarkup(<ClientStatusField value="LEAD" disabled={disabled} onChange={vi.fn()} />);
const trigger = (out: string) => /<button [^>]*id="edit-client-status"[^>]*>/.exec(out)?.[0] ?? '';

// Radix renders the chosen value and the list only in a browser, so those are not checked here.
describe('ClientStatusField', () => {
  it('has a label and a hint tied to the control', () => {
    const out = html();
    expect(out).toMatch(/<label [^>]*for="edit-client-status"[^>]*>Status<\/label>/);
    expect(trigger(out)).toContain('aria-describedby="edit-client-status-hint"');
    expect(out).toContain('id="edit-client-status-hint"');
  });

  it('is off while the form is being saved', () => {
    expect(trigger(html())).not.toContain('disabled=""');
    expect(trigger(html(true))).toContain('disabled=""');
  });
});
