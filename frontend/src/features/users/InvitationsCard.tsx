import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { isExpired } from '@/features/users/invite';
import type { Invitation } from '@/lib/api/endpoints/invitations';
import { formatDate } from '@/lib/format';
import { ROLE_LABELS } from '@/lib/labels';
import type { ApiResource } from '@/lib/use-api-resource';

// The invitations nobody has used yet. With none it takes no place on the page.
export function InvitationsCard({
  resource,
  now,
  disabled,
  onRevoke,
}: {
  resource: Pick<ApiResource<Invitation[]>, 'data' | 'error' | 'reload'>;
  now: number;
  /** True while a request runs: every button waits. */
  disabled: boolean;
  onRevoke: (invitation: Invitation) => void;
}) {
  const { data, error, reload } = resource;
  if (!error && !data?.length) return null;

  return (
    <Card>
      <CardContent className="grid gap-4">
        <h3 className="text-base font-medium">Waiting invitations</h3>
        {error ? (
          <div className="flex flex-wrap items-center gap-3" role="alert">
            <p className="text-sm text-destructive">{error.message}</p>
            <Button variant="outline" size="sm" onClick={reload}>
              Try again
            </Button>
          </div>
        ) : (
          <ul className="divide-y" aria-label="Waiting invitations">
            {data?.map((invitation) => (
              <li
                key={invitation.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium [overflow-wrap:anywhere]">{invitation.email}</p>
                  <p className="text-xs [overflow-wrap:anywhere] text-muted-foreground">
                    {ROLE_LABELS[invitation.role]}, invited by {invitation.createdBy.name}.{' '}
                    {isExpired(invitation, now) ? (
                      <span className="font-medium text-destructive">
                        Expired {formatDate(invitation.expiresAt)}: invite again
                      </span>
                    ) : (
                      `Works until ${formatDate(invitation.expiresAt)}`
                    )}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  aria-label={`Revoke the invitation of ${invitation.email}`}
                  onClick={() => onRevoke(invitation)}
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
