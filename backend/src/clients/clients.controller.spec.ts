import {
  ConflictException,
  ExecutionContext,
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client, ClientStatus, Role } from '@prisma/client';
import request from 'supertest';
import type { App } from 'supertest/types';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import type { AuthenticatedRequest } from 'src/auth/interfaces/authenticated-request.interface';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { ClientsController } from './clients.controller';
import { ClientsService } from './clients.service';
import { ClientsPageResponseDto } from './dto/clients-response.dto';
import { PoolResponseDto } from './dto/pool-response.dto';

// Real routing, pipes and RolesGuard; the service is a mock and the JWT guard puts a fixed user
// on the request, so no database or token is involved.
describe('ClientsController (HTTP, no database)', () => {
  let app: INestApplication<App>;
  let signedInUser: JwtPayload;

  const clientsService = {
    createClient: jest.fn<
      ReturnType<ClientsService['createClient']>,
      Parameters<ClientsService['createClient']>
    >(),
    getClientForActor: jest.fn<
      ReturnType<ClientsService['getClientForActor']>,
      Parameters<ClientsService['getClientForActor']>
    >(),
    getAllClients: jest.fn<
      ReturnType<ClientsService['getAllClients']>,
      Parameters<ClientsService['getAllClients']>
    >(),
    updateClient: jest.fn<
      ReturnType<ClientsService['updateClient']>,
      Parameters<ClientsService['updateClient']>
    >(),
    getPool: jest.fn<
      ReturnType<ClientsService['getPool']>,
      Parameters<ClientsService['getPool']>
    >(),
    claimClient: jest.fn<
      ReturnType<ClientsService['claimClient']>,
      Parameters<ClientsService['claimClient']>
    >(),
    getManagers: jest.fn<
      ReturnType<ClientsService['getManagers']>,
      Parameters<ClientsService['getManagers']>
    >(),
    addManager: jest.fn<
      ReturnType<ClientsService['addManager']>,
      Parameters<ClientsService['addManager']>
    >(),
    removeManager: jest.fn<
      ReturnType<ClientsService['removeManager']>,
      Parameters<ClientsService['removeManager']>
    >(),
    archiveClient: jest.fn<
      ReturnType<ClientsService['archiveClient']>,
      Parameters<ClientsService['archiveClient']>
    >(),
    restoreClient: jest.fn<
      ReturnType<ClientsService['restoreClient']>,
      Parameters<ClientsService['restoreClient']>
    >(),
    getArchivedClients: jest.fn<
      ReturnType<ClientsService['getArchivedClients']>,
      Parameters<ClientsService['getArchivedClients']>
    >(),
  };

  const asAdmin = () => {
    signedInUser = { sub: 1, email: 'admin@example.com', role: Role.ADMIN };
  };

  const aClient: Client = {
    id: 5,
    name: 'Acme',
    email: 'a@acme.com',
    phone: null,
    status: ClientStatus.LEAD,
    deletedAt: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    userId: 1,
  };

  const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ClientsController],
      providers: [{ provide: ClientsService, useValue: clientsService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest<AuthenticatedRequest>().user = signedInUser;
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    // Same options as the global pipe in main.ts.
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.resetAllMocks();
    signedInUser = { sub: 7, email: 'manager@example.com', role: Role.MANAGER };
  });

  describe('POST /clients', () => {
    it('is forbidden for a manager and does not reach the service', async () => {
      const res = await request(app.getHttpServer()).post('/clients').send({ name: 'Acme' });

      expect(res.status).toBe(403);
      expect(clientsService.createClient).not.toHaveBeenCalled();
    });

    it('lets an admin create a client and passes the admin to the service', async () => {
      signedInUser = { sub: 1, email: 'admin@example.com', role: Role.ADMIN };
      clientsService.createClient.mockResolvedValue(aClient);

      const res = await request(app.getHttpServer())
        .post('/clients')
        .send({ name: 'Acme', email: 'a@acme.com' });

      expect(res.status).toBe(201);
      expect(res.body).toEqual(asJson(aClient));
      expect(clientsService.createClient).toHaveBeenCalledWith(
        { name: 'Acme', email: 'a@acme.com' },
        signedInUser,
      );
    });

    it('still rejects unknown fields with 400 for an admin', async () => {
      signedInUser = { sub: 1, email: 'admin@example.com', role: Role.ADMIN };

      const res = await request(app.getHttpServer())
        .post('/clients')
        .send({ name: 'Acme', userId: 99 });

      expect(res.status).toBe(400);
      expect(clientsService.createClient).not.toHaveBeenCalled();
    });
  });

  describe('GET /clients', () => {
    it('passes the signed-in user to the service', async () => {
      clientsService.getAllClients.mockResolvedValue(
        new ClientsPageResponseDto([aClient], 1, 10, 1),
      );

      const res = await request(app.getHttpServer()).get('/clients');

      expect(res.status).toBe(200);
      expect(clientsService.getAllClients).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 10 }),
        signedInUser,
      );
    });

    it('reads managerId from the query as a number and hands it to the service', async () => {
      clientsService.getAllClients.mockResolvedValue(new ClientsPageResponseDto([], 1, 10, 0));

      const res = await request(app.getHttpServer()).get('/clients?managerId=2');

      expect(res.status).toBe(200);
      expect(clientsService.getAllClients.mock.calls[0][0]).toMatchObject({ managerId: 2 });
      expect(clientsService.getAllClients.mock.calls[0][1]).toBe(signedInUser);
    });

    it.each(['managerId=0', 'managerId=abc', 'managerId=1.5', 'managerId=1&managerId=2'])(
      'rejects %s with 400',
      async (query) => {
        const res = await request(app.getHttpServer()).get('/clients?' + query);

        expect(res.status).toBe(400);
        expect(clientsService.getAllClients).not.toHaveBeenCalled();
      },
    );
  });

  describe('GET /clients/:id', () => {
    it('passes the id and the signed-in user to the service', async () => {
      clientsService.getClientForActor.mockResolvedValue(aClient);

      const res = await request(app.getHttpServer()).get('/clients/5');

      expect(res.status).toBe(200);
      expect(res.body).toEqual(asJson(aClient));
      expect(clientsService.getClientForActor).toHaveBeenCalledWith(5, signedInUser);
    });

    it('answers 404 when the service hides the client', async () => {
      clientsService.getClientForActor.mockRejectedValue(new NotFoundException('Client not found'));

      const res = await request(app.getHttpServer()).get('/clients/5');

      expect(res.status).toBe(404);
    });

    it('rejects a non-numeric id with 400', async () => {
      const res = await request(app.getHttpServer()).get('/clients/abc');

      expect(res.status).toBe(400);
    });
  });

  describe('PATCH /clients/:id', () => {
    it('passes the id, the body and the signed-in user to the service', async () => {
      clientsService.updateClient.mockResolvedValue({ ...aClient, name: 'New' });

      const res = await request(app.getHttpServer()).patch('/clients/5').send({ name: 'New' });

      expect(res.status).toBe(200);
      expect(clientsService.updateClient).toHaveBeenCalledWith(5, { name: 'New' }, signedInUser);
    });

    it('changes the status alone', async () => {
      clientsService.updateClient.mockResolvedValue({ ...aClient, status: 'ACTIVE' });

      const res = await request(app.getHttpServer()).patch('/clients/5').send({ status: 'ACTIVE' });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ status: 'ACTIVE' });
      expect(clientsService.updateClient).toHaveBeenCalledWith(
        5,
        { status: 'ACTIVE' },
        signedInUser,
      );
    });

    it.each([null, 'WON'])('answers 400 for the status %s', async (status) => {
      const res = await request(app.getHttpServer()).patch('/clients/5').send({ status });

      expect(res.status).toBe(400);
      expect(clientsService.updateClient).not.toHaveBeenCalled();
    });

    it('answers 404 when the service hides the client', async () => {
      clientsService.updateClient.mockRejectedValue(new NotFoundException('Client not found'));

      const res = await request(app.getHttpServer()).patch('/clients/5').send({ name: 'New' });

      expect(res.status).toBe(404);
    });
  });

  describe('GET /clients/pool', () => {
    it('is routed to the pool, not read as a client id', async () => {
      clientsService.getPool.mockResolvedValue(new PoolResponseDto([], 1, 10, 0));

      const res = await request(app.getHttpServer()).get('/clients/pool');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: [], meta: { page: 1, limit: 10, total: 0, pages: 0 } });
      expect(clientsService.getClientForActor).not.toHaveBeenCalled();
    });

    it('reads page and limit from the query and applies defaults', async () => {
      clientsService.getPool.mockResolvedValue(new PoolResponseDto([], 2, 5, 0));

      await request(app.getHttpServer()).get('/clients/pool?page=2&limit=5');
      await request(app.getHttpServer()).get('/clients/pool');

      expect(clientsService.getPool.mock.calls[0][0]).toMatchObject({ page: 2, limit: 5 });
      expect(clientsService.getPool.mock.calls[1][0]).toMatchObject({ page: 1, limit: 10 });
    });

    it.each(['page=0', 'limit=0', 'limit=101', 'page=abc', 'search=x', 'status=LEAD'])(
      'rejects %s with 400',
      async (query) => {
        const res = await request(app.getHttpServer()).get(`/clients/pool?${query}`);

        expect(res.status).toBe(400);
        expect(clientsService.getPool).not.toHaveBeenCalled();
      },
    );

    it('returns only id, name, status and createdAt of each client', async () => {
      const row = { id: 5, name: 'Acme', status: ClientStatus.LEAD, createdAt: new Date(0) };
      clientsService.getPool.mockResolvedValue(new PoolResponseDto([row], 1, 10, 1));

      const res = await request(app.getHttpServer()).get('/clients/pool');

      expect(res.body).toMatchObject({ data: [asJson(row)] });
    });
  });

  describe('POST /clients/:id/claim', () => {
    it('passes the id and the signed-in user to the service', async () => {
      clientsService.claimClient.mockResolvedValue(aClient);

      const res = await request(app.getHttpServer()).post('/clients/5/claim');

      expect(res.status).toBe(201);
      expect(res.body).toEqual(asJson(aClient));
      expect(clientsService.claimClient).toHaveBeenCalledWith(5, signedInUser);
    });

    it('answers 409 when the service reports the client is taken', async () => {
      clientsService.claimClient.mockRejectedValue(new ConflictException('taken'));

      const res = await request(app.getHttpServer()).post('/clients/5/claim');

      expect(res.status).toBe(409);
    });

    it('rejects a non-numeric id with 400', async () => {
      const res = await request(app.getHttpServer()).post('/clients/abc/claim');

      expect(res.status).toBe(400);
    });
  });

  describe('GET /clients/:id/managers', () => {
    it('returns the managers of the client', async () => {
      const managers = [
        { id: 7, name: 'Me', role: Role.MANAGER, disabled: false, assignedAt: new Date(0) },
      ];
      clientsService.getManagers.mockResolvedValue(managers);

      const res = await request(app.getHttpServer()).get('/clients/5/managers');

      expect(res.status).toBe(200);
      expect(res.body).toEqual(asJson(managers));
      expect(clientsService.getManagers).toHaveBeenCalledWith(5, signedInUser);
    });

    it('answers 404 when the service hides the client', async () => {
      clientsService.getManagers.mockRejectedValue(new NotFoundException('Client not found'));

      const res = await request(app.getHttpServer()).get('/clients/5/managers');

      expect(res.status).toBe(404);
    });
  });

  describe('POST /clients/:id/managers', () => {
    const added = {
      id: 9,
      name: 'Zed',
      role: Role.MANAGER,
      disabled: false,
      assignedAt: new Date(0),
    };

    it('adds the user and passes the id, the user id and the caller to the service', async () => {
      clientsService.addManager.mockResolvedValue(added);

      const res = await request(app.getHttpServer())
        .post('/clients/5/managers')
        .send({ userId: 9 });

      expect(res.status).toBe(201);
      expect(res.body).toEqual(asJson(added));
      expect(clientsService.addManager).toHaveBeenCalledWith(5, 9, signedInUser);
    });

    it.each([
      ['a missing userId', {}],
      ['a string userId', { userId: '9' }],
      ['a zero userId', { userId: 0 }],
      ['a negative userId', { userId: -1 }],
      ['a fractional userId', { userId: 1.5 }],
      ['an unknown field', { userId: 9, role: 'ADMIN' }],
    ])('rejects %s with 400', async (_label, body) => {
      const res = await request(app.getHttpServer()).post('/clients/5/managers').send(body);

      expect(res.status).toBe(400);
      expect(clientsService.addManager).not.toHaveBeenCalled();
    });

    it('answers 409 when the user is already assigned', async () => {
      clientsService.addManager.mockRejectedValue(new ConflictException('already'));

      const res = await request(app.getHttpServer())
        .post('/clients/5/managers')
        .send({ userId: 9 });

      expect(res.status).toBe(409);
    });
  });

  describe('DELETE /clients/:id/managers/:userId', () => {
    it('answers 204 without a body and passes both ids and the caller on', async () => {
      clientsService.removeManager.mockResolvedValue(undefined);

      const res = await request(app.getHttpServer()).delete('/clients/5/managers/9');

      expect(res.status).toBe(204);
      expect(res.body).toEqual({});
      expect(clientsService.removeManager).toHaveBeenCalledWith(5, 9, signedInUser);
    });

    it('answers 404 when that user is not assigned', async () => {
      clientsService.removeManager.mockRejectedValue(new NotFoundException('not assigned'));

      const res = await request(app.getHttpServer()).delete('/clients/5/managers/9');

      expect(res.status).toBe(404);
    });

    it('answers 409 when the manager still has open tasks', async () => {
      clientsService.removeManager.mockRejectedValue(
        new ConflictException('This manager still has 2 open task(s) on this client'),
      );

      const res = await request(app.getHttpServer()).delete('/clients/5/managers/9');

      expect(res.status).toBe(409);
      expect(res.body).toHaveProperty('message', expect.stringContaining('open task'));
    });

    it('rejects a non-numeric user id with 400', async () => {
      const res = await request(app.getHttpServer()).delete('/clients/5/managers/abc');

      expect(res.status).toBe(400);
      expect(clientsService.removeManager).not.toHaveBeenCalled();
    });
  });
  describe('DELETE /clients/:id (archive)', () => {
    it('is forbidden for a manager and does not reach the service', async () => {
      const res = await request(app.getHttpServer()).delete('/clients/5');

      expect(res.status).toBe(403);
      expect(clientsService.archiveClient).not.toHaveBeenCalled();
    });

    it('lets an admin archive: 204 without a body, id passed on', async () => {
      asAdmin();
      clientsService.archiveClient.mockResolvedValue(undefined);

      const res = await request(app.getHttpServer()).delete('/clients/5');

      expect(res.status).toBe(204);
      expect(res.text).toBe('');
      expect(clientsService.archiveClient).toHaveBeenCalledWith(5);
    });

    it('answers 404 when the client is missing or already archived', async () => {
      asAdmin();
      clientsService.archiveClient.mockRejectedValue(new NotFoundException('Client not found'));

      const res = await request(app.getHttpServer()).delete('/clients/5');

      expect(res.status).toBe(404);
    });

    it('rejects a non-numeric id with 400', async () => {
      asAdmin();

      const res = await request(app.getHttpServer()).delete('/clients/abc');

      expect(res.status).toBe(400);
      expect(clientsService.archiveClient).not.toHaveBeenCalled();
    });
  });

  describe('POST /clients/:id/restore', () => {
    it('is forbidden for a manager and does not reach the service', async () => {
      const res = await request(app.getHttpServer()).post('/clients/5/restore');

      expect(res.status).toBe(403);
      expect(clientsService.restoreClient).not.toHaveBeenCalled();
    });

    it('lets an admin restore and passes the id and the admin to the service', async () => {
      asAdmin();
      clientsService.restoreClient.mockResolvedValue(aClient);

      const res = await request(app.getHttpServer()).post('/clients/5/restore');

      expect(res.status).toBe(201);
      expect(res.body).toEqual(asJson(aClient));
      expect(clientsService.restoreClient).toHaveBeenCalledWith(5, signedInUser);
    });

    it('answers 409 when the client is not archived', async () => {
      asAdmin();
      clientsService.restoreClient.mockRejectedValue(
        new ConflictException('This client is not archived'),
      );

      const res = await request(app.getHttpServer()).post('/clients/5/restore');

      expect(res.status).toBe(409);
    });

    it('answers 404 when there is no such client', async () => {
      asAdmin();
      clientsService.restoreClient.mockRejectedValue(new NotFoundException('Client not found'));

      const res = await request(app.getHttpServer()).post('/clients/5/restore');

      expect(res.status).toBe(404);
    });

    it('rejects a non-numeric id with 400', async () => {
      asAdmin();

      const res = await request(app.getHttpServer()).post('/clients/abc/restore');

      expect(res.status).toBe(400);
      expect(clientsService.restoreClient).not.toHaveBeenCalled();
    });
  });

  describe('GET /clients/archived', () => {
    it('is forbidden for a manager and does not reach the service', async () => {
      const res = await request(app.getHttpServer()).get('/clients/archived');

      expect(res.status).toBe(403);
      expect(clientsService.getArchivedClients).not.toHaveBeenCalled();
    });

    it('is routed to the archive for an admin, not read as a client id', async () => {
      asAdmin();
      clientsService.getArchivedClients.mockResolvedValue(
        new ClientsPageResponseDto([aClient], 1, 10, 1),
      );

      const res = await request(app.getHttpServer()).get('/clients/archived');

      expect(res.status).toBe(200);
      expect(res.body).toEqual(asJson(new ClientsPageResponseDto([aClient], 1, 10, 1)));
      expect(clientsService.getClientForActor).not.toHaveBeenCalled();
    });

    it('reads page and limit from the query and applies defaults', async () => {
      asAdmin();
      clientsService.getArchivedClients.mockResolvedValue(new ClientsPageResponseDto([], 3, 5, 0));

      await request(app.getHttpServer()).get('/clients/archived?page=3&limit=5');
      await request(app.getHttpServer()).get('/clients/archived');

      expect(clientsService.getArchivedClients.mock.calls[0][0]).toMatchObject({
        page: 3,
        limit: 5,
      });
      expect(clientsService.getArchivedClients.mock.calls[1][0]).toMatchObject({
        page: 1,
        limit: 10,
      });
    });

    it('rejects an invalid limit and unknown parameters with 400', async () => {
      asAdmin();

      const tooBig = await request(app.getHttpServer()).get('/clients/archived?limit=101');
      const unknown = await request(app.getHttpServer()).get('/clients/archived?search=x');

      expect(tooBig.status).toBe(400);
      expect(unknown.status).toBe(400);
      expect(clientsService.getArchivedClients).not.toHaveBeenCalled();
    });
  });

  // The responses used to be the raw Prisma Client. They are mapped through ClientResponseDto now,
  // and the JSON must stay exactly the same.
  describe('response contract: the JSON is the same as the raw Client row', () => {
    const withExtra = { ...aClient, internalNote: 'must not leak' } as Client;

    it.each([
      ['POST /clients', 'post', '/clients', 'createClient', 201],
      ['GET /clients/:id', 'get', '/clients/5', 'getClientForActor', 200],
      ['PATCH /clients/:id', 'patch', '/clients/5', 'updateClient', 200],
      ['POST /clients/:id/claim', 'post', '/clients/5/claim', 'claimClient', 201],
      ['POST /clients/:id/restore', 'post', '/clients/5/restore', 'restoreClient', 201],
    ] as const)('%s', async (_name, method, url, serviceMethod, status) => {
      asAdmin();
      clientsService[serviceMethod].mockResolvedValue(withExtra);
      // claim and restore ignore the body; create and update need a valid one.
      const res = await request(app.getHttpServer())[method](url).send({ name: 'Acme' });

      expect(res.status).toBe(status);
      expect(res.body).toEqual(asJson(aClient));
      expect(Object.keys(res.body as object)).toEqual(Object.keys(aClient));
      expect(res.body).not.toHaveProperty('internalNote');
    });

    it('GET /clients and GET /clients/archived map every item the same way', async () => {
      asAdmin();
      clientsService.getAllClients.mockResolvedValue(
        new ClientsPageResponseDto([withExtra], 1, 10, 1),
      );
      clientsService.getArchivedClients.mockResolvedValue(
        new ClientsPageResponseDto([withExtra], 1, 10, 1),
      );
      const expected = {
        data: [asJson(aClient)],
        meta: { page: 1, limit: 10, total: 1, pages: 1 },
      };

      const list = await request(app.getHttpServer()).get('/clients');
      const archived = await request(app.getHttpServer()).get('/clients/archived');

      expect(list.body).toEqual(expected);
      expect(archived.body).toEqual(expected);
    });
  });
});
