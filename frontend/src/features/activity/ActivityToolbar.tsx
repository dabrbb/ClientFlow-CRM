import { useState } from 'react';
import { activityResponseDtoActionValues, activityResponseDtoEntityValues } from '@/api/schema';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ACTIVITY_PAGE_DEFAULTS,
  ACTIVITY_PAGE_SIZES,
  hasFilters,
  type ActivityPageParams,
  type ActivityPageSize,
} from '@/features/activity/activity-query';
import type { ActivityAction, ActivityEntity } from '@/lib/api/endpoints/activity';
import type { Colleague } from '@/lib/api/endpoints/users';

const ALL = 'ALL';

const ACTION_LABELS: Record<ActivityAction, string> = {
  CREATE: 'Created',
  UPDATE: 'Updated',
  DELETE: 'Deleted',
  CHANGE_STAGE: 'Stage changed',
  CHANGE_STATUS: 'Status changed',
  ASSIGN: 'Task assigned',
  CLAIM: 'Client claimed',
  ARCHIVE: 'Archived',
  RESTORE: 'Restored',
  ADD_MANAGER: 'Manager added',
  REMOVE_MANAGER: 'Manager removed',
  DISABLE: 'User disabled',
  ENABLE: 'User enabled',
  REVOKE: 'Invitation revoked',
};

const ENTITY_LABELS: Record<ActivityEntity, string> = {
  Client: 'Clients',
  Deal: 'Deals',
  Task: 'Tasks',
  Note: 'Notes',
  User: 'Users',
  Invitation: 'Invitations',
};

// A year being typed passes through valid dates such as 0002-01-01. They stay in the box and are
// not applied, so one date is one request and one step of Back.
const isTyped = (day: string) => day === '' || day >= '2000';

function DayFilter({
  label,
  value,
  onDay,
}: {
  label: string;
  value: string;
  onDay: (day: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  // The URL changed (Back, Clear filters): adopt it while rendering, like SearchBox does.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }
  return (
    <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
      {label}
      <Input
        type="date"
        className="w-36 text-foreground"
        value={draft}
        onChange={(event) => {
          const day = event.target.value;
          setDraft(day);
          if (isTyped(day) && day !== value) onDay(day);
        }}
      />
    </label>
  );
}

export function ActivityToolbar({
  params,
  people,
  onChange,
  onClear,
}: {
  params: ActivityPageParams;
  /** Everyone, by name; null while unknown (the filter then offers only what the URL holds). */
  people: readonly Colleague[] | null;
  onChange: (change: Partial<Omit<ActivityPageParams, 'page'>>) => void;
  onClear: () => void;
}) {
  const { user } = params;
  const known = people ?? [];
  const missing = user !== undefined && !known.some((person) => person.id === user);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={user === undefined ? ALL : String(user)}
        onValueChange={(value) => onChange({ user: value === ALL ? undefined : Number(value) })}
      >
        <SelectTrigger aria-label="Filter by person" className="w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Everyone</SelectItem>
          {missing && <SelectItem value={String(user)}>User #{user}</SelectItem>}
          {known.map((person) => (
            <SelectItem key={person.id} value={String(person.id)}>
              {person.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={params.action ?? ALL}
        onValueChange={(value) =>
          onChange({ action: value === ALL ? undefined : (value as ActivityAction) })
        }
      >
        <SelectTrigger aria-label="Filter by action" className="w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All actions</SelectItem>
          {activityResponseDtoActionValues.map((action) => (
            <SelectItem key={action} value={action}>
              {ACTION_LABELS[action]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={params.entity ?? ALL}
        onValueChange={(value) =>
          onChange({ entity: value === ALL ? undefined : (value as ActivityEntity) })
        }
      >
        <SelectTrigger aria-label="Filter by type of record" className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All records</SelectItem>
          {activityResponseDtoEntityValues.map((entity) => (
            <SelectItem key={entity} value={entity}>
              {ENTITY_LABELS[entity]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <DayFilter label="From" value={params.from} onDay={(from) => onChange({ from })} />
      <DayFilter label="To" value={params.to} onDay={(to) => onChange({ to })} />

      <Select
        value={String(params.limit)}
        onValueChange={(value) => onChange({ limit: Number(value) as ActivityPageSize })}
      >
        <SelectTrigger aria-label="Rows per page" className="w-28">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ACTIVITY_PAGE_SIZES.map((size) => (
            <SelectItem key={size} value={String(size)}>
              {size} / page
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Button
        variant="ghost"
        size="sm"
        disabled={!hasFilters(params) && params.limit === ACTIVITY_PAGE_DEFAULTS.limit}
        onClick={onClear}
      >
        Clear filters
      </Button>
    </div>
  );
}
