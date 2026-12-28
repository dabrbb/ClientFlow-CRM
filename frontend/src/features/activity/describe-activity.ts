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
  DISABLE: 'disabled',
  ENABLE: 'enabled',
  REVOKE: 'revoked',
};

function label<K extends string>(labels: Record<K, string>, value: unknown): string | undefined {
  return typeof value === 'string' && value in labels ? labels[value as K] : undefined;
}

const FIELD_LABELS: Record<string, string> = {
  expectedCloseDate: 'close date',
  dueDate: 'due date',
  content: 'text',
};

/** How a person the record is about is called; the log itself holds only the id. */
export type NameOf = (userId: number) => string;

const byId: NameOf = (id) => `user #${id}`;

export interface ActivityParts {
  who: string;
  verb: string;
  /** The record, like "client #12", or the name of a person. */
  target: string;
  /** What follows the record, with its leading space, like " to Won"; often ''. */
  tail: string;
  /** The names of the changed fields (UPDATE only); the log keeps no values. */
  fields: string[];
}

// A log record in words, built only from what the record holds (the API stores ids and enum
// values, never names or text). Details that are missing or unexpected are left out.
export function activityParts(activity: Activity, nameOf: NameOf = byId): ActivityParts {
  const { action, entity } = activity;
  const details = activity.details ?? {};
  let tail = '';
  let fields: string[] = [];

  if (action === 'CHANGE_STAGE') {
    const stage = label(STAGE_LABELS, details.stage);
    if (stage) tail = ` to ${stage}`;
  } else if (action === 'CHANGE_STATUS') {
    const status =
      entity === 'Client'
        ? label(CLIENT_STATUS_LABELS, details.status)
        : label(TASK_STATUS_LABELS, details.status);
    if (status) tail = ` to ${status}`;
  } else if (action === 'ASSIGN' && typeof details.assigneeId === 'number') {
    tail = ` to ${nameOf(details.assigneeId)}`;
  } else if (
    (action === 'ADD_MANAGER' || action === 'REMOVE_MANAGER') &&
    typeof details.userId === 'number'
  ) {
    tail = ` (${nameOf(details.userId)})`;
  } else if (action === 'UPDATE' && Array.isArray(details.fields)) {
    fields = details.fields
      .filter((field): field is string => typeof field === 'string')
      .map((field) => FIELD_LABELS[field] ?? field);
  }

  return {
    who: activity.user.name,
    verb: VERBS[action],
    target:
      entity === 'User'
        ? nameOf(activity.entityId)
        : `${entity.toLowerCase()} #${activity.entityId}`,
    tail,
    fields,
  };
}

// The short form of the Dashboard: one line, with no names looked up.
export function describeActivity(activity: Activity): { who: string; what: string } {
  const { who, verb, target, tail } = activityParts(activity);
  return { who, what: `${verb} ${target}${tail}` };
}
