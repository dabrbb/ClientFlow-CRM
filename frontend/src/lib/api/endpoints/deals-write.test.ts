import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api/client';
import {
  MAX_DEAL_ID,
  compactCreateDealBody,
  compactUpdateDealBody,
  createDealsApi,
} from '@/lib/api/endpoints/deals';
import { isApiError, type ApiError } from '@/lib/api/errors';
import { deal } from '@/test/fixtures';
import { errorBody, sendJson, startServer, type TestServer } from '@/test/http-server';

interface Seen {
  method: string;
  path: string;
  body: unknown;
}

let server: TestServer;
let api: ReturnType<typeof createDealsApi>;
const seen: Seen[] = [];
// What the next write answers: a status and body, or 'drop' to cut the connection.
let answer: { status: number; body: unknown } | 'drop' = { status: 200, body: deal() };

beforeAll(async () => {
  server = await startServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      seen.push({
        method: req.method ?? '',
        path: new URL(req.url ?? '', 'http://x').pathname,
        body: text ? (JSON.parse(text) as unknown) : undefined,
      });
      if (answer === 'drop') {
        req.socket.destroy();
        return;
      }
      sendJson(res, answer.status, answer.body);
    });
  });
  api = createDealsApi(createApiClient({ baseURL: server.url }));
});

afterAll(async () => {
  await server.close();
});

beforeEach(() => {
  seen.length = 0;
  answer = { status: 200, body: deal() };
});

const failure = async (run: () => Promise<unknown>): Promise<ApiError> => {
  const error = await run().then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!isApiError(error)) throw new Error('expected an ApiError');
  return error;
};

const create = (over: { clientId?: number } = {}) =>
  api.create({ title: 'ab', stage: 'NEW', clientId: 1, ...over });

describe('compactCreateDealBody', () => {
  it('trims the title and keeps stage and client', () => {
    expect(compactCreateDealBody({ title: '  Big deal ', stage: 'NEW', clientId: 3 })).toEqual({
      title: 'Big deal',
      stage: 'NEW',
      clientId: 3,
    });
  });

  it('leaves out a missing value and a missing, null or blank date', () => {
    for (const expectedCloseDate of [undefined, null, '', '   ']) {
      const out = compactCreateDealBody({
        title: 'ab',
        stage: 'NEW',
        clientId: 1,
        expectedCloseDate,
      });
      expect(Object.keys(out).sort()).toEqual(['clientId', 'stage', 'title']);
    }
  });

  it('keeps a real value and a trimmed date', () => {
    expect(
      compactCreateDealBody({
        title: 'ab',
        stage: 'WON',
        clientId: 1,
        value: 3500.5,
        expectedCloseDate: ' 2026-12-31 ',
      }),
    ).toEqual({
      title: 'ab',
      stage: 'WON',
      clientId: 1,
      value: 3500.5,
      expectedCloseDate: '2026-12-31',
    });
  });

  it('is safe to apply twice', () => {
    const once = compactCreateDealBody({ title: ' ab ', stage: 'NEW', clientId: 1, value: 2 });
    expect(compactCreateDealBody(once)).toEqual(once);
  });
});

describe('compactUpdateDealBody', () => {
  it('keeps only the keys given: a missing key stays missing', () => {
    expect(compactUpdateDealBody({})).toEqual({});
    expect(compactUpdateDealBody({ title: ' New ' })).toEqual({ title: 'New' });
    expect(Object.keys(compactUpdateDealBody({ stage: 'WON' }))).toEqual(['stage']);
  });

  it('keeps a null value (clear it) and turns a blank or null date into null', () => {
    expect(compactUpdateDealBody({ value: null })).toEqual({ value: null });
    expect(compactUpdateDealBody({ expectedCloseDate: null })).toEqual({
      expectedCloseDate: null,
    });
    expect(compactUpdateDealBody({ expectedCloseDate: '  ' })).toEqual({
      expectedCloseDate: null,
    });
    expect(compactUpdateDealBody({ expectedCloseDate: ' 2027-01-02 ' })).toEqual({
      expectedCloseDate: '2027-01-02',
    });
  });

  it('drops anything that is not an editable field, the client included', () => {
    const body = { title: 'ab', clientId: 9, id: 4 } as never;
    expect(compactUpdateDealBody(body)).toEqual({ title: 'ab' });
  });

  it('is safe to apply twice', () => {
    const once = compactUpdateDealBody({ title: ' ab ', value: null, expectedCloseDate: '' });
    expect(compactUpdateDealBody(once)).toEqual(once);
  });
});

