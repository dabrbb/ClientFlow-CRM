import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { acceptProblem, validateAccept } from '@/features/invite/accept-form';
import {
  emailProblem,
  inviteLink,
  inviteProblem,
  opensOnlyHere,
  revokeNotice,
} from '@/features/users/invite';
import { InvitationsCard } from '@/features/users/InvitationsCard';
import { accessCopy, accessNotice } from '@/features/users/user-access';
import type { Invitation } from '@/lib/api/endpoints/invitations';
import { ApiError, type ApiErrorKind } from '@/lib/api/errors';

const failed = (kind: ApiErrorKind, message = 'API text', messages: string[] = []) =>
  new ApiError({ kind, message, messages });
const no = (kind: ApiErrorKind, message?: string) => ({
  ok: false as const,
  error: failed(kind, message),
});
const yes = { ok: true as const, data: undefined };
const UNKNOWN: ApiErrorKind[] = ['network', 'timeout', 'server'];

describe('inviting', () => {
  it('puts the secret after the #, where it is not sent to a server', () => {
    const url = new URL(inviteLink('http://crm.test:8080', 'ab_c-1'));
    expect(url.hash).toBe('#ab_c-1');
    expect(url.pathname + url.search).toBe('/invite');
  });

  it('knows the addresses that open only on this computer', () => {
    expect(['localhost', '127.0.0.1', '192.168.1.5', 'crm.test'].map(opensOnlyHere)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it('checks the email loosely', () => {
    expect(emailProblem(' anna@example.com ')).toBeNull();
    for (const bad of ['', 'anna', 'anna@', 'an na@example.com']) {
      expect(emailProblem(bad)).not.toBeNull();
    }
  });

  it('says what the API refused: the email under the field, the rest above', () => {
    expect(inviteProblem(failed('conflict')).email).toContain('already exists');
    expect(inviteProblem(failed('validation', 'x', ['email must be an email'])).email).toContain(
      'valid email',
    );
    expect(inviteProblem(failed('forbidden'))).toEqual({ email: null, message: 'API text' });
    for (const kind of UNKNOWN) {
      expect(inviteProblem(failed(kind)).message).toContain('safe to try again');
    }
  });
});

describe('revoking, disabling and enabling', () => {
  const active = { name: 'Boris', disabledAt: null };
  const disabled = { name: 'Boris', disabledAt: '2026-12-01T00:00:00.000Z' };

  it('reads the lists again unless the API plainly refused', () => {
    for (const notice of [
      (outcome: typeof yes | ReturnType<typeof no>) => revokeNotice(outcome, 'a@b.co'),
      (outcome: typeof yes | ReturnType<typeof no>) => accessNotice(outcome, active),
    ]) {
      expect(notice(yes)).toMatchObject({ tone: 'success', refresh: true });
      expect(notice(no('not_found'))).toMatchObject({ tone: 'warning', refresh: true });
      expect(notice(no('forbidden'))).toMatchObject({ tone: 'error', refresh: false });
      for (const kind of UNKNOWN) {
        const unknown = notice(no(kind));
        expect(unknown).toMatchObject({ tone: 'warning', refresh: true });
        expect(unknown.message).toContain('Could not confirm');
        expect(unknown.message).not.toContain('API text');
      }
    }
  });

  it('names what was done, by the state the person was in', () => {
    expect(accessNotice(yes, active).message).toBe('Boris was disabled.');
    expect(accessNotice(yes, disabled).message).toBe('Boris was enabled.');
    expect(accessCopy(active).confirm).toBe('Disable');
    expect(accessCopy(disabled).confirm).toBe('Enable');
    expect(accessNotice(no('conflict', 'This user is already disabled'), active).message).toBe(
      'This user is already disabled. The list was refreshed.',
    );
  });
});

describe('InvitationsCard', () => {
  const invitation: Invitation = {
    id: 4,
    email: 'anna@example.com',
    role: 'MANAGER',
    expiresAt: '2026-12-10T12:00:00.000Z',
    createdAt: '2026-12-03T12:00:00.000Z',
    createdBy: { id: 1, name: 'Root' },
  };
  const html = (data: Invitation[] | null, now: string, error: ApiError | null = null) =>
    renderToStaticMarkup(
      <InvitationsCard
        resource={{ data, error, reload: vi.fn() }}
        now={Date.parse(now)}
        disabled={false}
        onRevoke={vi.fn()}
      />,
    );

  it('takes no place without invitations or before they are loaded', () => {
    expect(html([], '2026-12-04')).toBe('');
    expect(html(null, '2026-12-04')).toBe('');
  });

  it('tells a working link from an expired one, to the moment', () => {
    expect(html([invitation], '2026-12-10T11:59:59.999Z')).toContain('Works until');
    expect(html([invitation], '2026-12-10T12:00:00.000Z')).toContain('Expired');
  });

  it('shows a failure instead of hiding it', () => {
    expect(html(null, '2026-12-04', failed('server', 'Broken'))).toContain('Broken');
  });
});

describe('accepting', () => {
  it('has the limits of the API', () => {
    const problems = (name: string, password: string) =>
      Object.keys(validateAccept({ name, password }));
    expect(problems('An', '123456')).toEqual([]);
    expect(problems('x'.repeat(50), 'x'.repeat(32))).toEqual([]);
    expect(problems(' A ', '12345')).toEqual(['name', 'password']);
    expect(problems('x'.repeat(51), 'x'.repeat(33))).toEqual(['name', 'password']);
  });

  it('turns each answer into what the person can do next', () => {
    expect(acceptProblem(failed('not_found'))).toEqual({ kind: 'gone', message: 'API text' });
    expect(acceptProblem(failed('conflict'))).toMatchObject({ kind: 'message', signIn: true });
    expect(acceptProblem(failed('client_error'))).toEqual({
      kind: 'message',
      message: 'API text',
      signIn: false,
    });
    expect(
      acceptProblem(failed('validation', 'x', ['password must be longer', 'name must be longer'])),
    ).toEqual({
      kind: 'fields',
      errors: { name: 'Name must be longer', password: 'Password must be longer' },
    });
    for (const kind of UNKNOWN) {
      expect(acceptProblem(failed(kind))).toMatchObject({ kind: 'message', signIn: true });
    }
  });
});
