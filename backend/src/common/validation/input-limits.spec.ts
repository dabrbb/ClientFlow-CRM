import { Type, ValidationPipe } from '@nestjs/common';
import { GetActivityQueryDto } from 'src/activity/dto/get-activity-query.dto';
import { LoginDto } from 'src/auth/dto/login.dto';
import { AcceptInvitationDto } from 'src/auth/dto/accept-invitation.dto';
import { CreateInvitationDto } from 'src/invitations/dto/create-invitation.dto';
import { AddManagerDto } from 'src/clients/dto/add-manager.dto';
import { CreateClientDto } from 'src/clients/dto/create-client.dto';
import { GetClientsQueryDto } from 'src/clients/dto/get-clients-query.dto';
import { GetPoolQueryDto } from 'src/clients/dto/get-pool-query.dto';
import { UpdateClientDto } from 'src/clients/dto/update-client.dto';
import { CreateDealDto } from 'src/deals/dto/create-deal.dto';
import { UpdateDealDto } from 'src/deals/dto/update-deal.dto';
import { NoteContentDto } from 'src/notes/dto/note-content.dto';
import { CreateTaskDto } from 'src/tasks/dto/create-task.dto';
import { UpdateTaskDto } from 'src/tasks/dto/update-task.dto';

// Values the database cannot take (an integer above int4, the NUL character, broken Unicode, a moment
// after the year 9999) must be a 400 from the DTO, on every field. documented-routes.spec.ts fails when a new field is left without the rule.

// Same options as the global pipe in main.ts.
const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true });

type Fields = Record<string, unknown>;

const parse = async (metatype: Type, body: Fields): Promise<unknown> =>
  pipe.transform(body, { type: 'body', metatype });

const messagesFor = async (metatype: Type, body: Fields): Promise<unknown> => {
  try {
    await parse(metatype, body);
  } catch (error) {
    return (error as { response: { message: unknown } }).response.message;
  }
  return 'accepted';
};

const TASK = { title: 'Call', assigneeId: 2 };
const DEAL = { title: 'Deal', clientId: 5 };
const PERSON = { token: 'link', name: 'Anna', password: 'secret123' };

describe('ids and pages', () => {
  // Query values arrive as text, body values as numbers.
  const query: [string, Type, string][] = [
    ['GetClientsQueryDto', GetClientsQueryDto, 'page'],
    ['GetPoolQueryDto', GetPoolQueryDto, 'page'],
    ['GetActivityQueryDto', GetActivityQueryDto, 'page'],
    ['GetClientsQueryDto', GetClientsQueryDto, 'managerId'],
    ['GetActivityQueryDto', GetActivityQueryDto, 'entityId'],
    ['GetActivityQueryDto', GetActivityQueryDto, 'userId'],
  ];
  const body: [string, Type, string, Fields][] = [
    ['AddManagerDto', AddManagerDto, 'userId', {}],
    ['CreateDealDto', CreateDealDto, 'clientId', DEAL],
    ['CreateTaskDto', CreateTaskDto, 'assigneeId', TASK],
    ['CreateTaskDto', CreateTaskDto, 'dealId', TASK],
    ['UpdateTaskDto', UpdateTaskDto, 'assigneeId', {}],
  ];

  describe.each(query)('%s (query)', (_name, dto, field) => {
    it.each([
      ['1', 1],
      ['2147483647', 2147483647],
    ])(`${field} accepts %s`, async (value, parsed) => {
      await expect(parse(dto, { [field]: value })).resolves.toHaveProperty(field, parsed);
    });

    it.each(['2147483648', '3000000000', '1000000000000000000', '1e300', 'Infinity'])(
      `${field} rejects %s as too large`,
      async (value) => {
        expect(await messagesFor(dto, { [field]: value })).toContain(
          `${field} must not be greater than 2147483647`,
        );
      },
    );

    it.each(['0', '-1', '1.5', 'abc', ''])(`${field} still rejects "%s"`, async (value) => {
      expect(await messagesFor(dto, { [field]: value })).not.toBe('accepted');
    });
  });

  describe.each(body)('%s (body)', (_name, dto, field, rest) => {
    it.each([1, 2147483647])(`${field} accepts %s`, async (value) => {
      await expect(parse(dto, { ...rest, [field]: value })).resolves.toHaveProperty(field, value);
    });

    it.each([2147483648, 3000000000, 1e300])(`${field} rejects %s as too large`, async (value) => {
      expect(await messagesFor(dto, { ...rest, [field]: value })).toEqual([
        `${field} must not be greater than 2147483647`,
      ]);
    });

    it.each([0, -1, 1.5, '5', null])(`${field} still rejects %j`, async (value) => {
      expect(await messagesFor(dto, { ...rest, [field]: value })).not.toBe('accepted');
    });
  });
});

