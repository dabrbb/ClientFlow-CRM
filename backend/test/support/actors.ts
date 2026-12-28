import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import type { E2eApp } from './e2e-app';

export interface Actor {
  id: number;
  get: (path: string) => request.Test;
  post: (path: string, body?: object) => request.Test;
  patch: (path: string, body: object) => request.Test;
  delete: (path: string) => request.Test;
}

// A user written straight to the table, with a valid access token. It has no password: to sign
// in through the API use createAccount.
export async function createActor(e2e: E2eApp, name: string, role: Role): Promise<Actor> {
  const email = `${name.toLowerCase()}@staff.example.com`;
  const { id } = await e2e.prisma.user.create({
    data: { name, email, role, passwordHash: 'unused' },
  });
  const token = await e2e.app
    .get(JwtService, { strict: false })
    .signAsync({ sub: id, email, role });

  const send = (method: 'get' | 'post' | 'patch' | 'delete', path: string) =>
    request(e2e.app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`);

  return {
    id,
    get: (path) => send('get', path),
    post: (path, body) => send('post', path).send(body),
    patch: (path, body) => send('patch', path).send(body),
    delete: (path) => send('delete', path),
  };
}

export const idOf = (response: { body: unknown }): number => (response.body as { id: number }).id;

export const idsOf = (rows: unknown): number[] => (rows as { id: number }[]).map((row) => row.id);

export interface Workspace {
  admin: Actor;
  /** Works with the client. */
  anna: Actor;
  /** Has nothing to do with the client. */
  boris: Actor;
  clientId: number;
  dealId: number;
  taskId: number;
  noteId: number;
}

// One client of Anna's with a deal, a task and a note, made through the API.
export async function createWorkspace(e2e: E2eApp): Promise<Workspace> {
  const admin = await createActor(e2e, 'Admin', Role.ADMIN);
  const anna = await createActor(e2e, 'Anna', Role.MANAGER);
  const boris = await createActor(e2e, 'Boris', Role.MANAGER);

  const clientId = idOf(
    await admin
      .post('/clients', { name: 'Acme', email: 'office@acme.example.com', phone: '+34 600 000' })
      .expect(201),
  );
  await anna.post(`/clients/${clientId}/claim`).expect(201);
  const dealId = idOf(await anna.post('/deals', { title: 'Website', clientId }).expect(201));
  const taskId = idOf(
    await anna.post('/tasks', { title: 'Call', assigneeId: anna.id, dealId }).expect(201),
  );
  const noteId = idOf(
    await anna.post(`/deals/${dealId}/notes`, { content: 'Asked for a discount' }).expect(201),
  );

  return { admin, anna, boris, clientId, dealId, taskId, noteId };
}

export interface Account {
  name: string;
  email: string;
  password: string;
}

// A user who can sign in. The cheap hash keeps the tests fast; the real cost is checked where an
// account is made from an invitation.
export const createAccount = async (
  e2e: E2eApp,
  { name, email, password }: Account,
  role: Role = Role.MANAGER,
): Promise<number> => {
  const passwordHash = await bcrypt.hash(password, 4);
  return (await e2e.prisma.user.create({ data: { name, email, role, passwordHash } })).id;
};
