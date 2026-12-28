import { expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import { createInvitationsApi } from '@/lib/api/endpoints/invitations';
import { createUsersApi } from '@/lib/api/endpoints/users';
import { sendJson, startServer } from '@/test/http-server';

it('invitations and user access call the routes of the API', async () => {
  const server = await startServer((_req, res) => sendJson(res, 200, []));
  const client = createApiClient({ baseURL: server.url });
  const invitations = createInvitationsApi(client);
  await invitations.create({ email: 'a@b.co', role: 'ADMIN' });
  await invitations.list();
  await invitations.revoke(4);
  await createUsersApi(client).disable(5);
  await createUsersApi(client).enable(5);
  expect(server.requests.map((request) => `${request.method} ${request.url}`)).toEqual([
    'POST /invitations',
    'GET /invitations',
    'DELETE /invitations/4',
    'POST /users/5/disable',
    'POST /users/5/enable',
  ]);
  await server.close();
});