describe('text the database cannot hold', () => {
  const fields: [string, Type, string, Fields][] = [
    ['AcceptInvitationDto', AcceptInvitationDto, 'name', PERSON],
    ['CreateClientDto', CreateClientDto, 'name', {}],
    ['CreateClientDto', CreateClientDto, 'phone', { name: 'Acme' }],
    ['UpdateClientDto', UpdateClientDto, 'name', {}],
    ['UpdateClientDto', UpdateClientDto, 'phone', {}],
    ['GetClientsQueryDto', GetClientsQueryDto, 'search', {}],
    ['CreateDealDto', CreateDealDto, 'title', DEAL],
    ['UpdateDealDto', UpdateDealDto, 'title', {}],
    ['CreateTaskDto', CreateTaskDto, 'title', TASK],
    ['CreateTaskDto', CreateTaskDto, 'description', TASK],
    ['UpdateTaskDto', UpdateTaskDto, 'title', {}],
    ['UpdateTaskDto', UpdateTaskDto, 'description', {}],
    ['NoteContentDto', NoteContentDto, 'content', {}],
  ];

  describe.each(fields)('%s', (_name, dto, field, rest) => {
    it.each(['\0abcdef', 'abc\0def', 'abcdef\0', '\0\0\0\0\0\0'])(
      `${field} rejects %j`,
      async (value) => {
        expect(await messagesFor(dto, { ...rest, [field]: value })).toEqual([
          `${field} must not contain the NUL character`,
        ]);
      },
    );

    // Half of a surrogate pair: the first half, the second one, and the two in the wrong order.
    it.each(['abc\ud800def', 'abcdef\udc00', 'abc\ude00\ud83ddef'])(
      `${field} rejects the broken Unicode in %j`,
      async (value) => {
        expect(await messagesFor(dto, { ...rest, [field]: value })).toEqual([
          `${field} must not contain broken Unicode characters`,
        ]);
      },
    );

    // The escaped text \u0000 is six ordinary characters, not the NUL character.
    it.each(['Привет, мир', 'smile 😀 ok', '👩‍👩‍👧 𝒜 é', 'line one\nline two\ttab', 'a \\u0000 b'])(
      `${field} keeps %j unchanged`,
      async (value) => {
        await expect(parse(dto, { ...rest, [field]: value })).resolves.toHaveProperty(field, value);
      },
    );

    it(`${field} says nothing about characters for a value that is not a string`, async () => {
      const messages = await messagesFor(dto, { ...rest, [field]: 5 });

      expect(messages).toContain(`${field} must be a string`);
      expect(JSON.stringify(messages)).not.toContain('must not contain');
    });
  });

  it.each(['a\0b@example.com', 'a\ud800b@example.com', 'ab@exam\udc00ple.com'])(
    'is refused in the email %j by the email rule itself',
    async (email) => {
      for (const [dto, rest] of [
        [CreateInvitationDto, {}],
        [LoginDto, { password: 'secret123' }],
        [CreateClientDto, { name: 'Acme' }],
        [UpdateClientDto, {}],
      ] as [Type, Fields][]) {
        expect(await messagesFor(dto, { ...rest, name: undefined, email })).toContain(
          'email must be an email',
        );
      }
    },
  );

  it('is left alone in a password, which is only ever stored as a hash', async () => {
    const password = 'secret\x00123';

    await expect(parse(AcceptInvitationDto, { ...PERSON, password })).resolves.toMatchObject({
      password,
    });
  });
});

