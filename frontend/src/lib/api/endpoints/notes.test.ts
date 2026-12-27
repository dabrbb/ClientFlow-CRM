import type { IncomingMessage } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import { createNotesApi } from '@/lib/api/endpoints/notes';
import { isApiError } from '@/lib/api/errors';
import { note } from '@/test/fixtures';
import { errorBody, sendJson, startServer, type TestServer } from '@/test/http-server';

const kindOf = (promise: Promise<unknown>) =>
  promise.then(
    () => 'resolved',
    (e: unknown) => (isApiError(e) ? e.kind : 'not an ApiError'),
  );
const readBody = async (req: IncomingMessage) => {
  let raw = '';
  for await (const chunk of req) raw += String(chunk);
  return raw;
};
const BAD_IDS = [0, -1, 1.5, NaN, Infinity, 2_147_483_648];

describe('createNotesApi over HTTP', () => {
  let server: TestServer;
  let api: ReturnType<typeof createNotesApi>;
  let seen: string[] = [];

  beforeAll(async () => {
    server = await startServer(async (req, res) => {
      const url = req.url ?? '';
      seen.push(`${req.method} ${url} ${await readBody(req)}`.trim());
      if (url.includes('/404')) return sendJson(res, 404, errorBody(404, 'Not Found', 'Not found'));
      if (url.includes('/403'))
        return sendJson(res, 403, errorBody(403, 'Forbidden', 'Only the author or an admin'));
      if (url.includes('/500'))
        return sendJson(res, 500, errorBody(500, 'Internal Server Error', 'x'));
      if (req.method === 'DELETE') {
        res.statusCode = 204;
        return res.end();
      }
      return sendJson(res, 200, req.method === 'GET' ? [note()] : note());
    });
    api = createNotesApi(createApiClient({ baseURL: server.url }));
  });
  afterAll(() => server.close());
  beforeEach(() => {
    seen = [];
  });

  it('lists the notes of a deal', async () => {
    await expect(api.list(8)).resolves.toEqual([note()]);
    expect(seen).toEqual(['GET /deals/8/notes']);
  });

  it('adds a note with the text trimmed and its inner line breaks kept', async () => {
    await expect(api.create(8, '  one\ntwo \n')).resolves.toEqual(note());
    expect(seen).toEqual(['POST /deals/8/notes {"content":"one\\ntwo"}']);
  });

  it('changes and deletes a note by its own id', async () => {
    await expect(api.update(4, ' new ')).resolves.toEqual(note());
    await expect(api.remove(4)).resolves.toBeUndefined();
    expect(seen).toEqual(['PATCH /notes/4 {"content":"new"}', 'DELETE /notes/4']);
  });

  it('sends nothing for a bad id or a blank text', async () => {
    for (const id of BAD_IDS) {
      expect(await kindOf(api.list(id))).toBe('validation');
      expect(await kindOf(api.create(id, 'x'))).toBe('validation');
      expect(await kindOf(api.update(id, 'x'))).toBe('validation');
      expect(await kindOf(api.remove(id))).toBe('validation');
    }
    expect(await kindOf(api.update(4, ' '))).toBe('validation');
    expect(await kindOf(api.create(8, ' \n '))).toBe('validation');
    expect(seen).toEqual([]);
  });

  it('reports 403, 404 and 5xx, and never repeats a write by itself', async () => {
    expect(await kindOf(api.update(403, 'x'))).toBe('forbidden');
    expect(await kindOf(api.remove(403))).toBe('forbidden');
    expect(await kindOf(api.remove(404))).toBe('not_found');
    expect(await kindOf(api.list(404))).toBe('not_found');
    expect(await kindOf(api.create(404, 'x'))).toBe('not_found');
    seen = [];
    expect(await kindOf(api.create(500, 'x'))).toBe('server');
    expect(await kindOf(api.remove(500))).toBe('server');
    expect(seen).toHaveLength(2);
  });
});
