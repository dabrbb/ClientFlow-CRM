import type { ApiError } from '@/lib/api/errors';
import type { CreateDealBody, Deal, DealStage, UpdateDealBody } from '@/lib/api/endpoints/deals';

// The deal forms without React: what the user typed, what is wrong with it, and what is sent. The
// limits mirror the API (CreateDealDto, UpdateDealDto); the API stays the judge, so a value this
// file lets through can still be refused there and is then shown from its answer (fieldErrorsFromApi).
// The stage is not a field of the edit form: it changes on its own (see toStageBody).

export type DealFormField = 'title' | 'value' | 'expectedCloseDate';
export type DealFormValues = Record<DealFormField, string>;
export type DealFormErrors = Partial<Record<DealFormField | 'stage' | 'clientId', string>>;

export const EMPTY_DEAL_FORM: DealFormValues = { title: '', value: '', expectedCloseDate: '' };

export const TITLE_LIMITS = { min: 2, max: 100 } as const;
// The largest id the API's integer columns hold.
const MAX_ID = 2_147_483_647;
// The largest whole part of an amount: 13 digits, so the largest amount is 9,999,999,999,999.99.
// A JavaScript number keeps 15 significant digits exactly, and every amount up to this one
// (13 + 2 digits, 999,999,999,999,999 cents, well inside the safe-integer range) goes through
// Number and back to the same two decimals. With 14 whole digits some amounts already come back
// different (checked), and 15 digits can round 999999999999999.99 up to a quadrillion.
const MAX_WHOLE_PART = 9_999_999_999_999;

export const DEAL_STAGES: readonly DealStage[] = [
  'NEW',
  'QUALIFICATION',
  'NEGOTIATION',
  'WON',
  'LOST',
];

// WON and LOST are final: a deal in either cannot move to another stage (the API answers 409).
export const isFinalStage = (stage: DealStage): boolean => stage === 'WON' || stage === 'LOST';

// The same rule as the API: staying is always fine, leaving a final stage never is.
export const canChangeStage = (from: DealStage, to: DealStage): boolean =>
  from === to || !isFinalStage(from);

const AMOUNT = /^(\d+)(?:\.(\d{1,2}))?$/;

// The typed amount as a number: a plain positive number with at most two decimals ("3500",
// "3500.5", "0.99"). A comma, spaces inside, an exponent, a sign and ".5" are refused, so what is
// read is exactly what was typed. Blank means "no amount" (null). Anything else is `undefined`.
export function parseValue(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const match = AMOUNT.exec(trimmed);
  if (!match || Number(match[1]) > MAX_WHOLE_PART) return undefined;
  const value = Number(trimmed);
  return value > 0 ? value : undefined;
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

// Strictly YYYY-MM-DD and a real calendar day (no 2026-02-30, no year 0000), like the API.
export function isRealDate(text: string): boolean {
  const match = DATE_ONLY.exec(text);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1) return false;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

// Lengths count UTF-16 units, like the API's validator (an emoji is 2), so both sides agree.
function titleError(title: string): string | undefined {
  const text = title.trim();
  if (text.length === 0) return 'Enter the deal title.';
  if (text.length < TITLE_LIMITS.min) {
    return `The title must be at least ${TITLE_LIMITS.min} characters.`;
  }
  if (text.length > TITLE_LIMITS.max) {
    return `The title must be at most ${TITLE_LIMITS.max} characters.`;
  }
  return undefined;
}

function valueError(text: string): string | undefined {
  if (parseValue(text) !== undefined) return undefined;
  const trimmed = text.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    if (Number(trimmed.replace(/\..*$/, '')) > MAX_WHOLE_PART) return 'The amount is too large.';
    if (/^\d+\.\d{3,}$/.test(trimmed)) return 'Use at most 2 decimal places.';
    return 'The amount must be greater than zero.';
  }
  if (trimmed.includes(',')) return 'Use a dot as the decimal separator, like 3500.50.';
  return 'Enter the amount as a positive number, like 3500 or 3500.50.';
}

