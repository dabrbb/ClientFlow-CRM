import { useEffect, useState } from 'react';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { isBlank } from '@/features/notes/note-form';
import { addNoteNotice, type NoteNotice } from '@/features/notes/note-notice';
import { NoteForm } from '@/features/notes/NoteForm';
import { NotesCard } from '@/features/notes/NotesCard';
import { notesApi } from '@/lib/api/endpoints/notes';
import { useAuth } from '@/lib/auth/use-auth';
import { useApiAction } from '@/lib/use-api-action';
import { useApiResource } from '@/lib/use-api-resource';

// The notes of one deal. Mounted by the page only once the deal has loaded, so nothing is asked
// about a deal that is missing or not visible. After a write (or one whose outcome is unknown) it
// loads the list again, once, and nothing else on the page is touched.
export function NotesSection({
  dealId,
  onDirtyChange,
}: {
  dealId: number;
  /** Whether there is typed text that leaving the page would lose; the page asks before that. */
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { user } = useAuth();
  const notes = useApiResource((signal) => notesApi.list(dealId, signal), dealId);
  const add = useApiAction((content: string) => notesApi.create(dealId, content));
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState<(NoteNotice & { key: number }) | null>(null);

  const dirty = !isBlank(draft);
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  const show = (next: NoteNotice) =>
    setNotice((previous) => ({ ...next, key: (previous?.key ?? 0) + 1 }));

  const onAdd = async () => {
    // `null`: another request is already running (a double click).
    const outcome = await add.run(draft);
    if (outcome === null) return;
    const result = addNoteNotice(outcome);
    if (result.outcome === 'done') setDraft('');
    show(result);
    if (result.refresh) notes.reload();
  };

  return (
    <NotesCard
      resource={notes}
      selfId={user?.id ?? null}
      notice={
        notice && (
          <ActionNotice
            key={notice.key}
            id="notes-notice"
            tone={notice.tone}
            message={notice.message}
            onDismiss={() => setNotice(null)}
          />
        )
      }
      form={
        <NoteForm
          id="new-note"
          label="New note"
          value={draft}
          pending={add.pending}
          submitLabel="Add note"
          pendingLabel="Adding…"
          onChange={setDraft}
          onSubmit={() => void onAdd()}
        />
      }
    />
  );
}
