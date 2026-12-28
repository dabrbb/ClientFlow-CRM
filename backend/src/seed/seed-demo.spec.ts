import { Prisma, Role, TaskStatus } from '@prisma/client';
import { DemoSeedError, seedDemo, SeedDemoPrisma } from './seed-demo';
import { DEMO_CLIENT_EMAILS } from './seed-demo-plan';

const NOW = new Date('2026-12-03T10:30:00.000Z');
const ADMIN_ID = 1;

type Row = { id: number; role: Role };

describe('seedDemo', () => {
  // The mock holds exactly the operations the demo may use. There is no user.create, no
  // update, upsert or delete and no activity log model: calling any of them throws a
  // TypeError and fails the test.
  const userFindUnique = jest.fn<Promise<Row | null>, [Prisma.UserFindUniqueArgs]>();
  const userFindFirst = jest.fn<Promise<{ id: number } | null>, [Prisma.UserFindFirstArgs]>();
  const userFindMany = jest.fn<Promise<{ id: number }[]>, [Prisma.UserFindManyArgs]>();
  const clientFindMany = jest.fn<Promise<{ email: string }[]>, [Prisma.ClientFindManyArgs]>();
  const clientCreate = jest.fn<Promise<unknown>, [Prisma.ClientCreateArgs]>();
  const taskFindFirst = jest.fn<Promise<{ id: number } | null>, [Prisma.TaskFindFirstArgs]>();
  const taskCreate = jest.fn<Promise<unknown>, [Prisma.TaskCreateArgs]>();

  const prisma = {
    user: { findUnique: userFindUnique, findFirst: userFindFirst, findMany: userFindMany },
    client: { findMany: clientFindMany, create: clientCreate },
    task: { findFirst: taskFindFirst, create: taskCreate },
  } as unknown as SeedDemoPrisma;

  const options = { adminEmail: 'admin@example.com', nodeEnv: 'development', now: NOW };

  // The seed always writes the checked form of the input (with `assignee`, never a raw id).
  function createdTasks(): Prisma.TaskCreateInput[] {
    return taskCreate.mock.calls.map((call) => call[0].data as Prisma.TaskCreateInput);
  }

  function managers(...ids: number[]) {
    userFindMany.mockResolvedValue(ids.map((id) => ({ id })));
  }

  beforeEach(() => {
    jest.resetAllMocks();
    userFindUnique.mockResolvedValue({ id: ADMIN_ID, role: Role.ADMIN });
    userFindFirst.mockResolvedValue(null);
    managers();
    clientFindMany.mockResolvedValue([]);
    clientCreate.mockResolvedValue({ id: 100 });
    taskFindFirst.mockResolvedValue(null);
    taskCreate.mockResolvedValue({ id: 200 });
  });

  function everyPrismaCall(): number {
    return [
      userFindUnique,
      userFindFirst,
      userFindMany,
      clientFindMany,
      clientCreate,
      taskFindFirst,
      taskCreate,
    ].reduce((sum, mock) => sum + mock.mock.calls.length, 0);
  }

  describe('production protection (second line of defence)', () => {
    it.each(['production', 'Production', undefined, '', 'staging'])(
      'refuses with NODE_ENV=%p before it reads or writes anything',
      async (nodeEnv) => {
        await expect(seedDemo(prisma, { ...options, nodeEnv })).rejects.toThrow(DemoSeedError);
        await expect(seedDemo(prisma, { ...options, nodeEnv })).rejects.toThrow(
          'never created in production',
        );

        expect(everyPrismaCall()).toBe(0);
      },
    );

    it.each(['development', 'test'])('runs with NODE_ENV=%s', async (nodeEnv) => {
      await expect(seedDemo(prisma, { ...options, nodeEnv })).resolves.toBeDefined();
    });
  });

  describe('which users it uses', () => {
    it('uses the configured e-mail when that user is an ADMIN', async () => {
      userFindUnique.mockResolvedValue({ id: 42, role: Role.ADMIN });

      await seedDemo(prisma, options);

      expect(userFindUnique).toHaveBeenCalledWith({
        where: { email: 'admin@example.com' },
        select: { id: true, role: true },
      });
      expect(userFindFirst).not.toHaveBeenCalled();
      expect(clientCreate.mock.calls[0][0].data.user).toEqual({ connect: { id: 42 } });
    });

    it('falls back to the first existing ADMIN when that e-mail belongs to a MANAGER', async () => {
      userFindUnique.mockResolvedValue({ id: 9, role: Role.MANAGER });
      userFindFirst.mockResolvedValue({ id: 5 });

      await seedDemo(prisma, options);

      expect(userFindFirst).toHaveBeenCalledWith({
        where: { role: Role.ADMIN },
        orderBy: { id: 'asc' },
        select: { id: true },
      });
      expect(clientCreate.mock.calls[0][0].data.user).toEqual({ connect: { id: 5 } });
    });

    it('stops with a clear error when there is no admin at all, and writes nothing', async () => {
      userFindUnique.mockResolvedValue(null);
      userFindFirst.mockResolvedValue(null);

      await expect(seedDemo(prisma, options)).rejects.toThrow('needs an ADMIN user');

      expect(clientFindMany).not.toHaveBeenCalled();
      expect(clientCreate).not.toHaveBeenCalled();
      expect(taskCreate).not.toHaveBeenCalled();
    });

    it('asks for the first three active MANAGER users, lowest id first', async () => {
      await seedDemo(prisma, options);

      expect(userFindMany).toHaveBeenCalledWith({
        where: { role: Role.MANAGER, disabledAt: null },
        orderBy: { id: 'asc' },
        take: 3,
        select: { id: true },
      });
    });
  });

  describe('a fresh database', () => {
    it('creates the 8 clients with the 11 deals, in one nested create per client', async () => {
      managers(11, 12, 13);

      const result = await seedDemo(prisma, options);

      expect(clientCreate).toHaveBeenCalledTimes(8);
      expect(result).toEqual({
        managerCount: 3,
        clientsCreated: 8,
        clientsSkipped: 0,
        created: { managerLinks: 6, deals: 11, dealTasks: 6, notes: 8 },
        personalTasksCreated: 5,
        personalTasksSkipped: 0,
      });
    });

    it('creates the clients by their marker e-mails, the archived one with deletedAt set', async () => {
      managers(11, 12, 13);

      await seedDemo(prisma, options);

      const created = clientCreate.mock.calls.map((call) => call[0].data);
      expect(created.map((data) => data.email)).toEqual([...DEMO_CLIENT_EMAILS]);
      expect(created.filter((data) => data.deletedAt)).toHaveLength(1);
      expect(created.find((data) => data.deletedAt)!.name).toBe('Oldtown Print Shop');
    });

    it('links managers with the admin as the one who assigned them', async () => {
      managers(11, 12, 13);

      await seedDemo(prisma, options);

      const links = clientCreate.mock.calls.flatMap(
        (call) => call[0].data.managers!.create as Prisma.ClientManagerCreateWithoutClientInput[],
      );
      expect(links).toHaveLength(6);
      for (const link of links) {
        expect(link.assignedBy).toEqual({ connect: { id: ADMIN_ID } });
        expect(link.user.connect!.id).not.toBe(ADMIN_ID);
      }
    });

    it('writes only valid assignments: every deal task and note belongs to someone with access', async () => {
      managers(11, 12, 13);

      await seedDemo(prisma, options);

      for (const call of clientCreate.mock.calls) {
        const data = call[0].data;
        const managerIds = (
          data.managers!.create as Prisma.ClientManagerCreateWithoutClientInput[]
        ).map((link) => link.user.connect!.id as number);
        const deals = data.deals!.create as Prisma.DealCreateWithoutClientInput[];

        for (const deal of deals) {
          for (const task of deal.tasks!.create as Prisma.TaskCreateWithoutDealInput[]) {
            expect(managerIds).toContain(task.assignee.connect!.id);
          }
          for (const note of deal.notes!.create as Prisma.NoteCreateWithoutDealInput[]) {
            expect([ADMIN_ID, ...managerIds]).toContain(note.author.connect!.id);
          }
        }
      }
    });

    it('with no managers: no manager links, no deal tasks, the admin writes the notes', async () => {
      const result = await seedDemo(prisma, options);

      expect(result.managerCount).toBe(0);
      expect(result.created).toEqual({ managerLinks: 0, dealTasks: 0, deals: 11, notes: 7 });
      expect(result.personalTasksCreated).toBe(2);
      const taskAssignees = createdTasks().map((data) => data.assignee.connect!.id);
      expect(new Set(taskAssignees)).toEqual(new Set([ADMIN_ID]));
    });

    it('creates the personal tasks without a deal, assigned to the admin and the managers', async () => {
      managers(11, 12);

      await seedDemo(prisma, options);

      const created = createdTasks();
      expect(created).toHaveLength(4);
      expect(created.every((data) => !('deal' in data))).toBe(true);
      expect(created.map((data) => data.assignee.connect!.id).sort()).toEqual([1, 1, 11, 12]);
      expect(created.some((data) => data.status === TaskStatus.CANCELLED)).toBe(true);
    });
  });

  describe('idempotency: nothing is duplicated, nothing is overwritten', () => {
    it('looks for existing demo clients by marker e-mail, archived ones included', async () => {
      await seedDemo(prisma, options);

      const args = clientFindMany.mock.calls[0][0];
      expect(args.where).toEqual({ email: { in: [...DEMO_CLIENT_EMAILS] } });
      expect(JSON.stringify(args)).not.toContain('deletedAt');
    });

    it('creates nothing when every demo client and personal task already exists', async () => {
      managers(11, 12, 13);
      clientFindMany.mockResolvedValue(DEMO_CLIENT_EMAILS.map((email) => ({ email })));
      taskFindFirst.mockResolvedValue({ id: 1 });

      const result = await seedDemo(prisma, options);

      expect(clientCreate).not.toHaveBeenCalled();
      expect(taskCreate).not.toHaveBeenCalled();
      expect(result).toMatchObject({
        clientsCreated: 0,
        clientsSkipped: 8,
        personalTasksCreated: 0,
        personalTasksSkipped: 5,
        created: { managerLinks: 0, deals: 0, dealTasks: 0, notes: 0 },
      });
    });

    it('skips an existing client as a whole and creates only the missing ones', async () => {
      managers(11, 12, 13);
      clientFindMany.mockResolvedValue([
        { email: 'contact@brightwave.example.com' },
        { email: 'info@oldtown-print.example.com' },
      ]);

      const result = await seedDemo(prisma, options);

      const createdEmails = clientCreate.mock.calls.map((call) => call[0].data.email);
      expect(createdEmails).toHaveLength(6);
      expect(createdEmails).not.toContain('contact@brightwave.example.com');
      expect(createdEmails).not.toContain('info@oldtown-print.example.com');
      expect(result.clientsCreated).toBe(6);
      expect(result.clientsSkipped).toBe(2);
      // Only the created clients' records are counted: Brightwave (3 deals) and Oldtown (1) are not.
      expect(result.created.deals).toBe(7);
    });

    it('looks a personal task up by (assignee, title, no deal) and creates only the missing', async () => {
      managers(11);
      taskFindFirst.mockImplementation((args) =>
        Promise.resolve(args.where?.title === 'Review the weekly pipeline' ? { id: 77 } : null),
      );

      const result = await seedDemo(prisma, options);

      expect(taskFindFirst).toHaveBeenCalledWith({
        where: { assigneeId: ADMIN_ID, title: 'Review the weekly pipeline', dealId: null },
        select: { id: true },
      });
      expect(result.personalTasksSkipped).toBe(1);
      expect(result.personalTasksCreated).toBe(2);
      expect(taskCreate.mock.calls.map((call) => call[0].data.title)).not.toContain(
        'Review the weekly pipeline',
      );
    });

    it('never calls anything that could change or remove existing rows', async () => {
      managers(11, 12, 13);

      await seedDemo(prisma, options);

      // The mock has only find* and create: any other call would have thrown. What remains is
      // that the user table is only read.
      expect(userFindUnique).toHaveBeenCalled();
      expect(Object.keys(prisma.user).sort()).toEqual(['findFirst', 'findMany', 'findUnique']);
    });
  });

  describe('failures', () => {
    it('propagates a failing client create, leaving earlier clients as they are', async () => {
      managers(11, 12, 13);
      clientCreate.mockResolvedValueOnce({ id: 1 }).mockResolvedValueOnce({ id: 2 });
      clientCreate.mockRejectedValue(new Error('disk full'));

      await expect(seedDemo(prisma, options)).rejects.toThrow('disk full');

      expect(clientCreate).toHaveBeenCalledTimes(3);
      expect(taskCreate).not.toHaveBeenCalled();
    });

    it('propagates a failing personal task create', async () => {
      taskCreate.mockRejectedValue(new Error('constraint'));

      await expect(seedDemo(prisma, options)).rejects.toThrow('constraint');
    });
  });
});