function dateError(text: string): string | undefined {
  const trimmed = text.trim();
  if (trimmed === '' || isRealDate(trimmed)) return undefined;
  return 'Enter a real date as YYYY-MM-DD.';
}

const FIELD_CHECKS: Record<DealFormField, (text: string) => string | undefined> = {
  title: titleError,
  value: valueError,
  expectedCloseDate: dateError,
};

const FIELD_ORDER: readonly DealFormField[] = ['title', 'value', 'expectedCloseDate'];

export function validateDealForm(values: DealFormValues): DealFormErrors {
  const errors: DealFormErrors = {};
  for (const field of FIELD_ORDER) {
    const message = FIELD_CHECKS[field](values[field]);
    if (message) errors[field] = message;
  }
  return errors;
}

export interface CreateDealInput {
  values: DealFormValues;
  stage: DealStage;
  /** The chosen client, or null while none is chosen. */
  clientId: number | null;
}

export function validateCreateDeal(input: CreateDealInput): DealFormErrors {
  const errors = validateDealForm(input.values);
  if (!DEAL_STAGES.includes(input.stage)) errors.stage = 'Choose a stage.';
  const id = input.clientId;
  if (id === null || !Number.isSafeInteger(id) || id < 1 || id > MAX_ID) {
    errors.clientId = 'Choose a client.';
  }
  return errors;
}

export const isValidCreateDeal = (input: CreateDealInput): boolean =>
  Object.keys(validateCreateDeal(input)).length === 0;

// The POST body: the title trimmed, the stage and client as chosen, and a blank amount or date left
// out altogether (the API reads a missing key as "none" and refuses ""). It refuses invalid input
// instead of dropping a bad field quietly: validate first.
export function toCreateBody(input: CreateDealInput): CreateDealBody {
  if (!isValidCreateDeal(input) || input.clientId === null) {
    throw new Error('The deal form is not valid.');
  }
  const body: CreateDealBody = {
    title: input.values.title.trim(),
    stage: input.stage,
    clientId: input.clientId,
  };
  const value = parseValue(input.values.value);
  if (value !== null && value !== undefined) body.value = value;
  const date = input.values.expectedCloseDate.trim();
  if (date) body.expectedCloseDate = date;
  return body;
}

// ----- editing -----

type Editable = Pick<Deal, 'title' | 'value' | 'expectedCloseDate'>;

// A missing amount or close date (null) is an empty input, never the word "null".
export function valuesFromDeal(deal: Editable): DealFormValues {
  return {
    title: deal.title,
    value: deal.value === null ? '' : String(deal.value),
    expectedCloseDate: deal.expectedCloseDate ?? '',
  };
}

// What a typed value means for the API. An amount that cannot be read stays as the typed text, so
// it never equals the stored number and counts as a change (and is then reported by validation).
function meaning(field: DealFormField, text: string): string | number | null {
  const trimmed = text.trim();
  if (field === 'title') return trimmed;
  if (field === 'value')
    return parseValue(text) === undefined ? trimmed : (parseValue(text) ?? null);
  return trimmed || null;
}

// A field changed only if the input differs from what it started with AND what it would send
// differs from what is stored. So a value kept as it came and a change of spaces alone (or "3500"
// for a stored 3500.0) are "unchanged".
export function changedFields(deal: Editable, values: DealFormValues): DealFormField[] {
  const initial = valuesFromDeal(deal);
  return FIELD_ORDER.filter(
    (field) => values[field] !== initial[field] && meaning(field, values[field]) !== deal[field],
  );
}

// The explicit "is there anything to save": false means no request at all, never an empty PATCH.
export const hasChanges = (deal: Editable, values: DealFormValues): boolean =>
  changedFields(deal, values).length > 0;

