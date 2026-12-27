import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { NotesCard } from '@/features/notes/NotesCard';
import { ApiError } from '@/lib/api/errors';
import { note } from '@/test/fixtures';

type Props = Parameters<typeof NotesCard>[0];
const html = (resource: Partial<Props['resource']>, props: Partial<Props> = {}) =>
  renderToStaticMarkup(
    <NotesCard
      resource={{ status: 'success', data: null, error: null, reload: vi.fn(), ...resource }}
      selfId={1}
      form={<i>FORM</i>}
      actions={{ canChange: () => false, disabled: false, onEdit: vi.fn(), onDelete: vi.fn() }}
      editing={null}
      {...props}
    />,
  );
const other = { id: 2, name: 'Boris', email: 'boris@example.com', role: 'MANAGER' as const };

describe('NotesCard', () => {
  it('shows the author, the text and a mark on my own notes, but no email', () => {
    const out = html({ data: [note({ id: 2, author: other }), note()] });
    expect(out).toContain('Boris');
    expect(out).toContain('Called the client');
    expect(out.match(/\(You\)/g)).toHaveLength(1);
    expect(out).not.toContain('@example.com');
  });

  it('keeps the order of the API and the line breaks', () => {
    const out = html({
      data: [note({ id: 2, content: 'newer\nline' }), note({ content: 'older' })],
    });
    expect(out.indexOf('newer')).toBeLessThan(out.indexOf('older'));
    expect(out).toContain('newer\nline');
    expect(out).toContain('whitespace-pre-wrap');
  });

  it('shows HTML in a note as text', () => {
    const out = html({ data: [note({ content: '<img src=x onerror=alert(1)>' })] });
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });

  it('marks only a changed note as edited', () => {
    expect(html({ data: [note()] })).not.toContain('edited');
    expect(html({ data: [note({ updatedAt: '2026-12-02T00:00:00.000Z' })] })).toContain('edited');
  });

  it('offers Edit and Delete only on the notes I may change', () => {
    const actions = {
      canChange: (n: { id: number }) => n.id === 1,
      disabled: false,
      onEdit: vi.fn(),
      onDelete: vi.fn(),
    };
    const data = [note({ id: 2, author: other }), note()];
    const out = html({ data }, { actions });
    expect(out).toContain('id="edit-note-1"');
    expect(out).toContain('id="delete-note-1"');
    expect(out).toContain('aria-label="Delete note by Ann,');
    expect(out).not.toContain('-note-2"');
    expect(html({ data }, { actions: { ...actions, disabled: true } })).toMatch(
      /<button [^>]*id="edit-note-1"[^>]*disabled=""|<button [^>]*disabled=""[^>]*id="edit-note-1"/,
    );
  });

  it('shows the edit form instead of the text of that note only', () => {
    const data = [note({ id: 2, content: 'second' }), note()];
    const out = html({ data }, { editing: { id: 2, form: <b>EDITING</b> } });
    expect(out).toContain('EDITING');
    expect(out).not.toContain('second');
    expect(out).toContain('Called the client');
  });

  it('empty, loading and failed', () => {
    expect(html({ data: [] })).toContain('No notes yet.');
    expect(html({ status: 'loading' })).toContain('aria-label="Loading notes"');
    const failed = html({
      status: 'error',
      error: new ApiError({ kind: 'server', message: 'Broken' }),
    });
    expect(failed).toContain('Broken');
    expect(failed).toContain('Try again');
    expect(failed).toContain('FORM');
  });

  it('keeps the old notes on screen during a reload', () => {
    const out = html({ status: 'loading', data: [note()] });
    expect(out).toContain('Called the client');
    expect(out).toContain('aria-busy="true"');
  });

  it('a deal that is no longer visible: a neutral text and no form', () => {
    const out = html({
      status: 'error',
      error: new ApiError({ kind: 'not_found', message: 'Deal not found' }),
    });
    expect(out).toContain('no longer available to you');
    expect(out).not.toContain('FORM');
    expect(out).not.toContain('Try again');
  });
});
