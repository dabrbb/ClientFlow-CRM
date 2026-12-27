import { useEffect, useRef, useState } from 'react';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { ConfirmDiscardDialog } from '@/features/clients/ConfirmDiscardDialog';
import { DeleteNoteDialog } from '@/features/notes/DeleteNoteDialog';
import {
  canChangeNote,
  deleteButtonId,
  editButtonId,
  hasNewText,
  isBlank,
} from '@/features/notes/note-form';
import {
  addNoteNotice,
  deleteNoteNotice,
  editNoteNotice,
  type NoteNotice,
} from '@/features/notes/note-notice';
import { NoteForm } from '@/features/notes/NoteForm';
import { NotesCard } from '@/features/notes/NotesCard';
import { notesApi, type Note } from '@/lib/api/endpoints/notes';
import { useAuth } from '@/lib/auth/use-auth';
import { useApiAction } from '@/lib/use-api-action';
import { useApiResource } from '@/lib/use-api-resource';

const NOTICE_ID = 'notes-notice';

type KeyedNotice = NoteNotice & { key: number };

const nextNotice = (next: NoteNotice) => (previous: KeyedNotice | null) => ({
  ...next,
  key: (previous?.key ?? 0) + 1,
});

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
  const save = useApiAction((note: { id: number; text: string }) =>
    notesApi.update(note.id, note.text),
  );
  const remove = useApiAction((id: number) => notesApi.remove(id));
  // What the last add, save or delete said; one slot above the list.
  const [notice, setNotice] = useState<KeyedNotice | null>(null);
  // `stale`: a save failed, so the list may no longer show what the server has.
  const [edit, setEdit] = useState<{ id: number; text: string; stale: boolean } | null>(null);
  // Why the last save failed; shown in the edit form, which stays open.
  const [editNotice, setEditNotice] = useState<KeyedNotice | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [target, setTarget] = useState<Note | null>(null);
  const [refusal, setRefusal] = useState<KeyedNotice | null>(null);
  const focusAfterDelete = useRef<string | null>(null);

  // The note being edited as the list knows it; gone if a refresh no longer has it.
  const edited = edit && notes.data?.find((note) => note.id === edit.id);
  const editDirty = Boolean(edit && edited && hasNewText(edited, edit.text));
  const dirty = !isBlank(draft) || editDirty;
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  const show = (next: NoteNotice) => setNotice(nextNotice(next));

  const onAdd = async () => {
    // `null`: another request is already running (a double click).
    const outcome = await add.run(draft);
    if (outcome === null) return;
    const result = addNoteNotice(outcome);
    if (result.outcome === 'done') setDraft('');
    show(result);
    if (result.refresh) notes.reload();
  };

  const leaveEditing = () => {
    if (!edit) return;
    const { id, stale } = edit;
    setEdit(null);
    setEditNotice(null);
    setConfirmCancel(false);
    if (stale) notes.reload();
    // The form is gone: put focus back where editing began, after the dialog (if any) let go of it.
    setTimeout(() => document.getElementById(editButtonId(id))?.focus(), 0);
  };

  const onSave = async () => {
    if (!edit) return;
    const outcome = await save.run(edit);
    if (outcome === null) return;
    const result = editNoteNotice(outcome);
    if (result.outcome !== 'done') {
      setEditNotice(nextNotice(result));
      setEdit({ ...edit, stale: true });
      return;
    }
    setEdit(null);
    setEditNotice(null);
    show(result);
    notes.reload();
  };

  const onDelete = async () => {
    if (!target) return;
    const outcome = await remove.run(target.id);
    if (outcome === null) return;
    const result = deleteNoteNotice(outcome);
    if (result.outcome === 'rejected') {
      setRefusal(nextNotice(result));
      return;
    }
    focusAfterDelete.current = NOTICE_ID;
    setTarget(null);
    setRefusal(null);
    show(result);
    notes.reload();
  };

  return (
    <>
      <NotesCard
        resource={notes}
        selfId={user?.id ?? null}
        notice={
          notice && (
            <ActionNotice
              key={notice.key}
              id={NOTICE_ID}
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
        actions={{
          canChange: (note) => canChangeNote(note, user),
          disabled: Boolean(edited) || add.pending || remove.pending || notes.status === 'loading',
          onEdit: (note) => {
            setNotice(null);
            setEdit({ id: note.id, text: note.content, stale: false });
          },
          onDelete: (note) => {
            setNotice(null);
            setTarget(note);
          },
        }}
        editing={
          edit && {
            id: edit.id,
            form: (
              <NoteForm
                id="edit-note"
                label="Edit note"
                value={edit.text}
                pending={save.pending}
                submitLabel="Save"
                pendingLabel="Saving…"
                submitDisabled={!editDirty}
                autoFocus
                notice={
                  editNotice && (
                    <ActionNotice
                      key={editNotice.key}
                      tone={editNotice.tone}
                      message={editNotice.message}
                      onDismiss={() => setEditNotice(null)}
                    />
                  )
                }
                onChange={(text) => setEdit({ ...edit, text })}
                onSubmit={() => void onSave()}
                onCancel={() => (editDirty ? setConfirmCancel(true) : leaveEditing())}
              />
            ),
          }
        }
      />
      <ConfirmDiscardDialog
        open={confirmCancel}
        title="Discard your changes?"
        description="The changes you made to this note have not been saved."
        keepLabel="Keep editing"
        discardLabel="Discard changes"
        onKeep={() => setConfirmCancel(false)}
        onDiscard={leaveEditing}
      />
      <DeleteNoteDialog
        note={target}
        pending={remove.pending}
        notice={refusal?.message ?? null}
        noticeKey={refusal?.key ?? 0}
        onKeep={() => {
          focusAfterDelete.current = target && deleteButtonId(target.id);
          setTarget(null);
          setRefusal(null);
        }}
        onDelete={() => void onDelete()}
        onDismissNotice={() => setRefusal(null)}
        focusAfterClose={() =>
          focusAfterDelete.current ? document.getElementById(focusAfterDelete.current) : null
        }
      />
    </>
  );
}