describe('dealsApi.create over HTTP', () => {
  it('POSTs the compact body to /deals and returns the deal', async () => {
    answer = { status: 201, body: deal({ id: 9, title: 'Made' }) };
    const made = await api.create({ title: ' Made ', stage: 'NEW', clientId: 2, value: 10 });
    expect(made.id).toBe(9);
    expect(seen).toEqual([
      {
        method: 'POST',
        path: '/deals',
        body: { title: 'Made', stage: 'NEW', clientId: 2, value: 10 },
      },
    ]);
  });

  it.each([0, -1, 1.5, Number.NaN, MAX_DEAL_ID + 1])(
    'a bad client id (%s) is rejected before any request',
    async (clientId) => {
      const error = await failure(() => create({ clientId }));
      expect(error.kind).toBe('validation');
      expect(seen).toHaveLength(0);
    },
  );

  it('maps 400, 404 and 403 to their kinds and keeps the validation lines', async () => {
    answer = {
      status: 400,
      body: {
        ...errorBody(400, 'Bad Request', 'x'),
        message: ['title must be a string', 'clientId must be an integer number'],
      },
    };
    const bad = await failure(() => create());
    expect(bad.kind).toBe('validation');
    expect(bad.messages).toEqual(['title must be a string', 'clientId must be an integer number']);

    answer = { status: 404, body: errorBody(404, 'Not Found', 'Client not found') };
    expect((await failure(() => create())).kind).toBe('not_found');
    answer = { status: 403, body: errorBody(403, 'Forbidden', 'no') };
    expect((await failure(() => create())).kind).toBe('forbidden');
  });

  it('never repeats a POST: one 500 is one request', async () => {
    answer = { status: 500, body: errorBody(500, 'Internal Server Error', 'boom') };
    const error = await failure(() => create());
    expect(error.kind).toBe('server');
    expect(seen).toHaveLength(1);
  });

  it('a dropped connection is a network error and is not repeated', async () => {
    answer = 'drop';
    const error = await failure(() => create());
    expect(error.kind).toBe('network');
    expect(seen).toHaveLength(1);
  });
});

describe('dealsApi.update over HTTP', () => {
  it('PATCHes only the given fields to /deals/:id', async () => {
    answer = { status: 200, body: deal({ id: 5, title: 'Renamed' }) };
    const updated = await api.update(5, { title: ' Renamed ', value: null });
    expect(updated.title).toBe('Renamed');
    expect(seen).toEqual([
      { method: 'PATCH', path: '/deals/5', body: { title: 'Renamed', value: null } },
    ]);
  });

  it('a stage alone is a body with the stage alone', async () => {
    await api.update(5, { stage: 'WON' });
    expect(seen[0].body).toEqual({ stage: 'WON' });
  });

  it('an empty body never leaves: no request, a validation error', async () => {
    const error = await failure(() => api.update(5, {}));
    expect(error.kind).toBe('validation');
    expect(error.message).toBe('There is nothing to update.');
    expect(seen).toHaveLength(0);
  });

  it.each([0, -1, 1.5, Number.NaN, MAX_DEAL_ID + 1])(
    'a bad deal id (%s) is rejected before any request',
    async (id) => {
      const error = await failure(() => api.update(id, { title: 'ab' }));
      expect(error.kind).toBe('validation');
      expect(seen).toHaveLength(0);
    },
  );

  it('maps 404 and 409 to their kinds, keeping the API text of the 409', async () => {
    answer = { status: 404, body: errorBody(404, 'Not Found', 'Deal not found') };
    expect((await failure(() => api.update(5, { title: 'ab' }))).kind).toBe('not_found');

    const text = 'A WON deal cannot move to NEW: WON and LOST are final stages';
    answer = { status: 409, body: errorBody(409, 'Conflict', text) };
    const conflict = await failure(() => api.update(5, { stage: 'NEW' }));
    expect(conflict.kind).toBe('conflict');
    expect(conflict.message).toBe(text);
  });
});
