import { useRef, useState } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ActionNotice } from '@/features/clients/ActionNotice';
import { InvitationsCard } from '@/features/users/InvitationsCard';
import { revokeNotice, type RevokeNotice } from '@/features/users/invite';
import { InviteDialog } from '@/features/users/InviteDialog';
import { accessButtonId, accessNotice } from '@/features/users/user-access';
import { UserAccessDialog } from '@/features/users/UserAccessDialog';
import {
  sortToggle,
  USERS_PAGE_DEFAULTS,
  type UsersPageParams,
} from '@/features/users/users-query';
import { UsersContent } from '@/features/users/UsersContent';
import { UsersToolbar } from '@/features/users/UsersToolbar';
import { invitationsApi, type Invitation } from '@/lib/api/endpoints/invitations';
import { usersApi, type User } from '@/lib/api/endpoints/users';
import { useAuth } from '@/lib/auth/use-auth';
import { useApiAction } from '@/lib/use-api-action';
import { useApiResource } from '@/lib/use-api-resource';

// A route API instead of importing the route: the route file imports this page.
const route = getRouteApi('/app/users');

const NOTICE_ID = 'users-notice';

// ADMIN only: the route wraps it in RequireRole, so a manager never mounts this page and never
// sends its requests. A new person gets an account through an invitation link.
export function UsersPage() {
  const { user } = useAuth();
  const params = route.useSearch();
  const navigate = route.useNavigate();
  const resource = useApiResource((signal) => usersApi.list(signal));

  const invitations = useApiResource((signal) => invitationsApi.list(signal));
  // The moment the page was opened is close enough to tell expired links apart.
  const [now] = useState(() => Date.now());

  const access = useApiAction((person: User) =>
    person.disabledAt ? usersApi.enable(person.id) : usersApi.disable(person.id),
  );
  const revoke = useApiAction((invitation: Invitation) => invitationsApi.revoke(invitation.id));
  const pending = access.pending || revoke.pending;
  const [target, setTarget] = useState<User | null>(null);
  const [notice, setNotice] = useState<(RevokeNotice & { key: number }) | null>(null);
  // Where the focus goes when the dialog closes: set by whatever closes it.
  const focusId = useRef(NOTICE_ID);

  // One read of the lists after an answer, and never a second write.
  const show = (next: RevokeNotice) => {
    setNotice((last) => ({ ...next, key: (last?.key ?? 0) + 1 }));
    if (next.refresh) {
      resource.reload();
      invitations.reload();
    }
  };

  const confirmAccess = async () => {
    if (!target) return;
    const outcome = await access.run(target);
    if (outcome === null) return;
    focusId.current = NOTICE_ID;
    setTarget(null);
    show(accessNotice(outcome, target));
  };

  const onRevoke = async (invitation: Invitation) => {
    const outcome = await revoke.run(invitation);
    if (outcome !== null) show(revokeNotice(outcome, invitation.email));
  };

  // Each change is a history entry: Back undoes it.
  const change = (next: Partial<Omit<UsersPageParams, 'page'>>) =>
    void navigate({ search: (prev) => ({ ...prev, ...next, page: 1 }) });
  const { search, role, limit } = USERS_PAGE_DEFAULTS;
  const onClear = () => change({ search, role, limit });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Users</h2>
          <p className="text-sm text-muted-foreground">Everyone with an account.</p>
        </div>
        <InviteDialog onChanged={invitations.reload} />
      </div>
      {notice && (
        <ActionNotice
          key={notice.key}
          id={NOTICE_ID}
          tone={notice.tone}
          message={notice.message}
          onDismiss={() => setNotice(null)}
        />
      )}
      <InvitationsCard
        resource={invitations}
        now={now}
        disabled={pending}
        onRevoke={(invitation) => void onRevoke(invitation)}
      />
      <UsersToolbar params={params} onChange={change} onClear={onClear} />
      <UsersContent
        resource={resource}
        params={params}
        selfId={user?.id ?? null}
        onSort={(column) => change(sortToggle(params, column))}
        onPage={(page) => void navigate({ search: (prev) => ({ ...prev, page }) })}
        onClear={onClear}
        access={{ pending, onChange: setTarget }}
        activityLink={({ id, name }) => (
          <Link
            to="/activity"
            search={{ user: id }}
            aria-label={`Activity of ${name}`}
            className="rounded-sm text-sm font-medium underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Activity
          </Link>
        )}
      />
      <UserAccessDialog
        user={target}
        pending={access.pending}
        onCancel={() => {
          if (target) focusId.current = accessButtonId(target.id);
          setTarget(null);
        }}
        onConfirm={() => void confirmAccess()}
        focusAfterClose={() => document.getElementById(focusId.current)}
      />
    </div>
  );
}
