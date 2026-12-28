// Must stay the first import: it sets the environment AppModule validates while it is loaded.
import 'src/activity/integration-env-spec';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { OpenAPIObject } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { AppModule } from 'src/app.module';
import { PrismaService } from 'src/prisma/prisma.service';
import { buildOpenApiDocument } from './setup-swagger';

interface Operation {
  tags?: string[];
  summary?: string;
  security?: Record<string, string[]>[];
  parameters?: { name: string; in: string; required?: boolean; schema?: { default?: unknown } }[];
  requestBody?: { content: Record<string, { schema: { $ref?: string } }> };
  responses: Record<string, { content?: Record<string, { schema: Schema }> }>;
}

interface Schema {
  $ref?: string;
  type?: string;
  nullable?: boolean;
  format?: string;
  enum?: string[];
  items?: Schema;
  oneOf?: Schema[];
  properties?: Record<string, Schema>;
  required?: string[];
}

const ref = (name: string) => `#/components/schemas/${name}`;

// The real AppModule with only PrismaService replaced: the document is built from the real
// controllers and DTO classes. It checks that the annotations of every module say what the code
// does; the unit specs of each route still own the behavior itself.
describe('OpenAPI document of the real controllers', () => {
  let app: INestApplication;
  let document: OpenAPIObject;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    document = buildOpenApiDocument(app);
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  const operations = (): [string, Operation][] =>
    Object.entries(document.paths).flatMap(([path, item]) =>
      Object.entries(item as Record<string, Operation>).map(([method, op]): [string, Operation] => [
        `${method.toUpperCase()} ${path}`,
        op,
      ]),
    );

  const op = (key: string): Operation => {
    const found = operations().find(([k]) => k === key);
    if (!found) throw new Error(`no operation ${key}`);
    return found[1];
  };

  const schemas = () => (document.components?.schemas ?? {}) as Record<string, Schema>;

  describe('every operation', () => {
    it('has a summary, exactly one tag and a documented success response', () => {
      for (const [key, operation] of operations()) {
        expect({ key, summary: Boolean(operation.summary) }).toEqual({ key, summary: true });
        expect({ key, tags: operation.tags?.length }).toEqual({ key, tags: 1 });
        const success = Object.keys(operation.responses).filter((code) => code.startsWith('2'));
        expect({ key, success: success.length }).toEqual({ key, success: 1 });
      }
    });

    it('describes every 4xx/5xx response with the shared error schema', () => {
      for (const [key, operation] of operations()) {
        for (const [code, response] of Object.entries(operation.responses)) {
          if (code.startsWith('2')) continue;
          expect({
            key,
            code,
            ref: response.content?.['application/json'].schema.$ref,
          }).toEqual({ key, code, ref: ref('ErrorResponseDto') });
        }
      }
    });

    it('covers all 41 routes', () => {
      expect(operations()).toHaveLength(41);
    });
  });

  describe('security', () => {
    const publicRoutes = [
      'GET /',
      'POST /auth/login',
      'POST /auth/invitation/check',
      'POST /auth/invitation/accept',
    ];

    it.each(publicRoutes)('%s needs no token (no security scheme)', (key) => {
      expect(op(key).security).toBeUndefined();
    });

    // Each entry is one way in; any of them is enough.
    it('refresh and logout also take the refresh cookie', () => {
      const cookie = { 'refresh-cookie': [] };
      expect(op('POST /auth/refresh').security).toEqual([cookie, { 'refresh-bearer': [] }]);
      expect(op('POST /auth/logout').security).toEqual([cookie, { bearer: [] }]);
    });

    it('every other route takes the access token and documents 401', () => {
      const protectedRoutes = operations().filter(
        ([key]) => ![...publicRoutes, 'POST /auth/refresh', 'POST /auth/logout'].includes(key),
      );

      expect(protectedRoutes).toHaveLength(35);
      for (const [key, operation] of protectedRoutes) {
        expect({ key, security: operation.security }).toEqual({ key, security: [{ bearer: [] }] });
        expect({ key, has401: '401' in operation.responses }).toEqual({ key, has401: true });
      }
    });

    it('declares the schemes', () => {
      expect(Object.keys(document.components?.securitySchemes ?? {})).toEqual([
        'bearer',
        'refresh-bearer',
        'refresh-cookie',
      ]);
    });
  });

  describe('admin-only routes document 403', () => {
    it.each([
      'GET /users',
      'POST /clients',
      'GET /clients/archived',
      'DELETE /clients/{id}',
      'POST /clients/{id}/restore',
      'GET /activity',
    ])('%s', (key) => {
      expect(op(key).responses['403']).toBeDefined();
    });
  });

  describe('request bodies', () => {
    it.each([
      ['POST /auth/invitation/accept', 'AcceptInvitationDto'],
      ['POST /invitations', 'CreateInvitationDto'],
      ['POST /auth/login', 'LoginDto'],
      ['POST /clients', 'CreateClientDto'],
      ['PATCH /clients/{id}', 'UpdateClientDto'],
      ['POST /clients/{id}/managers', 'AddManagerDto'],
      ['POST /deals', 'CreateDealDto'],
      ['PATCH /deals/{id}', 'UpdateDealDto'],
      ['POST /tasks', 'CreateTaskDto'],
      ['PATCH /tasks/{id}', 'UpdateTaskDto'],
      ['PATCH /tasks/{id}/status', 'UpdateTaskStatusDto'],
      ['POST /deals/{dealId}/notes', 'NoteContentDto'],
      ['PATCH /notes/{id}', 'NoteContentDto'],
    ])('%s takes %s', (key, dto) => {
      expect(op(key).requestBody?.content['application/json'].schema.$ref).toBe(ref(dto));
    });
  });

  describe('response schemas', () => {
    const successRef = (key: string): string | undefined => {
      const response = Object.entries(op(key).responses).find(([code]) =>
        code.startsWith('2'),
      )?.[1];
      const schema = response?.content?.['application/json'].schema;
      return schema?.$ref ?? schema?.items?.$ref;
    };

    it.each([
      ['POST /clients', 'ClientResponseDto'],
      ['GET /clients/{id}', 'ClientResponseDto'],
      ['GET /clients', 'ClientsPageResponseDto'],
      ['GET /clients/archived', 'ClientsPageResponseDto'],
      ['GET /clients/pool', 'PoolResponseDto'],
      ['POST /tasks', 'TaskCreatedResponseDto'],
      ['GET /tasks', 'TaskResponseDto'],
      ['PATCH /tasks/{id}/status', 'TaskResponseDto'],
      ['GET /deals', 'DealResponseDto'],
      ['GET /deals/{dealId}/notes', 'NoteResponseDto'],
      ['GET /dashboard', 'DashboardResponseDto'],
      ['GET /activity', 'ActivityListResponseDto'],
      ['POST /auth/invitation/accept', 'AcceptInvitationResponseDto'],
      ['POST /invitations', 'CreatedInvitationResponseDto'],
      ['POST /auth/login', 'AuthTokensResponseDto'],
    ])('%s returns %s', (key, dto) => {
      expect(successRef(key)).toBe(ref(dto));
    });

    it('DELETE routes answer 204 with no body', () => {
      for (const key of [
        'DELETE /clients/{id}',
        'DELETE /clients/{id}/managers/{userId}',
        'DELETE /notes/{id}',
      ]) {
        expect(Object.keys(op(key).responses)).toContain('204');
      }
    });
  });

  describe('query parameters', () => {
    const names = (key: string) =>
      op(key)
        .parameters?.filter((p) => p.in === 'query')
        .map((p) => p.name);

    it('GET /clients documents every filter with its defaults', () => {
      expect(names('GET /clients')?.sort()).toEqual(
        ['createdAfter', 'limit', 'managerId', 'order', 'page', 'search', 'sort', 'status'].sort(),
      );
      const byName = Object.fromEntries(
        (op('GET /clients').parameters ?? []).map((p) => [p.name, p]),
      );
      expect(byName.page.schema?.default).toBe(1);
      expect(byName.limit.schema?.default).toBe(10);
      expect(byName.sort.schema?.default).toBe('createdAt');
      expect(byName.order.schema?.default).toBe('desc');
    });

    it('the pool and the archive take only page and limit', () => {
      expect(names('GET /clients/pool')?.sort()).toEqual(['limit', 'page']);
      expect(names('GET /clients/archived')?.sort()).toEqual(['limit', 'page']);
    });

    it('GET /tasks takes mine, GET /activity its eight filters', () => {
      expect(names('GET /tasks')).toEqual(['mine']);
      expect(names('GET /activity')?.sort()).toEqual(
        [
          'action',
          'createdAfter',
          'createdBefore',
          'entity',
          'entityId',
          'limit',
          'page',
          'userId',
        ].sort(),
      );
    });

    it('GET /dashboard takes none', () => {
      expect(names('GET /dashboard') ?? []).toEqual([]);
    });
  });

  describe('schemas', () => {
    it('ClientResponseDto and TaskCreatedResponseDto list every column of their table', () => {
      expect(Object.keys(schemas().ClientResponseDto.properties ?? {})).toEqual(
        Object.values(Prisma.ClientScalarFieldEnum),
      );
      expect(Object.keys(schemas().TaskCreatedResponseDto.properties ?? {})).toEqual(
        Object.values(Prisma.TaskScalarFieldEnum),
      );
    });

    // A user's email is also their login, so a manager must not get a colleague's. A new schema with an
    // email has to be added here on purpose.
    it('has an email only where it is the caller, a client contact or an admin-only answer', () => {
      const withEmail = Object.keys(schemas()).filter((name) => schemas()[name].properties?.email);

      expect(withEmail.sort()).toEqual([
        'ActivityUserDto', // GET /activity, admin only
        'ClientResponseDto', // the contact of a client
        'ClientShortDto', // the same contact, inside a deal
        'CreateClientDto',
        'CreateInvitationDto', // admin only
        'CreatedInvitationResponseDto', // admin only
        'InvitationInfoDto', // the holder of the link
        'InvitationResponseDto', // admin only
        'LoginDto',
        'NewUserDto', // the caller
        'UpdateClientDto',
        'UserResponseDto', // the caller, or GET /users, admin only
      ]);
    });

    it('marks nullable columns as nullable and required ones as not', () => {
      const client = schemas().ClientResponseDto.properties ?? {};
      expect(client.email.nullable).toBe(true);
      expect(client.deletedAt.nullable).toBe(true);
      expect(client.name.nullable).toBeUndefined();

      const update = schemas().UpdateClientDto.properties ?? {};
      expect(update.email.nullable).toBe(true);
      expect(update.phone.nullable).toBe(true);
      expect(update.name.nullable).toBeUndefined();
    });

    it('documents expectedCloseDate as a plain date, nullable, on create, update and response', () => {
      for (const name of ['CreateDealDto', 'UpdateDealDto', 'DealResponseDto']) {
        const property = schemas()[name].properties?.expectedCloseDate;
        expect({ name, format: property?.format, nullable: property?.nullable }).toEqual({
          name,
          format: 'date',
          nullable: true,
        });
      }
    });

    it('lists the enum values of the shared enums once', () => {
      expect(schemas().DealStage.enum).toEqual([
        'NEW',
        'QUALIFICATION',
        'NEGOTIATION',
        'WON',
        'LOST',
      ]);
      expect(schemas().TaskStatus.enum).toEqual(['TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED']);
      expect(schemas().Role.enum).toEqual(['ADMIN', 'MANAGER']);
    });

    it('marks the required body fields', () => {
      expect(schemas().CreateClientDto.required).toEqual(['name']);
      expect(schemas().CreateDealDto.required?.sort()).toEqual(['clientId', 'title']);
      expect(schemas().CreateTaskDto.required?.sort()).toEqual(['assigneeId', 'title']);
      expect(schemas().UpdateClientDto.required).toBeUndefined();
      expect(schemas().UpdateTaskDto.required).toBeUndefined();
    });

    it('lists the paging meta of every paged response', () => {
      for (const name of ['ClientsPageResponseDto', 'PoolResponseDto', 'ActivityListResponseDto']) {
        expect(schemas()[name].properties?.meta.$ref).toBe(ref('PageMetaDto'));
      }
      expect(Object.keys(schemas().PageMetaDto.properties ?? {})).toEqual([
        'page',
        'limit',
        'total',
        'pages',
      ]);
    });
  });
});
