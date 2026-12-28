import { RequestMethod, Type } from '@nestjs/common';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PARAMTYPES_METADATA,
  ROUTE_ARGS_METADATA,
} from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { ParseIntPipe } from '@nestjs/common';
import { getMetadataStorage } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import fs from 'node:fs';
import path from 'node:path';
import { ActivityController } from 'src/activity/activity.controller';
import { AppController } from 'src/app.controller';
import { AuthController } from 'src/auth/auth.controller';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { LogoutGuard } from 'src/auth/guards/logout.guard';
import { RateLimitGuard } from 'src/auth/guards/rate-limit.guard';
import { RefreshTokenGuard } from 'src/auth/guards/refresh-token.guard';
import { SameOriginGuard } from 'src/auth/guards/same-origin.guard';
import { ClientsController } from 'src/clients/clients.controller';
import { ROLES_KEY } from 'src/common/decorators/roles.decorator';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { ParseIdPipe } from 'src/common/validation/parse-id.pipe';
import { ErrorResponseDto } from 'src/common/swagger/error-response.dto';
import { DashboardController } from 'src/dashboard/dashboard.controller';
import { DealsController } from 'src/deals/deals.controller';
import { NotesController } from 'src/notes/notes.controller';
import { TasksController } from 'src/tasks/tasks.controller';
import { InvitationsController } from 'src/invitations/invitations.controller';
import { UsersController } from 'src/users/users.controller';
import { BEARER_AUTH, REFRESH_BEARER_AUTH, REFRESH_COOKIE_AUTH } from './setup-swagger';

// A guard against forgetting the documentation, like logged-routes.spec.ts is for the audit log:
// a new route, or a change of the guards or DTOs of an old one, that the Swagger annotations do
// not follow fails here. It reads the decorator metadata directly, so it needs no application.
const CONTROLLERS = [
  ActivityController,
  AppController,
  AuthController,
  ClientsController,
  DashboardController,
  DealsController,
  NotesController,
  TasksController,
  InvitationsController,
  UsersController,
];

// The metadata keys of @nestjs/swagger. The package does not export them (its "exports" map hides
// dist/constants), so they are repeated here; if a key is wrong or renamed, every route below
// reports a missing annotation, so the mistake cannot pass silently.
const DECORATORS = {
  API_OPERATION: 'swagger/apiOperation',
  API_RESPONSE: 'swagger/apiResponse',
  API_TAGS: 'swagger/apiUseTags',
  API_SECURITY: 'swagger/apiSecurity',
  API_MODEL_PROPERTIES: 'swagger/apiModelProperties',
  API_MODEL_PROPERTIES_ARRAY: 'swagger/apiModelPropertiesArray',
};

type Controller = new (...args: never[]) => unknown;

interface ResponseMeta {
  type?: unknown;
}

interface Route {
  name: string;
  handler: object;
}

const routesOf = (controller: Controller): Route[] =>
  Object.getOwnPropertyNames(controller.prototype)
    .filter((name) => name !== 'constructor')
    .map((name) => ({ name, handler: (controller.prototype as Record<string, object>)[name] }))
    .filter(
      ({ handler }) =>
        (Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod) !== undefined,
    );

const ALL_ROUTES = CONTROLLERS.flatMap((controller) =>
  routesOf(controller).map((route) => ({
    controller,
    ...route,
    label: `${controller.name}.${route.name}`,
  })),
);

const guardsOf = (controller: Controller, handler: object): unknown[] => [
  ...((Reflect.getMetadata(GUARDS_METADATA, controller) as unknown[] | undefined) ?? []),
  ...((Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[] | undefined) ?? []),
];

// Class-level and method-level annotations together, as Swagger merges them.
const responsesOf = (controller: Controller, handler: object): Record<string, ResponseMeta> => ({
  ...((Reflect.getMetadata(DECORATORS.API_RESPONSE, controller) as
    Record<string, ResponseMeta> | undefined) ?? {}),
  ...((Reflect.getMetadata(DECORATORS.API_RESPONSE, handler) as Record<string, ResponseMeta>) ??
    {}),
});

const securityOf = (controller: Controller, handler: object): string[] =>
  [
    ...((Reflect.getMetadata(DECORATORS.API_SECURITY, controller) as
      Record<string, string[]>[] | undefined) ?? []),
    ...((Reflect.getMetadata(DECORATORS.API_SECURITY, handler) as
      Record<string, string[]>[] | undefined) ?? []),
  ].flatMap((requirement) => Object.keys(requirement));

