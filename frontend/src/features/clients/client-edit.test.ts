import { describe, expect, it } from 'vitest';
import {
  changedFields,
  hasChanges as hasChangesWith,
  toUpdateBody as toUpdateBodyWith,
  validateEditForm,
  valuesFromClient,
} from '@/features/clients/client-edit';
import { client } from '@/test/fixtures';

const full = client({ name: 'Acme Ltd', email: 'a@acme.com', phone: '+34 600 000 000' });
const bare = client({ name: 'Acme Ltd', email: null, phone: null });
const edit = (
  c: ReturnType<typeof client>,
  patch: Partial<ReturnType<typeof valuesFromClient>>,
) => ({
  ...valuesFromClient(c),
  ...patch,
});

type Args = Parameters<typeof changedFields>;
type TestClient = ReturnType<typeof client>;
// The cases about the typed fields leave the status as it is.
const hasChanges = (c: TestClient, values: Args[1]) => hasChangesWith(c, values, c.status);
const toUpdateBody = (c: TestClient, values: Args[1]) => toUpdateBodyWith(c, values, c.status);

describe('valuesFromClient', () => {
  it('fills the form from the client', () => {
    expect(valuesFromClient(full)).toEqual({
      name: 'Acme Ltd',
      email: 'a@acme.com',
      phone: '+34 600 000 000',
    });
  });

  it('shows null as an empty field, never as the word "null"', () => {
    expect(valuesFromClient(bare)).toEqual({ name: 'Acme Ltd', email: '', phone: '' });
  });
});

describe('changedFields and toUpdateBody: nothing changed', () => {
  it('sends nothing for an untouched form, with or without email and phone', () => {
    for (const c of [full, bare]) {
      expect(changedFields(c, valuesFromClient(c))).toEqual([]);
      expect(toUpdateBody(c, valuesFromClient(c))).toEqual({});
      expect(hasChanges(c, valuesFromClient(c))).toBe(false);
    }
  });

  it('never turns an empty email or phone of a client who has none into null', () => {
    expect(toUpdateBody(bare, edit(bare, { name: 'Acme Inc' }))).toEqual({ name: 'Acme Inc' });
    expect(Object.keys(toUpdateBody(bare, edit(bare, { name: 'Acme Inc' })))).toEqual(['name']);
  });

  it('treats a change of spaces alone as no change', () => {
    expect(changedFields(full, edit(full, { name: '  Acme Ltd  ' }))).toEqual([]);
    expect(changedFields(full, edit(full, { email: ' a@acme.com ' }))).toEqual([]);
    expect(changedFields(bare, edit(bare, { email: '   ', phone: ' ' }))).toEqual([]);
  });

  it('typing and deleting again is no change', () => {
    expect(hasChanges(full, edit(full, { phone: '+34 600 000 000' }))).toBe(false);
  });

  it('leaves a value stored with spaces alone when the user did not touch it', () => {
    const padded = client({ name: ' Padded Ltd ', email: null, phone: null });
    expect(toUpdateBody(padded, valuesFromClient(padded))).toEqual({});
    expect(toUpdateBody(padded, edit(padded, { name: ' Padded Ltd ' }))).toEqual({});
    // Changing it is a real change, and is sent trimmed.
    expect(toUpdateBody(padded, edit(padded, { name: 'Padded Ltd' }))).toEqual({
      name: 'Padded Ltd',
    });
  });
});

