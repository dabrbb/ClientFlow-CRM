import { Role } from '@prisma/client';
import { Actor, createActor } from './support/actors';
import { E2eApp, startE2eApp } from './support/e2e-app';

interface Page {
  data: { id: number; name: string }[];
  meta: { page: number; limit: number; total: number; pages: number };
}

describe('Lists of clients (e2e)', () => {
  let e2e: E2eApp;
  let admin: Actor;

  beforeAll(async () => {
    e2e = await startE2eApp();
  });

  beforeEach(async () => {
    await e2e.reset();
    admin = await createActor(e2e, 'Admin', Role.ADMIN);
  });

  afterAll(() => e2e?.close());

  const page = async (path: string): Promise<Page> =>
    (await admin.get(path).expect(200)).body as Page;

  describe('paging when many clients share a name and a creation date', () => {
    const TOTAL = 203;

    beforeEach(async () => {
      const createdAt = new Date('2026-01-01T00:00:00Z');
      await e2e.prisma.client.createMany({
        data: Array.from({ length: TOTAL }, (_, i) => ({
          name: `Same ${i % 3}`,
          userId: admin.id,
          createdAt,
        })),
      });
      // A rewritten row moves in the table, so the stored order is not the order of the ids.
      await e2e.prisma.client.updateMany({
        where: { id: { in: Array.from({ length: 40 }, (_, i) => i * 5 + 1) } },
        data: { phone: '12345' },
      });
    });

    it.each([
      '/clients?sort=name&order=asc',
      '/clients?sort=name&order=desc',
      '/clients?sort=createdAt&order=asc',
      '/clients?sort=createdAt&order=desc',
      '/clients/pool?',
    ])('%s shows every client exactly once', async (path) => {
      const ids: number[] = [];
      let pages = 1;
      for (let number = 1; number <= pages; number++) {
        const { data, meta } = await page(`${path}&limit=10&page=${number}`);
        ids.push(...data.map((client) => client.id));
        pages = meta.pages;
      }

      expect(ids).toHaveLength(TOTAL);
      expect(new Set(ids).size).toBe(TOTAL);
    });
  });

  describe('search', () => {
    beforeEach(async () => {
      const clients: [string, string | null, string | null][] = [
        ['Discount 100%', null, null],
        ['Discount 1000', null, null],
        ['Snake_case', 'john_doe@example.com', null],
        ['SnakeXcase', 'johnXdoe@example.com', '+34 600 111'],
        ['Path C:\\dir', null, null],
        ['Привет', null, null],
      ];
      await e2e.prisma.client.createMany({
        data: clients.map(([name, email, phone]) => ({ name, email, phone, userId: admin.id })),
      });
    });

    it.each([
      ['%', ['Discount 100%']],
      ['_', ['Snake_case']],
      ['\\', ['Path C:\\dir']],
      ['100%', ['Discount 100%']],
      ['john_doe', ['Snake_case']],
      ['DISCOUNT', ['Discount 100%', 'Discount 1000']],
      ['+34 600', ['SnakeXcase']],
      ['привет', ['Привет']],
      ["' OR 1=1 --", []],
    ])('%j finds %j', async (search, names) => {
      const { data, meta } = await page(
        `/clients?sort=name&order=asc&search=${encodeURIComponent(search)}`,
      );

      expect(data.map((client) => client.name).sort()).toEqual([...names].sort());
      expect(meta.total).toBe(names.length);
    });
  });
});
