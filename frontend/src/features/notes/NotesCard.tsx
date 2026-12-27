import type { ReactNode } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { deleteButtonId, editButtonId, wasEdited } from '@/features/notes/note-form';
import type { Note } from '@/lib/api/endpoints/notes';
import { getErrorMessage, isApiError } from '@/lib/api/errors';
import { formatDateTime } from '@/lib/format';
import type { ApiResource } from '@/lib/use-api-resource';

export interface NoteActions {
  canChange: (note: Note) => boolean;
  /** True while a note is being edited or a request runs: every button waits. */
  disabled: boolean;
  onEdit: (note: Note) => void;
  onDelete: (note: Note) => void;
}

function NoteItem({
  note,
  self,
  actions,
  editForm,
}: {
  note: Note;
  self: boolean;
  actions: NoteActions;
  /** Shown instead of the text and the buttons while this note is being edited. */
  editForm: ReactNode;
}) {
  const about = `note by ${note.author.name}, ${formatDateTime(note.createdAt)}`;
  return (
    <li className="grid gap-1.5 py-4 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="min-w-0 text-sm font-medium break-words">{note.author.name}</span>
        {self && <span className="text-xs font-medium text-muted-foreground">(You)</span>}
        <span className="text-xs text-muted-foreground">
          {formatDateTime(note.createdAt)}
          {wasEdited(note) && ` · edited ${formatDateTime(note.updatedAt)}`}
        </span>
      </div>
      {editForm ?? (
        <>
          {/* Plain text on purpose: a note is written by users and is never treated as HTML. */}
          <p className="text-sm [overflow-wrap:anywhere] whitespace-pre-wrap">{note.content}</p>
          {actions.canChange(note) && (
            <div className="-ml-2 flex flex-wrap gap-1">
              <Button
                id={editButtonId(note.id)}
                variant="ghost"
                size="sm"
                disabled={actions.disabled}
                aria-label={`Edit ${about}`}
                onClick={() => actions.onEdit(note)}
              >
                <Pencil aria-hidden="true" />
                Edit
              </Button>
              <Button
                id={deleteButtonId(note.id)}
                variant="ghost"
                size="sm"
                disabled={actions.disabled}
                aria-label={`Delete ${about}`}
                onClick={() => actions.onDelete(note)}
              >
                <Trash2 aria-hidden="true" />
                Delete
              </Button>
            </div>
          )}
        </>
      )}
    </li>
  );
}

// The "Notes" section of a deal for one load. Its own request, its own states: a failure here never
// touches the deal card above it. It takes the resource as a prop and holds no hooks.
export function NotesCard({
  resource,
  selfId,
  notice,
  form,
  actions,
  editing,
}: {
  resource: Pick<ApiResource<Note[]>, 'status' | 'data' | 'error' | 'reload'>;
  /** The signed-in user: their notes get a "You" mark. */
  selfId: number | null;
  /** The answer to the last action. */
  notice?: ReactNode;
  /** The "New note" form; not shown when the deal turned out to be unavailable. */
  form: ReactNode;
  actions: NoteActions;
  /** The note being edited and its form; null for none. */
  editing: { id: number; form: ReactNode } | null;
}) {
  const { status, data, error, reload } = resource;
  const unavailable = status === 'error' && isApiError(error) && error.kind === 'not_found';

  let body;
  if (data !== null) {
    body =
      data.length > 0 ? (
        <ul className="divide-y" aria-label="Notes">
          {data.map((note) => (
            <NoteItem
              key={note.id}
              note={note}
              self={note.author.id === selfId}
              actions={actions}
              editForm={editing?.id === note.id ? editing.form : null}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No notes yet.</p>
      );
  } else if (unavailable) {
    body = (
      <p className="text-sm text-muted-foreground" role="alert">
        The notes of this deal are no longer available to you.
      </p>
    );
  } else if (status === 'error') {
    body = (
      <div className="grid gap-3" role="alert">
        <p className="text-sm text-destructive">{getErrorMessage(error)}</p>
        <div>
          <Button variant="outline" size="sm" onClick={reload}>
            Try again
          </Button>
        </div>
      </div>
    );
  } else {
    body = (
      <div role="status" aria-label="Loading notes" className="grid gap-3">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-4 w-4/5" />
      </div>
    );
  }

  return (
    <Card aria-busy={status === 'loading'}>
      <CardContent className="grid gap-4">
        <h3 className="text-base font-medium">Notes</h3>
        {notice}
        {!unavailable && form}
        {body}
      </CardContent>
    </Card>
  );
}
