import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { NoteForm } from '@/features/notes/NoteForm';

type Props = Parameters<typeof NoteForm>[0];
const html = (props: Partial<Props> = {}) =>
  renderToStaticMarkup(
    <NoteForm
      id="n"
      label="New note"
      value=""
      pending={false}
      submitLabel="Add note"
      pendingLabel="Adding…"
      onChange={vi.fn()}
      onSubmit={vi.fn()}
      {...props}
    />,
  );
const submit = (out: string) => /<button [^>]*type="submit"[^>]*>/.exec(out)?.[0] ?? '';
const off = (out: string) => submit(out).includes('disabled=""');

describe('NoteForm', () => {
  it('has a labelled field and no Cancel unless asked', () => {
    expect(html()).toContain('for="n"');
    expect(html()).not.toContain('Cancel');
    expect(html({ onCancel: vi.fn() })).toContain('Cancel');
  });

  it('the button needs a text within the limit', () => {
    expect(off(html())).toBe(true);
    expect(off(html({ value: '  \n ' }))).toBe(true);
    expect(off(html({ value: 'Hello' }))).toBe(false);
    expect(off(html({ value: 'Hello', submitDisabled: true }))).toBe(true);
  });

  it('a too long text is explained and tied to the field', () => {
    const out = html({ value: 'x'.repeat(5001) });
    expect(off(out)).toBe(true);
    expect(out).toContain('aria-invalid="true"');
    expect(out).toContain('aria-describedby="n-error"');
    expect(out).toContain('id="n-error"');
    expect(out).toContain('5001 / 5000');
  });

  it('everything is off while sending', () => {
    const out = html({ value: 'Hello', pending: true, onCancel: vi.fn() });
    expect(out.match(/disabled=""/g)).toHaveLength(3);
    expect(out).toContain('Adding…');
  });
});