// The classes bound to @Body() and @Query() of a route.
const inputDtosOf = (
  controller: Controller,
  name: string,
): { kind: 'body' | 'query'; dto: Type }[] => {
  const args = (Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, name) ?? {}) as Record<
    string,
    { index: number }
  >;
  const types = (Reflect.getMetadata(PARAMTYPES_METADATA, controller.prototype as object, name) ??
    []) as Type[];

  return Object.entries(args).flatMap(
    ([key, { index }]): { kind: 'body' | 'query'; dto: Type }[] => {
      const paramtype = Number(key.split(':')[0]);
      if (paramtype === Number(RouteParamtypes.BODY))
        return [{ kind: 'body' as const, dto: types[index] }];
      if (paramtype === Number(RouteParamtypes.QUERY))
        return [{ kind: 'query' as const, dto: types[index] }];
      return [];
    },
  );
};

// True when a path parameter goes through this pipe. ParseIdPipe answers 400 for an id that is not a
// number or does not fit the column.
const hasPathPipe = (controller: Controller, name: string, pipe: unknown): boolean =>
  Object.entries(
    (Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, name) ?? {}) as Record<
      string,
      { pipes?: unknown[] }
    >,
  ).some(
    ([key, arg]) =>
      Number(key.split(':')[0]) === Number(RouteParamtypes.PARAM) &&
      (arg.pipes ?? []).includes(pipe),
  );

const hasParsedPathId = (controller: Controller, name: string): boolean =>
  hasPathPipe(controller, name, ParseIdPipe);