describe('the last year of a date-time', () => {
  const fields: [string, Type, string, Fields][] = [
    ['GetClientsQueryDto', GetClientsQueryDto, 'createdAfter', {}],
    ['GetActivityQueryDto', GetActivityQueryDto, 'createdAfter', {}],
    ['GetActivityQueryDto', GetActivityQueryDto, 'createdBefore', {}],
    ['CreateTaskDto', CreateTaskDto, 'dueDate', TASK],
    ['UpdateTaskDto', UpdateTaskDto, 'dueDate', {}],
  ];

  describe.each(fields)('%s', (_name, dto, field, rest) => {
    it.each(['9999-12-31', '9999-12-31T23:59:59.999Z', '9999-12-31T23:59:00+01:00'])(
      `${field} accepts %s`,
      async (value) => {
        await expect(parse(dto, { ...rest, [field]: value })).resolves.toHaveProperty(field, value);
      },
    );

    it.each(['9999-12-31T23:59:00-01:00', '9999-12-31T23:59:59-00:01'])(
      `${field} rejects %s, which is the year 10000 in UTC`,
      async (value) => {
        expect(await messagesFor(dto, { ...rest, [field]: value })).toEqual([
          `${field} must not be later than the year 9999 in UTC`,
        ]);
      },
    );
  });
});

describe('spaces around a text', () => {
  const fields: [string, Type, string, Fields, number][] = [
    ['AcceptInvitationDto', AcceptInvitationDto, 'name', PERSON, 50],
    ['CreateClientDto', CreateClientDto, 'name', {}, 100],
    ['CreateClientDto', CreateClientDto, 'phone', { name: 'Acme' }, 30],
    ['UpdateClientDto', UpdateClientDto, 'name', {}, 100],
    ['UpdateClientDto', UpdateClientDto, 'phone', {}, 30],
    ['CreateDealDto', CreateDealDto, 'title', DEAL, 100],
    ['UpdateDealDto', UpdateDealDto, 'title', {}, 100],
    ['CreateTaskDto', CreateTaskDto, 'title', TASK, 100],
    ['CreateTaskDto', CreateTaskDto, 'description', TASK, 1000],
    ['UpdateTaskDto', UpdateTaskDto, 'title', {}, 100],
    ['UpdateTaskDto', UpdateTaskDto, 'description', {}, 1000],
    ['NoteContentDto', NoteContentDto, 'content', {}, 5000],
  ];

  describe.each(fields)('%s', (_name, dto, field, rest, max) => {
    it.each(['      ', '\t\n\r\n   ', '\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0'])(
      `${field} rejects the blank text %j`,
      async (value) => {
        expect(await messagesFor(dto, { ...rest, [field]: value })).toEqual([
          expect.stringMatching(new RegExp(`^${field} must be longer than or equal to`)),
        ]);
      },
    );

    it(`${field} loses the spaces around it and keeps the ones inside`, async () => {
      await expect(parse(dto, { ...rest, [field]: '  +34  600 100\n' })).resolves.toHaveProperty(
        field,
        '+34  600 100',
      );
    });

    it(`${field} is measured without the spaces around it`, async () => {
      const longest = 'x'.repeat(max);

      await expect(parse(dto, { ...rest, [field]: `  ${longest}  ` })).resolves.toHaveProperty(
        field,
        longest,
      );
      expect(await messagesFor(dto, { ...rest, [field]: `${longest}x` })).not.toBe('accepted');
    });
  });

  it('are kept in a password', async () => {
    const password = '  secret  ';

    await expect(parse(AcceptInvitationDto, { ...PERSON, password })).resolves.toMatchObject({
      password,
    });
  });

  it('are kept in a search, which is not stored', async () => {
    await expect(parse(GetClientsQueryDto, { search: ' ann' })).resolves.toMatchObject({
      search: ' ann',
    });
  });

  it.each([UpdateClientDto, UpdateTaskDto])('do not turn null into text (%p)', async (dto) => {
    const field = dto === UpdateClientDto ? 'phone' : 'description';

    await expect(parse(dto, { [field]: null })).resolves.toHaveProperty(field, null);
  });
});
