import {
  validateClientForm,
  type ClientFormErrors,
  type ClientFormField,
  type ClientFormValues,
} from '@/features/clients/client-form';
import type { Client, ClientStatus, UpdateClientBody } from '@/lib/api/endpoints/clients';

// The edit-client form without React: what the fields start with, which of them really changed,
// what is wrong, and the PATCH body. The rule that matters: opening the form and saving it without
// a change must send nothing, and a field the user did not touch must never be sent or cleared.

type Editable = Pick<Client, 'name' | 'email' | 'phone' | 'status'>;

const FIELD_ORDER: readonly ClientFormField[] = ['name', 'email', 'phone'];

// A missing email or phone (null) is an empty input, never the word "null".
export function valuesFromClient(client: Editable): ClientFormValues {
  return { name: client.name, email: client.email ?? '', phone: client.phone ?? '' };
}

// What a typed value means for the API: trimmed, and a blank email or phone means "no value".
function meaning(field: ClientFormField, value: string): string | null {
  const trimmed = value.trim();
  return field === 'name' ? trimmed : trimmed || null;
}

// A text field changed only if the input differs from what it started with AND what it would send
// differs from what is stored. So a value kept as it came (even one the API stored with spaces
// around it) and a change of spaces alone are both "unchanged".
export function changedFields(client: Editable, values: ClientFormValues): ClientFormField[] {
  const initial = valuesFromClient(client);
  return FIELD_ORDER.filter(
    (field) => values[field] !== initial[field] && meaning(field, values[field]) !== client[field],
  );
}

// The status is kept apart from the typed fields: it is chosen from a list, so there is nothing to
// trim, validate or show an error under.
export const hasChanges = (
  client: Editable,
  values: ClientFormValues,
  status: ClientStatus,
): boolean => changedFields(client, values).length > 0 || status !== client.status;

// Only the fields the user changed are checked: a value stored before this form existed must not
// stop them from saving something else. The API stays the judge of the rest.
export function validateEditForm(client: Editable, values: ClientFormValues): ClientFormErrors {
  const changed = changedFields(client, values);
  const all = validateClientForm(values);
  const errors: ClientFormErrors = {};
  for (const field of changed) {
    const message = all[field];
    if (message) errors[field] = message;
  }
  return errors;
}

// The PATCH body: the changed fields only. A cleared email or phone is `null` (clear it); a key of
// a field that did not change is not in the object at all (leave it alone).
export function toUpdateBody(
  client: Editable,
  values: ClientFormValues,
  status: ClientStatus,
): UpdateClientBody {
  const body: UpdateClientBody = {};
  for (const field of changedFields(client, values)) {
    if (field === 'name') body.name = values.name.trim();
    else body[field] = meaning(field, values[field]);
  }
  if (status !== client.status) body.status = status;
  return body;
}
