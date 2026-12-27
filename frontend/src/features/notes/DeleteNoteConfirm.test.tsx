import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DeleteNoteConfirm } from '@/features/notes/DeleteNoteConfirm';

const html = (pending = false, notice: string | null = null) =>
  renderToStaticMarkup(
    <DeleteNoteConfirm
      content="Text of the note"
      pending={pending}
      notice={notice}
      noticeKey={0}
      onKeep={vi.fn()}
      onDelete={vi.fn()}
      onDismissNotice={vi.fn()}
    />,
  );

describe('DeleteNoteConfirm', () => {
  it('shows which note it is about and two answers', () => {
    expect(html()).toContain('Text of the note');
    expect(html()).toContain('Delete note');
    expect(html()).toContain('Keep');
  });

  it('both buttons wait while the request runs', () => {
    expect(html(true).match(/disabled=""/g)).toHaveLength(2);
    expect(html(true)).toContain('Deleting…');
  });

  it('shows a refusal', () => {
    expect(html(false, 'Not yours')).toContain('role="alert"');
  });
});