describe('toUpdateBody: only what changed', () => {
  it('sends the name alone when only the name changed', () => {
    expect(toUpdateBody(full, edit(full, { name: 'New Name' }))).toEqual({ name: 'New Name' });
  });

  it('sends the email alone, and the phone alone', () => {
    expect(toUpdateBody(full, edit(full, { email: 'b@acme.com' }))).toEqual({
      email: 'b@acme.com',
    });
    expect(toUpdateBody(full, edit(full, { phone: '12345' }))).toEqual({ phone: '12345' });
  });

  it('sends several changed fields and none of the others', () => {
    const body = toUpdateBody(full, edit(full, { name: 'N N', phone: '99999' }));
    expect(body).toEqual({ name: 'N N', phone: '99999' });
    expect('email' in body).toBe(false);
  });

  it('trims what it sends', () => {
    expect(
      toUpdateBody(bare, edit(bare, { name: '  Bob  ', email: ' b@b.co ', phone: ' 12345 ' })),
    ).toEqual({ name: 'Bob', email: 'b@b.co', phone: '12345' });
  });

  it('sends null for a cleared email or phone, which is not the same as leaving it out', () => {
    expect(toUpdateBody(full, edit(full, { email: '' }))).toEqual({ email: null });
    expect(toUpdateBody(full, edit(full, { phone: '   ' }))).toEqual({ phone: null });
    const both = toUpdateBody(full, edit(full, { email: '', phone: '' }));
    expect(both).toEqual({ email: null, phone: null });
    expect(JSON.stringify(both)).toBe('{"email":null,"phone":null}');
    expect(JSON.stringify(toUpdateBody(full, edit(full, { name: 'X Y' })))).toBe('{"name":"X Y"}');
  });

  it('never sends an unchanged status or any other key', () => {
    const body = toUpdateBody(
      client({ status: 'LOST' }),
      edit(client({ status: 'LOST' }), { name: 'Other' }),
    );
    expect(Object.keys(body)).toEqual(['name']);
  });

  it('does not change its input', () => {
    const values = edit(full, { email: '' });
    const copy = { ...values };
    toUpdateBody(full, values);
    expect(values).toEqual(copy);
  });
});

describe('the status', () => {
  const lead = client({ status: 'LEAD', email: null });

  it('is a change on its own, and is sent alone', () => {
    expect(hasChangesWith(lead, valuesFromClient(lead), 'ACTIVE')).toBe(true);
    expect(toUpdateBodyWith(lead, valuesFromClient(lead), 'ACTIVE')).toEqual({ status: 'ACTIVE' });
  });

  it('chosen and put back is no change', () => {
    expect(hasChangesWith(lead, valuesFromClient(lead), 'LEAD')).toBe(false);
    expect(toUpdateBodyWith(lead, valuesFromClient(lead), 'LEAD')).toEqual({});
  });

  it('goes together with the changed fields', () => {
    expect(toUpdateBodyWith(lead, edit(lead, { name: 'Other' }), 'LOST')).toEqual({
      name: 'Other',
      status: 'LOST',
    });
  });
});

describe('validateEditForm', () => {
  it('is clean for an untouched form', () => {
    expect(validateEditForm(full, valuesFromClient(full))).toEqual({});
  });

  it('checks the name when it changed: empty, too short, too long', () => {
    expect(validateEditForm(full, edit(full, { name: '' })).name).toMatch(/Enter the client name/);
    expect(validateEditForm(full, edit(full, { name: 'A' })).name).toMatch(/at least 2/);
    expect(validateEditForm(full, edit(full, { name: 'x'.repeat(101) })).name).toMatch(
      /at most 100/,
    );
    expect(validateEditForm(full, edit(full, { name: 'x'.repeat(100) }))).toEqual({});
  });

  it('checks a changed email and phone, and lets a cleared one through', () => {
    expect(validateEditForm(full, edit(full, { email: 'nope' })).email).toMatch(/valid email/);
    expect(validateEditForm(full, edit(full, { phone: '123' })).phone).toMatch(/at least 5/);
    expect(validateEditForm(full, edit(full, { phone: '1'.repeat(31) })).phone).toMatch(
      /at most 30/,
    );
    expect(validateEditForm(full, edit(full, { email: '', phone: '' }))).toEqual({});
  });

  it('does not judge a stored value the user did not touch', () => {
    const legacy = client({ name: 'Legacy', email: 'broken-email', phone: '123' });
    expect(validateEditForm(legacy, valuesFromClient(legacy))).toEqual({});
    expect(validateEditForm(legacy, edit(legacy, { name: 'Legacy 2' }))).toEqual({});
    expect(toUpdateBody(legacy, edit(legacy, { name: 'Legacy 2' }))).toEqual({ name: 'Legacy 2' });
  });
});
