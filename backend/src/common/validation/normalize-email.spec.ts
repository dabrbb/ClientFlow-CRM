import { ValidationPipe } from '@nestjs/common';
import { LoginDto } from 'src/auth/dto/login.dto';
import { CreateInvitationDto } from 'src/invitations/dto/create-invitation.dto';
import { normalizeEmail } from './normalize-email';

describe('normalizeEmail', () => {
  it.each([
    ['Anna@Example.COM', 'anna@example.com'],
    ['anna@example.com', 'anna@example.com'],
    ['ANNA+Work.1@EXAMPLE.co.uk', 'anna+work.1@example.co.uk'],
    ['ИВАН@Example.com', 'иван@example.com'],
    ['', ''],
  ])('turns %j into %j', (email, normalized) => {
    expect(normalizeEmail(email)).toBe(normalized);
  });

  it('changes only the case: spaces and everything else stay', () => {
    expect(normalizeEmail(' Anna@Example.com\n')).toBe(' anna@example.com\n');
  });

  it('gives the same result when applied twice', () => {
    // "İ" becomes two characters, which must not change again.
    for (const email of ['Anna@Example.com', 'İ@Example.com', 'ΑΣ@Example.com']) {
      expect(normalizeEmail(normalizeEmail(email))).toBe(normalizeEmail(email));
    }
  });
});

describe.each([
  ['CreateInvitationDto', CreateInvitationDto, { role: 'MANAGER' }],
  ['LoginDto', LoginDto, { password: 'Secret123' }],
])('%s email', (_name, metatype, rest) => {
  // Same options as the global pipe in main.ts.
  const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true });
  const parse = async (email: unknown): Promise<unknown> =>
    pipe.transform({ ...rest, email }, { type: 'body', metatype });

  it('is put in lower case, and the other fields keep theirs', async () => {
    await expect(parse('Anna@Example.COM')).resolves.toEqual({
      ...rest,
      email: 'anna@example.com',
    });
  });

  it.each([' anna@example.com', 'anna@example.com ', 'Anna@Example.com\n', '\tanna@example.com'])(
    'rejects %j: spaces are not trimmed',
    async (email) => {
      await expect(parse(email)).rejects.toMatchObject({ response: { statusCode: 400 } });
    },
  );

  it.each([undefined, null, 5, true, ['Anna@Example.com'], {}, '', 'ANNA'])(
    'rejects %j with a 400, not a 500',
    async (email) => {
      await expect(parse(email)).rejects.toMatchObject({
        response: { statusCode: 400, message: ['email must be an email'] },
      });
    },
  );
});
