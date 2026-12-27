import type { components } from '@/api/types';
import { CLIENT_STATUS_LABELS, STAGE_LABELS, TASK_STATUS_LABELS } from '@/lib/labels';

type Activity = components['schemas']['ActivityResponseDto'];

const VERBS: Record<Activity['action'], string> = {
  CREATE: 'created',
  UPDATE: 'updated',
  DELETE: 'deleted',
  CHANGE_STAGE: 'moved',
  CHANGE_STATUS: 'changed the status of',
  ASSIGN: 'assigned',
  CLAIM: 'claimed',
  ARCHIVE: 'archived',
  RESTORE: 'restored',
  ADD_MANAGER: 'added a manager to',
  REMOVE_MANAGER: 'removed a manager from',
};

function label<K extends string>(labels: Record<K, string>, value: unknown): string | undefined {
  return typeof value === 'string' && value in labels ? labels[value as K] : undefined;
}

// One line per log record, built only from what the record holds (the API stores ids and enum
// values, never names or text). Details that are missing or unexpected are left out.
export function describeActivity(activity: Activity): { who: string; what: string } {
  const target = `${activity.entity.toLowerCase()} #${activity.entityId}`;
  let what = `${VERBS[activity.action]} ${target}`;
  const details = activity.details ?? {};

  if (activity.action === 'CHANGE_STAGE') {
    const stage = label(STAGE_LABELS, details.stage);
    if (stage) what += ` to ${stage}`;
  } else if (activity.action === 'CHANGE_STATUS') {
    const status =
      activity.entity === 'Client'
        ? label(CLIENT_STATUS_LABELS, details.status)
        : label(TASK_STATUS_LABELS, details.status);
    if (status) what += ` to ${status}`;
  } else if (activity.action === 'ASSIGN' && typeof details.assigneeId === 'number') {
    what += ` to user #${details.assigneeId}`;
  } else if (
    (activity.action === 'ADD_MANAGER' || activity.action === 'REMOVE_MANAGER') &&
    typeof details.userId === 'number'
  ) {
    what += ` (user #${details.userId})`;
  }

  return { who: activity.user.name, what };
}
