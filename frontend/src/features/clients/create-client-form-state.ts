import {
  validateClientForm,
  type ClientFormErrors,
  type ClientFormField,
  type ClientFormValues,
} from '@/features/clients/client-form';

// The visible state of the create-client form, as pure functions so each rule can be tested
// without a browser.

export const FIELD_ORDER: readonly ClientFormField[] = ['name', 'email', 'phone'];

export type TouchedFields = Partial<Record<ClientFormField, boolean>>;

// What to show under the fields. A wrong value is not shown while the user is still on a field
// they have not left: only after they leave it (blur) or after the first submit attempt. A message
// the API gave about a field stays until that field is edited, and wins over the local one.
export function shownErrors(input: {
  values: ClientFormValues;
  touched: TouchedFields;
  submitted: boolean;
  server: ClientFormErrors;
  /** Check only these fields locally (the edit form: fields the user did not change are left alone). */
  only?: readonly ClientFormField[];
}): ClientFormErrors {
  const local = validateClientForm(input.values);
  const shown: ClientFormErrors = {};
  for (const field of FIELD_ORDER) {
    const message =
      input.server[field] ??
      ((input.touched[field] || input.submitted) && (!input.only || input.only.includes(field))
        ? local[field]
        : undefined);
    if (message) shown[field] = message;
  }
  return shown;
}

// The field to focus after a refused submit: the first wrong one, in the order of the form.
export function firstErrorField(errors: ClientFormErrors): ClientFormField | null {
  return FIELD_ORDER.find((field) => errors[field] !== undefined) ?? null;
}

export const FIELD_IDS: Record<ClientFormField, string> = {
  name: 'create-client-name',
  email: 'create-client-email',
  phone: 'create-client-phone',
};

export const errorId = (field: ClientFormField) => `${FIELD_IDS[field]}-error`;
export const hintId = (field: ClientFormField) => `${FIELD_IDS[field]}-hint`;
