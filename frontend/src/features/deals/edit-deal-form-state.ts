import {
  validateEditForm,
  type DealFormErrors,
  type DealFormField,
  type DealFormValues,
} from '@/features/deals/deal-form';
import type { Deal } from '@/lib/api/endpoints/deals';

// The visible state of the edit-deal form, as pure functions so each rule can be tested without a
// browser. What is valid is deal-form.ts's; this file decides what to show and where to look first.

type Editable = Pick<Deal, 'title' | 'value' | 'expectedCloseDate'>;

export const EDIT_FIELD_ORDER: readonly DealFormField[] = ['title', 'value', 'expectedCloseDate'];

export type TouchedFields = Partial<Record<DealFormField, boolean>>;

export const EDIT_FIELD_IDS: Record<DealFormField, string> = {
  title: 'edit-deal-title',
  value: 'edit-deal-value',
  expectedCloseDate: 'edit-deal-date',
};

// What to show under the fields. Only fields the user changed are checked (validateEditForm), and a
// wrong value is not shown while the user is still on a field they have not left: only after they
// leave it (blur) or after the first save attempt. A message the API gave about a field stays until
// that field is edited, and wins over the local one.
export function shownEditErrors(state: {
  deal: Editable;
  values: DealFormValues;
  touched: TouchedFields;
  submitted: boolean;
  server: DealFormErrors;
}): DealFormErrors {
  const local = validateEditForm(state.deal, state.values);
  const shown: DealFormErrors = {};
  for (const field of EDIT_FIELD_ORDER) {
    const message =
      state.server[field] ?? (state.touched[field] || state.submitted ? local[field] : undefined);
    if (message) shown[field] = message;
  }
  return shown;
}

// The field to focus after a refused save: the first wrong one, in the order of the form.
export function firstEditErrorField(errors: DealFormErrors): DealFormField | null {
  return EDIT_FIELD_ORDER.find((field) => errors[field] !== undefined) ?? null;
}