// Only the fields the user changed are checked: a value stored before this form existed must not
// stop them from saving something else.
export function validateEditForm(deal: Editable, values: DealFormValues): DealFormErrors {
  const all = validateDealForm(values);
  const errors: DealFormErrors = {};
  for (const field of changedFields(deal, values)) {
    const message = all[field];
    if (message) errors[field] = message;
  }
  return errors;
}

// The PATCH body: the changed fields only. A cleared amount or date is `null` (clear it); a field
// that did not change is not in the object at all (leave it alone). The stage is never here. It
// refuses invalid input and an unchanged form (no empty PATCH): check hasChanges and validate first.
export function toUpdateBody(deal: Editable, values: DealFormValues): UpdateDealBody {
  const changed = changedFields(deal, values);
  if (changed.length === 0) throw new Error('There is nothing to update.');
  if (Object.keys(validateEditForm(deal, values)).length > 0) {
    throw new Error('The deal form is not valid.');
  }
  const body: UpdateDealBody = {};
  for (const field of changed) {
    if (field === 'title') body.title = values.title.trim();
    else if (field === 'value') body.value = parseValue(values.value) ?? null;
    else body.expectedCloseDate = values.expectedCloseDate.trim() || null;
  }
  return body;
}

// The PATCH body that moves the deal to another stage, and nothing else: the stage changes on its
// own, so a refused move (409) cannot lose the other edits.
export function toStageBody(stage: DealStage): UpdateDealBody {
  if (!DEAL_STAGES.includes(stage)) throw new Error('Unknown stage.');
  return { stage };
}

// ----- answers of the API -----

export interface ApiFormErrors {
  /** One message per field the API named. */
  fields: DealFormErrors;
  /** Everything else the API said about the request. */
  general: string[];
}

const API_FIELDS = ['title', 'value', 'stage', 'expectedCloseDate', 'clientId'] as const;

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// The messages class-validator gives for these fields, in the form's own words. Anything else
// keeps the API's text (capitalized), so a new rule on the server still shows up.
function friendlyMessage(line: string): string {
  const length = /^title must be (longer|shorter) than or equal to ([0-9]+) characters$/.exec(line);
  if (length) {
    return `The title must be ${length[1] === 'longer' ? 'at least' : 'at most'} ${length[2]} characters.`;
  }
  switch (line) {
    case 'title must be a string':
      return 'Enter the deal title.';
    case 'value must be a positive number':
      return 'The amount must be greater than zero.';
    case 'value must be a number conforming to the specified constraints':
      return 'Use a positive amount with at most 2 decimal places.';
    case 'stage must be one of the following values: NEW, QUALIFICATION, NEGOTIATION, WON, LOST':
      return 'Choose a stage.';
    case 'expectedCloseDate must be a date in YYYY-MM-DD format':
    case 'expectedCloseDate must be a real calendar date':
      return 'Enter a real date as YYYY-MM-DD.';
    case 'clientId must be an integer number':
    case 'clientId must be a positive number':
      return 'Choose a client.';
    default:
      return capitalize(line);
  }
}

// The API's validation answer is a list like "title must be longer than or equal to 2 characters":
// each line that starts with a field name goes to that field (the first one wins), the rest is
// general. Any other kind of error has nothing to say about fields.
export function fieldErrorsFromApi(error: ApiError): ApiFormErrors {
  const result: ApiFormErrors = { fields: {}, general: [] };
  if (error.kind !== 'validation') return result;

  const lines = error.messages.length > 0 ? error.messages : [error.message];
  for (const line of lines) {
    const field = API_FIELDS.find((name) => line.startsWith(`${name} `));
    if (field) result.fields[field] ??= friendlyMessage(line);
    else result.general.push(capitalize(line));
  }
  return result;
}

// A network failure, a timeout and a 5xx do not say whether the deal was created or changed: a
// proxy can answer 502/503/504, or the connection can drop, after the server has committed.
// Everything else (400, 403, 404, 409, ...) is an answer from the API and means nothing was saved.
export function isUnknownOutcome(error: ApiError): boolean {
  return error.kind === 'network' || error.kind === 'timeout' || error.kind === 'server';
}