describe('documented routes', () => {
  it('knows every controller in the project', () => {
    const walk = (dir: string): string[] =>
      fs
        .readdirSync(dir, { withFileTypes: true })
        .flatMap((entry) =>
          entry.isDirectory()
            ? walk(path.join(dir, entry.name))
            : entry.name.endsWith('.controller.ts')
              ? [entry.name]
              : [],
        );

    expect(walk(path.join(__dirname, '..'))).toHaveLength(CONTROLLERS.length);
  });

  it('finds the routes it is supposed to check', () => {
    expect(ALL_ROUTES).toHaveLength(41);
    // Without this the ParseIdPipe rule below could pass by finding nothing to check.
    expect(ALL_ROUTES.filter((r) => hasParsedPathId(r.controller, r.name))).toHaveLength(20);
  });

  it('never uses the plain ParseIntPipe, which lets an id through that the database rejects', () => {
    const plain = ALL_ROUTES.filter((r) => hasPathPipe(r.controller, r.name, ParseIntPipe));

    expect(plain.map((r) => r.label)).toEqual([]);
  });

  describe.each(CONTROLLERS)('$name', (controller) => {
    it('is tagged', () => {
      const tags = Reflect.getMetadata(DECORATORS.API_TAGS, controller) as string[] | undefined;

      expect(tags?.length).toBeGreaterThan(0);
    });
  });

  describe.each(ALL_ROUTES)('$label', ({ controller, name, handler }) => {
    it('has a summary', () => {
      const operation = Reflect.getMetadata(DECORATORS.API_OPERATION, handler) as
        { summary?: string } | undefined;

      expect(operation?.summary?.length).toBeGreaterThan(0);
    });

    it('documents one success response and only the shared schema for errors', () => {
      const responses = Object.entries(responsesOf(controller, handler));
      const success = responses.filter(([status]) => status.startsWith('2'));

      expect(success).toHaveLength(1);
      for (const [status, response] of responses.filter(([s]) => !s.startsWith('2'))) {
        expect({ status, type: response.type }).toEqual({ status, type: ErrorResponseDto });
      }
    });

    it('declares the security scheme and the 401 that its guards imply', () => {
      const guards = guardsOf(controller, handler);
      const security = securityOf(controller, handler);
      const statuses = Object.keys(responsesOf(controller, handler));

      if (guards.includes(RefreshTokenGuard)) {
        expect(security.sort()).toEqual([REFRESH_BEARER_AUTH, REFRESH_COOKIE_AUTH]);
        expect(statuses).toContain('401');
      } else if (guards.includes(LogoutGuard)) {
        expect(security.sort()).toEqual([BEARER_AUTH, REFRESH_COOKIE_AUTH]);
        expect(statuses).toContain('401');
      } else if (guards.includes(JwtAuthGuard)) {
        expect(security).toEqual([BEARER_AUTH]);
        expect(statuses).toContain('401');
      } else {
        expect(security).toEqual([]);
      }
    });

    it('documents 403 when the route refuses other sites', () => {
      if (guardsOf(controller, handler).includes(SameOriginGuard)) {
        expect(Object.keys(responsesOf(controller, handler))).toContain('403');
      }
    });

    it('documents 403 when the route is limited to a role', () => {
      const limited =
        guardsOf(controller, handler).includes(RolesGuard) ||
        Reflect.getMetadata(ROLES_KEY, handler) !== undefined ||
        Reflect.getMetadata(ROLES_KEY, controller) !== undefined;

      if (limited) {
        expect(Object.keys(responsesOf(controller, handler))).toContain('403');
      }
    });

    it('documents 429 exactly when the route is limited', () => {
      const limited = guardsOf(controller, handler).includes(RateLimitGuard);

      expect(Object.keys(responsesOf(controller, handler)).includes('429')).toBe(limited);
    });

    it('documents 400 when a path id goes through ParseIdPipe', () => {
      if (hasParsedPathId(controller, name)) {
        expect(Object.keys(responsesOf(controller, handler))).toContain('400');
      }
    });

    it('documents 400 when the route validates a body or a query', () => {
      if (inputDtosOf(controller, name).length > 0) {
        expect(Object.keys(responsesOf(controller, handler))).toContain('400');
      }
    });
  });

  describe('request DTOs', () => {
    const dtos = [
      ...new Set(ALL_ROUTES.flatMap((r) => inputDtosOf(r.controller, r.name).map((i) => i.dto))),
    ];

    it('finds the DTOs it is supposed to check', () => {
      expect(dtos.length).toBeGreaterThanOrEqual(15);
    });

    describe.each(dtos.map((dto) => [dto.name, dto] as const))('%s', (_name, dto) => {
      const validated = () => {
        const metadata = getMetadataStorage().getTargetValidationMetadatas(dto, '', false, false);
        return {
          properties: [...new Set(metadata.map((m) => m.propertyName))].sort(),
          optional: new Set(
            metadata.filter((m) => m.type === 'conditionalValidation').map((m) => m.propertyName),
          ),
        };
      };

      const documented = () =>
        (
          (Reflect.getMetadata(DECORATORS.API_MODEL_PROPERTIES_ARRAY, dto.prototype as object) ??
            []) as string[]
        )
          .map((key) => key.slice(1))
          .sort();

      it('documents exactly the properties that are validated', () => {
        expect(documented()).toEqual(validated().properties);
      });

      it('marks a property optional exactly when its validation is conditional', () => {
        const { properties, optional } = validated();

        for (const property of properties) {
          const meta = Reflect.getMetadata(
            DECORATORS.API_MODEL_PROPERTIES,
            dto.prototype as object,
            property,
          ) as {
            required?: boolean;
          };
          // ApiProperty leaves `required` unset (it means required); ApiPropertyOptional sets false.
          expect({ property, required: meta.required !== false }).toEqual({
            property,
            required: !optional.has(property),
          });
        }
      });

      // `search` is not stored: it is matched as it was typed.
      it('trims every text that is stored', () => {
        const texts = getMetadataStorage()
          .getTargetValidationMetadatas(dto, '', false, false)
          .filter((m) => m.name === 'isStorableText' && m.propertyName !== 'search')
          .map((m) => m.propertyName);

        for (const name of texts) {
          expect(plainToInstance(dto, { [name]: ' \n Acme  Ltd ' })).toHaveProperty(
            name,
            'Acme  Ltd',
          );
        }
      });

      // PostgreSQL refuses an integer above int4, a text with NUL or broken Unicode and a moment after
      // the year 9999, and that would be a 500.
      it('limits every integer, text (except a password) and date-time to what can be stored', () => {
        const metadata = getMetadataStorage().getTargetValidationMetadatas(dto, '', false, false);
        const having = (rule: string) =>
          metadata.filter((m) => m.name === rule).map((m) => m.propertyName);

        expect(having('max')).toEqual(expect.arrayContaining(having('isInt')));
        expect(having('isStorableText')).toEqual(
          expect.arrayContaining(having('isString').filter((name) => name !== 'password')),
        );
        // expectedCloseDate is a day with no offset, so it cannot leave the year it names.
        expect(having('isUntilYear9999')).toEqual(
          expect.arrayContaining(
            having('isIso8601').filter((name) => name !== 'expectedCloseDate'),
          ),
        );
      });
    });
  });
});
