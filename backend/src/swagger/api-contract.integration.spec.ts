// Must stay the first import: it sets the environment AppModule validates while it is loaded.
import 'src/activity/integration-env-spec';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { OpenAPIObject } from '@nestjs/swagger';
import {
  Client,
  ClientStatus,
  DealStage,
  Invitation,
  Prisma,
  Role,
  Task,
  TaskStatus,
  User,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import request, { type Response } from 'supertest';
import type { App } from 'supertest/types';
import {
  ActivityListResponseDto,
  ActivityResponseDto,
} from 'src/activity/dto/activity-response.dto';
import { AppModule } from 'src/app.module';
import { ClientManagerResponseDto } from 'src/clients/dto/client-manager-response.dto';
import { ClientResponseDto } from 'src/clients/dto/client-response.dto';
import { ClientsPageResponseDto } from 'src/clients/dto/clients-response.dto';
import { PoolClientDto, PoolResponseDto } from 'src/clients/dto/pool-response.dto';
import { ClientShortDto } from 'src/deals/dto/client-short.dto';
import { DealResponseDto } from 'src/deals/dto/deal-response.dto';
import { NoteResponseDto } from 'src/notes/dto/note-response.dto';
import { InvitationInfoDto } from 'src/auth/dto/auth-response.dto';
import {
  CreatedInvitationResponseDto,
  InvitationResponseDto,
} from 'src/invitations/dto/invitation-response.dto';
import { PrismaService } from 'src/prisma/prisma.service';
import { TaskCreatedResponseDto } from 'src/tasks/dto/task-created-response.dto';
import { TaskResponseDto } from 'src/tasks/dto/task-response.dto';
import { ColleagueResponseDto } from 'src/users/dto/colleague-response.dto';
import { UserResponseDto } from 'src/users/dto/user-response.dto';
import { buildOpenApiDocument } from './setup-swagger';

// The refresh cookie of an answer, as a browser would send it back.
const cookieOf = (response: Response) => response.get('Set-Cookie')?.[0].split(';')[0] ?? '';

interface Schema {
  properties?: Record<string, { $ref?: string }>;
}

// Documented success status and the exact set of documented error statuses of every route. A
// change here is a deliberate change of the API contract: update it together with the route.
const STATUS_TABLE: Record<string, [success: number, errors: number[]]> = {
  'GET /': [200, []],
  'POST /auth/login': [200, [400, 401, 403, 429]],
  'POST /auth/invitation/accept': [201, [400, 403, 404, 409, 429]],
  'POST /auth/logout': [200, [401, 403, 404]],
  'POST /auth/refresh': [200, [401, 403, 404]],
  'GET /users/me': [200, [401, 404]],
  'GET /users/colleagues': [200, [401]],
  'GET /users': [200, [401, 403]],
  'POST /clients': [201, [400, 401, 403]],
  'GET /clients': [200, [400, 401]],
  'GET /clients/pool': [200, [400, 401]],
  'GET /clients/archived': [200, [400, 401, 403]],
  'GET /clients/{id}': [200, [400, 401, 404]],
  'PATCH /clients/{id}': [200, [400, 401, 404]],
  'DELETE /clients/{id}': [204, [400, 401, 403, 404]],
  'POST /clients/{id}/restore': [201, [400, 401, 403, 404, 409]],
  'POST /clients/{id}/claim': [201, [400, 401, 404, 409]],
  'GET /clients/{id}/managers': [200, [400, 401, 404]],
  'POST /clients/{id}/managers': [201, [400, 401, 404, 409]],
  'DELETE /clients/{id}/managers/{userId}': [204, [400, 401, 404, 409]],
  'POST /deals': [201, [400, 401, 404]],
  'GET /deals': [200, [401]],
  'GET /deals/{id}': [200, [400, 401, 404]],
  'PATCH /deals/{id}': [200, [400, 401, 404, 409]],
  'POST /tasks': [201, [400, 401, 403, 404]],
  'GET /tasks': [200, [400, 401]],
  'GET /tasks/{id}': [200, [400, 401, 404]],
  'PATCH /tasks/{id}': [200, [400, 401, 403, 404, 409]],
  'PATCH /tasks/{id}/status': [200, [400, 401, 404, 409]],
  'POST /deals/{dealId}/notes': [201, [400, 401, 404]],
  'GET /deals/{dealId}/notes': [200, [400, 401, 404]],
  'PATCH /notes/{id}': [200, [400, 401, 403, 404]],
  'DELETE /notes/{id}': [204, [400, 401, 403, 404]],
  'GET /dashboard': [200, [401]],
  'GET /activity': [200, [400, 401, 403]],
  'POST /invitations': [201, [400, 401, 403, 409]],
  'GET /invitations': [200, [401, 403]],
  'DELETE /invitations/{id}': [204, [400, 401, 403, 404]],
  'POST /auth/invitation/check': [200, [400, 404, 429]],
  'POST /users/{id}/disable': [200, [400, 401, 403, 404, 409]],
  'POST /users/{id}/enable': [200, [400, 401, 403, 404, 409]],
};

const aDate = new Date('2026-01-02T03:04:05.000Z');

const aUser: User = {
  id: 2,
  email: 'anna@example.com',
  name: 'Anna',
  passwordHash: 'x',
  hashedRefreshToken: null,
  disabledAt: null,
  role: Role.MANAGER,
  createdAt: aDate,
  updatedAt: aDate,
};

const anInvitation: Invitation = {
  id: 4,
  email: 'anna@example.com',
  role: Role.MANAGER,
  tokenHash: 'x',
  expiresAt: aDate,
  acceptedAt: null,
  revokedAt: null,
  createdAt: aDate,
  createdById: 1,
};
const invitationWithAuthor = { ...anInvitation, createdBy: { id: 1, name: 'Admin' } };

const aClient: Client = {
  id: 5,
  name: 'Acme',
  email: 'a@acme.com',
  phone: null,
  status: ClientStatus.LEAD,
  deletedAt: null,
  createdAt: aDate,
  updatedAt: aDate,
  userId: 1,
};

const aTask: Task = {
  id: 9,
  title: 'Call',
  description: null,
  status: TaskStatus.TODO,
  dueDate: null,
  createdAt: aDate,
  updatedAt: aDate,
  assigneeId: 2,
  dealId: 8,
};

const colleague = { id: 2, name: 'Anna', role: Role.MANAGER };
// Only the activity log, which is for admins, adds the email.
const userWithEmail = { ...colleague, email: 'anna@example.com' };

describe('The documented contract against the real code', () => {
  let app: INestApplication<App>;
  let document: OpenAPIObject;

  const prisma = {
    $transaction: jest.fn<Promise<unknown>, [(tx: unknown) => Promise<unknown>]>(),
    invitation: {
      findFirst: jest.fn<Promise<unknown>, [Prisma.InvitationFindFirstArgs]>(),
      updateMany: jest.fn<Promise<Prisma.BatchPayload>, [Prisma.InvitationUpdateManyArgs]>(),
    },
    user: {
      findUnique: jest.fn<Promise<User | null>, [Prisma.UserFindUniqueArgs]>(),
      // Only the token check reads this way.
      findFirst: jest.fn<Promise<unknown>, [Prisma.UserFindFirstArgs]>(),
      create: jest.fn<Promise<User>, [Prisma.UserCreateArgs]>(),
      update: jest.fn<Promise<User>, [Prisma.UserUpdateArgs]>(),
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    app.useLogger(false);
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
    document = buildOpenApiDocument(app);
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.user.findFirst.mockResolvedValue({ email: 'admin@example.com', role: Role.ADMIN });
  });

  const schema = (name: string): Schema => {
    const found = (document.components?.schemas ?? {})[name] as Schema | undefined;
    if (!found) throw new Error(`no schema ${name}`);
    return found;
  };
  const schemaKeys = (name: string) => Object.keys(schema(name).properties ?? {}).sort();
  const keysOf = (value: object) => Object.keys(value).sort();

  describe('statuses', () => {
    const operations = () =>
      Object.entries(document.paths).flatMap(([p, item]) =>
        Object.entries(item as Record<string, { responses: Record<string, unknown> }>).map(
          ([method, op]) => [`${method.toUpperCase()} ${p}`, op] as const,
        ),
      );

    it('the table lists exactly the routes of the document', () => {
      expect(
        operations()
          .map(([key]) => key)
          .sort(),
      ).toEqual(Object.keys(STATUS_TABLE).sort());
    });

    it.each(Object.entries(STATUS_TABLE))('%s', (key, [success, errors]) => {
      const responses = Object.keys(operations().find(([k]) => k === key)?.[1].responses ?? {})
        .map(Number)
        .sort();

      expect(responses).toEqual([success, ...errors].sort());
    });
  });

  describe('references', () => {
    it('every $ref points to a schema that exists', () => {
      const refs: string[] = [];
      const walk = (node: unknown): void => {
        if (Array.isArray(node)) node.forEach(walk);
        else if (node && typeof node === 'object') {
          for (const [key, value] of Object.entries(node)) {
            if (key === '$ref' && typeof value === 'string') refs.push(value);
            else walk(value);
          }
        }
      };
      walk(document);

      const schemas = Object.keys(document.components?.schemas ?? {});
      expect(refs.length).toBeGreaterThan(50);
      for (const target of refs) {
        expect({
          target,
          found: schemas.includes(target.replace('#/components/schemas/', '')),
        }).toEqual({
          target,
          found: true,
        });
      }
    });

    it('every schema is used by some route (no leftovers)', () => {
      const text = JSON.stringify(document.paths) + JSON.stringify(document.components?.schemas);
      for (const name of Object.keys(document.components?.schemas ?? {})) {
        expect({ name, used: text.includes(`#/components/schemas/${name}"`) }).toEqual({
          name,
          used: true,
        });
      }
    });
  });

  describe('response classes list the keys of the objects they build', () => {
    it.each([
      ['UserResponseDto', new UserResponseDto(aUser)],
      ['InvitationResponseDto', new InvitationResponseDto(invitationWithAuthor)],
      [
        'CreatedInvitationResponseDto',
        new CreatedInvitationResponseDto(invitationWithAuthor, 'secret'),
      ],
      ['InvitationAuthorDto', new InvitationResponseDto(invitationWithAuthor).createdBy],
      ['InvitationInfoDto', new InvitationInfoDto(anInvitation)],
      ['ColleagueResponseDto', new ColleagueResponseDto(aUser)],
      ['ClientResponseDto', new ClientResponseDto(aClient)],
      ['PoolClientDto', new PoolClientDto(aClient)],
      ['ClientShortDto', new ClientShortDto(aClient)],
      ['TaskCreatedResponseDto', new TaskCreatedResponseDto(aTask)],
      [
        'ClientManagerResponseDto',
        new ClientManagerResponseDto({
          assignedAt: aDate,
          user: { ...colleague, disabledAt: null },
        } as never),
      ],
      [
        'DealResponseDto',
        new DealResponseDto({
          id: 8,
          title: 'Deal',
          value: null,
          stage: DealStage.NEW,
          expectedCloseDate: null,
          createdAt: aDate,
          updatedAt: aDate,
          clientId: 5,
          client: aClient,
        }),
      ],
      [
        'TaskResponseDto',
        new TaskResponseDto({
          ...aTask,
          assignee: colleague,
          deal: { id: 8, title: 'Deal', stage: DealStage.NEW, value: null },
        }),
      ],
      [
        'NoteResponseDto',
        new NoteResponseDto({
          id: 4,
          content: 'text',
          createdAt: aDate,
          updatedAt: aDate,
          authorId: 2,
          dealId: 8,
          author: colleague,
        }),
      ],
      [
        'ActivityResponseDto',
        new ActivityResponseDto({
          id: 1,
          action: 'CREATE',
          entity: 'Client',
          entityId: 5,
          details: null,
          createdAt: aDate,
          userId: 2,
          user: userWithEmail,
        }),
      ],
      ['ClientsPageResponseDto', new ClientsPageResponseDto([], 1, 10, 0)],
      ['PoolResponseDto', new PoolResponseDto([], 1, 10, 0)],
      ['ActivityListResponseDto', new ActivityListResponseDto([], 1, 20, 0)],
    ])('%s', (name, instance) => {
      expect(schemaKeys(name)).toEqual(keysOf(instance));
    });

    it('the nested objects list the keys too', () => {
      expect(schemaKeys('TaskAssigneeDto')).toEqual(keysOf(colleague));
      expect(schemaKeys('TaskDealDto')).toEqual(['id', 'stage', 'title', 'value']);
      expect(schemaKeys('NoteAuthorDto')).toEqual(keysOf(colleague));
      expect(schemaKeys('ActivityUserDto')).toEqual(keysOf(userWithEmail));
      expect(schemaKeys('PageMetaDto')).toEqual(
        keysOf(new ClientsPageResponseDto([], 1, 10, 0).meta),
      );
    });
  });

  describe('classes that exist only for the documentation match what the server sends', () => {
    const body = { name: 'Anna', email: 'anna@example.com', password: 'secret123' };

    it('GET / returns the keys of HealthResponseDto', async () => {
      const res = await request(app.getHttpServer()).get('/').expect(200);

      expect(keysOf(res.body as object)).toEqual(schemaKeys('HealthResponseDto'));
    });

    it('accepting, login, refresh and logout return the documented shapes', async () => {
      prisma.invitation.findFirst.mockResolvedValue(anInvitation);
      prisma.invitation.updateMany.mockResolvedValue({ count: 1 });
      prisma.$transaction.mockImplementation((run) => run(prisma));
      prisma.user.create.mockResolvedValue(aUser);
      prisma.user.update.mockResolvedValue(aUser);

      const accepted = await request(app.getHttpServer())
        .post('/auth/invitation/accept')
        .send({ token: 'secret', name: body.name, password: body.password })
        .expect(201);
      expect(keysOf(accepted.body as object)).toEqual(schemaKeys('AcceptInvitationResponseDto'));
      expect(keysOf((accepted.body as { user: object }).user)).toEqual(schemaKeys('NewUserDto'));

      prisma.user.findUnique.mockResolvedValue({
        ...aUser,
        passwordHash: await bcrypt.hash(body.password, 4),
      });
      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: body.email, password: body.password })
        .expect(200);
      expect(keysOf(login.body as object)).toEqual(schemaKeys('AuthTokensResponseDto'));

      const { accessToken } = login.body as { accessToken: string };
      const stored = prisma.user.update.mock.calls.at(-1)?.[0].data.hashedRefreshToken as string;
      prisma.user.findUnique.mockResolvedValue({ ...aUser, hashedRefreshToken: stored });

      const refreshed = await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', cookieOf(login))
        .expect(200);
      expect(keysOf(refreshed.body as object)).toEqual(schemaKeys('AuthTokensResponseDto'));

      const loggedOut = await request(app.getHttpServer())
        .post('/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      // Express sends the boolean as the text "true" with a text/html type, and the document says so.
      expect(loggedOut.headers['content-type']).toContain('text/html');
      expect(loggedOut.text).toBe('true');
      const documented = (
        document.paths['/auth/logout']?.post?.responses['200'] as {
          content: Record<string, unknown>;
        }
      ).content;
      expect(Object.keys(documented)).toEqual(['text/html']);
    });

    it('the access token is not accepted where the refresh token is documented, and vice versa', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...aUser,
        passwordHash: await bcrypt.hash('secret123', 4),
      });
      prisma.user.update.mockResolvedValue(aUser);
      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: body.email, password: body.password })
        .expect(200);
      const { accessToken } = login.body as { accessToken: string };
      const refreshToken = cookieOf(login).split('=')[1];

      await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', `cf_refresh=${accessToken}`)
        .expect(401);
      await request(app.getHttpServer())
        .post('/auth/logout')
        .set('Authorization', `Bearer ${refreshToken}`)
        .expect(401);
    });
  });

  describe('the newly documented statuses really happen', () => {
    // A valid body for every route that takes one, so the 400 can only come from the path id.
    const VALID_BODY: Record<string, object | undefined> = {
      'PATCH /clients/{id}': { name: 'Acme' },
      'POST /clients/{id}/managers': { userId: 1 },
      'PATCH /deals/{id}': { title: 'Deal' },
      'PATCH /tasks/{id}': { title: 'Task' },
      'PATCH /tasks/{id}/status': { status: 'DONE' },
      'POST /deals/{dealId}/notes': { content: 'text' },
      'PATCH /notes/{id}': { content: 'text' },
    };

    const adminToken = () =>
      app
        .get(JwtService, { strict: false })
        .signAsync({ sub: 1, email: 'admin@example.com', role: Role.ADMIN });

    // Every route with a numeric path id answers 400, before any lookup, for one that is not a
    // number or does not fit the id column.
    it.each(
      Object.keys(STATUS_TABLE)
        .filter((key) => key.includes('{') && STATUS_TABLE[key][1].includes(400))
        .flatMap((key) => ['abc', '2147483648', '3000000000'].map((id) => [key, id])),
    )('%s answers 400 for the id %s, in the documented error shape', async (key, id) => {
      const [method, template] = key.split(' ');
      const url = template.replace(/\{[^}]+\}/g, id);
      const token = await adminToken();

      const res = await request(app.getHttpServer())
        [method.toLowerCase() as 'get'](url)
        .set('Authorization', `Bearer ${token}`)
        .send(VALID_BODY[key]);

      expect(res.status).toBe(400);
      expect(keysOf(res.body as object)).toEqual(schemaKeys('ErrorResponseDto'));
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('POST /auth/refresh answers 404 when the user no longer exists', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...aUser,
        passwordHash: await bcrypt.hash('secret123', 4),
      });
      prisma.user.update.mockResolvedValue(aUser);
      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: aUser.email, password: 'secret123' })
        .expect(200);

      prisma.user.findUnique.mockResolvedValue(null);
      const res = await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', cookieOf(login));

      expect(res.status).toBe(404);
      expect(keysOf(res.body as object)).toEqual(schemaKeys('ErrorResponseDto'));
    });
  });
});
