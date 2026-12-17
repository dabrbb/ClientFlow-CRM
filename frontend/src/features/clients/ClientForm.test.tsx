import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ClientForm } from '@/features/clients/ClientForm';
import { EMPTY_CLIENT_FORM } from '@/features/clients/client-form';

type Props = Parameters<typeof ClientForm>[0];
const html = (overrides: Partial<Props> = {}) =>
  renderToStaticMarkup(
    <ClientForm
      values={EMPTY_CLIENT_FORM}
      errors={{}}
      pending={false}
      notice={null}
      noticeKey={0}
      fieldRef={() => null}
      onChange={vi.fn()}
      onBlur={vi.fn()}
      onSubmit={vi.fn()}
      onCancel={vi.fn()}
      onDismissNotice={vi.fn()}
      {...overrides}
    />,
  );
const input = (out: string, id: string) =>
  new RegExp('<input [^>]*id="' + id + '"[^>]*>').exec(out)?.[0] ?? '';
const NAME = 'create-client-name';
const EMAIL = 'create-client-email';
const PHONE = 'create-client-phone';

describe('ClientForm', () => {
  it('is a form that the browser does not validate on its own (our messages show instead)', () => {
    expect(html()).toContain('<form noValidate=""');
  });

  it('has three fields, each with a label that points at its input', () => {
    const out = html();
    for (const [id, text] of [
      [NAME, 'Name'],
      [EMAIL, 'Email'],
      [PHONE, 'Phone'],
    ]) {
      expect(out).toContain(`for="${id}"`);
      expect(out).toMatch(new RegExp(`<label [^>]*for="${id}"[^>]*>${text}</label>`));
      expect(input(out, id)).not.toBe('');
    }
  });

  it('name is required (and says so to assistive technology); email and phone are not', () => {
    const out = html();
    expect(input(out, NAME)).toContain('required=""');
    expect(input(out, NAME)).toContain('aria-required="true"');
    expect(input(out, EMAIL)).not.toContain('required');
    expect(input(out, PHONE)).not.toContain('required');
  });

  it('uses the right keyboards: email and tel, and no autofill of other people', () => {
    const out = html();
    expect(input(out, EMAIL)).toContain('type="email"');
    expect(input(out, EMAIL)).toContain('inputMode="email"');
    expect(input(out, PHONE)).toContain('type="tel"');
    expect(input(out, PHONE)).toContain('inputMode="tel"');
    expect(input(out, NAME)).toContain('type="text"');
    expect(input(out, NAME)).toContain('autoComplete="off"');
  });

  it('with no errors: nothing is invalid and each field is described by its hint only', () => {
    const out = html();
    expect(out).not.toContain('aria-invalid="true"');
    expect(out).not.toContain('-error"');
    expect(input(out, NAME)).toContain(`aria-describedby="${NAME}-hint"`);
    expect(out).toContain('Required, 2 to 100 characters.');
    expect(out).toContain('Optional, 5 to 30 characters.');
  });

  it('an error marks the field invalid, is linked to it and shown under it', () => {
    const out = html({ errors: { email: 'Enter a valid email address, like name@example.com.' } });
    expect(input(out, EMAIL)).toContain('aria-invalid="true"');
    expect(input(out, EMAIL)).toContain(`aria-describedby="${EMAIL}-hint ${EMAIL}-error"`);
    expect(out).toContain(
      `<p id="${EMAIL}-error" class="text-sm text-destructive">Enter a valid email address, like name@example.com.</p>`,
    );
    expect(input(out, NAME)).not.toContain('aria-invalid="true"');
    expect(input(out, PHONE)).not.toContain('aria-invalid="true"');
  });

  it('several errors are all shown, each at its own field', () => {
    const out = html({ errors: { name: 'N', email: 'E', phone: 'P' } });
    for (const id of [NAME, EMAIL, PHONE]) {
      expect(input(out, id)).toContain('aria-invalid="true"');
      expect(out).toContain(`id="${id}-error"`);
    }
  });

  it('shows what was typed, escaped', () => {
    const out = html({
      values: { name: '<img src=x onerror=alert(1)>', email: 'a@b.co', phone: '12345' },
    });
    expect(out).not.toContain('<img');
    expect(input(out, EMAIL)).toContain('value="a@b.co"');
    expect(input(out, PHONE)).toContain('value="12345"');
  });

  it('idle: the buttons read Cancel and Create client and are enabled', () => {
    const out = html();
    expect(out).toContain('>Create client</button>');
    expect(out).toContain('>Cancel</button>');
    expect(out).not.toContain('disabled=""');
    expect(out).not.toContain('Creating…');
    expect(out).toContain('aria-busy="false"');
  });

  it('while sending: every field and both buttons are disabled, the submit button says Creating…', () => {
    const out = html({ pending: true });
    expect(out.split('disabled=""').length - 1).toBe(5);
    for (const id of [NAME, EMAIL, PHONE]) expect(input(out, id)).toContain('disabled=""');
    expect(out).toContain('Creating…');
    expect(out).toContain('animate-spin');
    expect(out).not.toContain('>Create client</button>');
    expect(out).toContain('aria-busy="true"');
    expect(out).toMatch(/<button [^>]*type="button"[^>]*disabled=""[^>]*>Cancel<\/button>/);
  });

  it('the submit button is a real submit (Enter in a field sends the form) and Cancel is not', () => {
    const out = html();
    expect(out).toMatch(/<button [^>]*type="submit"[^>]*>Create client<\/button>/);
    expect(out).toMatch(/<button [^>]*type="button"[^>]*>Cancel<\/button>/);
  });

  it('a notice about the request is an alert that can be dismissed', () => {
    const out = html({ notice: 'Only administrators can create clients.' });
    expect(out).toContain('role="alert"');
    expect(out).toContain('Only administrators can create clients.');
    expect(out).toContain('aria-label="Dismiss"');
    expect(html()).not.toContain('role="alert"');
  });

  it('the notice text is escaped', () => {
    expect(html({ notice: '<b>x</b>' })).not.toContain('<b>x</b>');
  });

  it('the form has no way to send a status or a user: three named inputs only', () => {
    const names = [...html().matchAll(/<input [^>]*name="([^"]+)"/g)].map((m) => m[1]);
    expect(names).toEqual(['name', 'email', 'phone']);
  });

  describe('as the edit form', () => {
    const IDS = {
      name: 'edit-client-name',
      email: 'edit-client-email',
      phone: 'edit-client-phone',
    };

    it('uses its own ids, so it never shares them with the new-client form', () => {
      const out = html({ ids: IDS });
      for (const id of Object.values(IDS)) {
        expect(out).toContain(`for="${id}"`);
        expect(input(out, id)).not.toBe('');
      }
      expect(out).not.toContain('create-client-');
      expect(input(html({ ids: IDS, errors: { email: 'Bad' } }), IDS.email)).toContain(
        `aria-describedby="${IDS.email}-hint ${IDS.email}-error"`,
      );
    });

    it('can replace a hint, and the others keep theirs', () => {
      const out = html({ hints: { email: 'Clear it to remove the email.' } });
      expect(out).toContain('Clear it to remove the email.');
      expect(out).toContain('Required, 2 to 100 characters.');
    });

    it('has its own button texts and a submit that is off while nothing changed', () => {
      const idle = html({
        submitLabel: 'Save changes',
        pendingLabel: 'Saving…',
        submitDisabled: true,
      });
      expect(idle).toMatch(/<button[^>]*type="submit"[^>]*disabled=""[^>]*>Save changes<\/button>/);
      const sending = html({ submitLabel: 'Save changes', pendingLabel: 'Saving…', pending: true });
      expect(sending).toContain('Saving…');
      expect(sending).not.toContain('Save changes');
      const ready = html({ submitLabel: 'Save changes' });
      expect(ready).not.toMatch(/<button[^>]*type="submit"[^>]*disabled/);
    });

    it('keeps the new-client texts by default', () => {
      expect(html()).toContain('Create client');
      expect(html({ pending: true })).toContain('Creating…');
    });
  });
});
