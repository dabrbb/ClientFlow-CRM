import { activityResponseDtoActionValues, activityResponseDtoEntityValues } from '@/api/schema';
import { oneOf, pageFromUrl, toText, toWholeNumber } from '@/features/clients/clients-query';
import { isRealDate } from '@/features/deals/deal-form';
import type { ActivityAction, ActivityEntity, ActivityQuery } from '@/lib/api/endpoints/activity';

export const ACTIVITY_PAGE_SIZES = [20, 50, 100] as const;
export type ActivityPageSize = (typeof ACTIVITY_PAGE_SIZES)[number];

// The largest id the API accepts; a bigger one would be a 400.
const MAX_ID = 2_147_483_647;

// The state of the Activity page, as it lives in the URL. All of it is a question to the API.
export interface ActivityPageParams {
  page: number;
  limit: ActivityPageSize;
  user: number | undefined;
  action: ActivityAction | undefined;
  entity: ActivityEntity | undefined;
  /** The first and the last day to show (YYYY-MM-DD, UTC), both included; '' for no limit. */
  from: string;
  to: string;
}

export const ACTIVITY_PAGE_DEFAULTS: ActivityPageParams = {
  page: 1,
  limit: 20,
  user: undefined,
  action: undefined,
  entity: undefined,
  from: '',
  to: '',
};

const dayFromUrl = (raw: unknown): string => {
  const text = toText(raw);
  return isRealDate(text) ? text : '';
};

// Turns whatever the URL holds into a complete, valid page state. It always returns every key (the
// router merges the raw search with this result) and never lets a value through that would be a 400.
export function validateActivitySearch(search: Record<string, unknown>): ActivityPageParams {
  const limit = toWholeNumber(search.limit);
  const user = toWholeNumber(search.user);
  return {
    page: pageFromUrl(search.page),
    limit: ACTIVITY_PAGE_SIZES.find((size) => size === limit) ?? ACTIVITY_PAGE_DEFAULTS.limit,
    user: user !== undefined && user >= 1 && user <= MAX_ID ? user : undefined,
    action: oneOf(search.action, activityResponseDtoActionValues),
    entity: oneOf(search.entity, activityResponseDtoEntityValues),
    from: dayFromUrl(search.from),
    to: dayFromUrl(search.to),
  };
}

// The day after, as the API's exclusive end; undefined past the last day it can read.
export function dayAfter(day: string): string | undefined {
  const next = new Date(new Date(`${day}T00:00:00.000Z`).getTime() + 24 * 60 * 60 * 1000);
  const text = next.toISOString().slice(0, 10);
  return isRealDate(text) ? text : undefined;
}

export function toActivityQuery(params: ActivityPageParams): ActivityQuery {
  const query: ActivityQuery = { page: params.page, limit: params.limit };
  if (params.user !== undefined) query.userId = params.user;
  if (params.action) query.action = params.action;
  if (params.entity) query.entity = params.entity;
  if (params.from) query.createdAfter = params.from;
  const end = params.to && dayAfter(params.to);
  if (end) query.createdBefore = end;
  return query;
}

export const hasFilters = (params: ActivityPageParams): boolean =>
  params.user !== undefined ||
  params.action !== undefined ||
  params.entity !== undefined ||
  params.from !== '' ||
  params.to !== '';
