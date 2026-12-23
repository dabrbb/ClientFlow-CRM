import {
  validateCreateDeal,
  type CreateDealInput,
  type DealFormErrors,
} from '@/features/deals/deal-form';
import type { DealStage } from '@/lib/api/endpoints/deals';

// The visible state of the new-deal form, as pure functions so each rule can be tested without a
// browser. The rules themselves (what is valid) are deal-form.ts's; this file only decides what to
// show and where to look first.

// The API accepts any stage on creation, but WON and LOST cannot be left again, so a deal is not
// offered to be born closed.
export const CREATE_STAGES: readonly DealStage[] = ['NEW', 'QUALIFICATION', 'NEGOTIATION'];

export type CreateField = 'title' | 'clientId' | 'value' | 'expectedCloseDate' | 'stage';

// The order of the fields on screen: where a refused submit sends the focus first.
export const FIELD_ORDER: readonly CreateField[] = [
  'title',
  'clientId',
  'value',
  'expectedCloseDate',
  'stage',
];

export type TouchedFields = Partial<Record<CreateField, boolean>>;

export const FIELD_IDS: Record<CreateField, string> = {
  title: 'create-deal-title',
  clientId: 'create-deal-client',
  value: 'create-deal-value',
  expectedCloseDate: 'create-deal-date',
  stage: 'create-deal-stage',
};

// What to show under the fields. A wrong value is not shown while the user is still on a field they
// have not left: only after they leave it (blur) or after the first submit attempt. A message the
// API gave about a field stays until that field is edited, and wins over the local one.
export function shownErrors(state: {
  input: CreateDealInput;
  touched: TouchedFields;
  submitted: boolean;
  server: DealFormErrors;
}): DealFormErrors {
  const local = validateCreateDeal(state.input);
  const shown: DealFormErrors = {};
  for (const field of FIELD_ORDER) {
    const message =
      state.server[field] ?? (state.touched[field] || state.submitted ? local[field] : undefined);
    if (message) shown[field] = message;
  }
  return shown;
}

// The field to focus after a refused submit: the first wrong one, in the order of the form.
export function firstErrorField(errors: DealFormErrors): CreateField | null {
  return FIELD_ORDER.find((field) => errors[field] !== undefined) ?? null;
}
