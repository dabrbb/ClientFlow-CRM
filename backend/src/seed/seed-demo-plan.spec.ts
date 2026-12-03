import { ClientStatus, DealStage, TaskStatus } from '@prisma/client';
import { isEmail } from 'class-validator';
import { utcDayRange } from 'src/dashboard/utc-day';
import {
  buildDemoPlan,
  DEMO_CLIENT_EMAILS,
  DemoClientPlan,
  DemoPlan,
  summarizeClients,
} from './seed-demo-plan';

const NOW = new Date('2026-12-03T10:30:00.000Z');
const ADMIN_ID = 1;
const ALL_MANAGERS = [11, 12, 13];

function planFor(managerCount: number, now: Date = NOW): DemoPlan {
  return buildDemoPlan({ adminId: ADMIN_ID, managerIds: ALL_MANAGERS.slice(0, managerCount) }, now);
}

function clientByName(plan: DemoPlan, name: string): DemoClientPlan {
  const client = plan.clients.find((candidate) => candidate.name === name);
  if (!client) {
    throw new Error(`no demo client ${name}`);
  }

  return client;
}

// "Pool" = an active (not archived) client with no manager.
function poolClients(plan: DemoPlan): DemoClientPlan[] {
  return plan.clients.filter(
    (client) => client.archivedAt === null && client.managerIds.length === 0,
  );
}

describe('buildDemoPlan', () => {
  describe.each([0, 1, 2, 3])('with %i manager(s)', (managerCount) => {
    const managers = ALL_MANAGERS.slice(0, managerCount);
    const plan = planFor(managerCount);

    it('always describes 8 clients and 11 deals', () => {
      expect(plan.clients).toHaveLength(8);
      expect(summarizeClients(plan.clients).deals).toBe(11);
    });

    it('has the documented size', () => {
      const summary = summarizeClients(plan.clients);
      const expected = {
        0: { managerLinks: 0, dealTasks: 0, notes: 7, personalTasks: 2 },
        1: { managerLinks: 5, dealTasks: 6, notes: 8, personalTasks: 3 },
        2: { managerLinks: 6, dealTasks: 6, notes: 8, personalTasks: 4 },
        3: { managerLinks: 6, dealTasks: 6, notes: 8, personalTasks: 5 },
      }[managerCount] as Record<string, number>;

      expect({
        managerLinks: summary.managerLinks,
        dealTasks: summary.dealTasks,
        notes: summary.notes,
        personalTasks: plan.personalTasks.length,
      }).toEqual(expected);
    });

    it('never adds the admin to a client as a manager', () => {
      for (const client of plan.clients) {
        expect(client.managerIds).not.toContain(ADMIN_ID);
        for (const managerId of client.managerIds) {
          expect(managers).toContain(managerId);
        }
        expect(new Set(client.managerIds).size).toBe(client.managerIds.length);
      }
    });

    it('has the admin create every client', () => {
      for (const client of plan.clients) {
        expect(client.creatorId).toBe(ADMIN_ID);
      }
    });

    it("assigns a task with a deal only to a manager of that deal's client", () => {
      for (const client of plan.clients) {
        for (const deal of client.deals) {
          for (const task of deal.tasks) {
            expect(client.managerIds).toContain(task.assigneeId);
            expect(task.assigneeId).not.toBe(ADMIN_ID);
          }
        }
      }
    });

    it('lets only the admin or a manager of the client write a note, never on an archived client as admin', () => {
      for (const client of plan.clients) {
        for (const deal of client.deals) {
          for (const note of deal.notes) {
            const allowed = [ADMIN_ID, ...client.managerIds];
            expect(allowed).toContain(note.authorId);
            if (client.archivedAt !== null) {
              expect(note.authorId).not.toBe(ADMIN_ID);
            }
          }
        }
      }
    });

    it('gives the admin 2 personal tasks and each manager exactly 1, for themselves', () => {
      const byAssignee = new Map<number, number>();
      for (const task of plan.personalTasks) {
        byAssignee.set(task.assigneeId, (byAssignee.get(task.assigneeId) ?? 0) + 1);
      }

      expect(byAssignee.get(ADMIN_ID)).toBe(2);
      for (const managerId of managers) {
        expect(byAssignee.get(managerId)).toBe(1);
      }
      expect(byAssignee.size).toBe(1 + managerCount);
    });

    it('keeps the archived client out of the pool and flags it as archived', () => {
      const archived = plan.clients.filter((client) => client.archivedAt !== null);

      expect(archived).toHaveLength(1);
      expect(archived[0].name).toBe('Oldtown Print Shop');
      expect(poolClients(plan)).not.toContain(archived[0]);
      expect(archived[0].archivedAt!.getTime()).toBeGreaterThanOrEqual(
        archived[0].createdAt.getTime(),
      );
    });

    it('has the documented number of pool clients (7 with no managers, otherwise 3)', () => {
      expect(poolClients(plan)).toHaveLength(managerCount === 0 ? 7 : 3);
    });

    it('never puts deals, tasks or notes on the three always-pool leads', () => {
      for (const name of ['Lumen Dental Clinic', 'Greenfield Farms Co-op', 'Atlas Fitness Group']) {
        expect(clientByName(plan, name).deals).toEqual([]);
        expect(clientByName(plan, name).managerIds).toEqual([]);
      }
    });
  });

  describe('how the managers are spread', () => {
    it('0 managers: nobody is assigned, no task has a deal, the admin writes every note', () => {
      const plan = planFor(0);

      expect(plan.clients.every((client) => client.managerIds.length === 0)).toBe(true);
      expect(summarizeClients(plan.clients).dealTasks).toBe(0);
      const notes = plan.clients.flatMap((client) => client.deals.flatMap((deal) => deal.notes));
      expect(notes.every((note) => note.authorId === ADMIN_ID)).toBe(true);
      expect(clientByName(plan, 'Oldtown Print Shop').deals[0].notes).toEqual([]);
    });

    it('1 manager: all five managed clients are his, the shared client is not shared', () => {
      const plan = planFor(1);

      for (const name of [
        'Brightwave Studio',
        'Northwind Logistics',
        'Cedar & Pine Furniture',
        'Harbor Light Hotel',
        'Oldtown Print Shop',
      ]) {
        expect(clientByName(plan, name).managerIds).toEqual([11]);
      }
    });

    it('2 managers: the third slot wraps around, the shared client has both', () => {
      const plan = planFor(2);

      expect(clientByName(plan, 'Brightwave Studio').managerIds).toEqual([11]);
      expect(clientByName(plan, 'Northwind Logistics').managerIds).toEqual([12]);
      expect(clientByName(plan, 'Cedar & Pine Furniture').managerIds).toEqual([11]);
      expect(clientByName(plan, 'Harbor Light Hotel').managerIds).toEqual([11, 12]);
      expect(clientByName(plan, 'Oldtown Print Shop').managerIds).toEqual([12]);
    });

    it('3 managers: each single client has its own manager, the shared one has two', () => {
      const plan = planFor(3);

      expect(clientByName(plan, 'Brightwave Studio').managerIds).toEqual([11]);
      expect(clientByName(plan, 'Northwind Logistics').managerIds).toEqual([12]);
      expect(clientByName(plan, 'Cedar & Pine Furniture').managerIds).toEqual([13]);
      expect(clientByName(plan, 'Harbor Light Hotel').managerIds).toEqual([11, 12]);
      expect(clientByName(plan, 'Oldtown Print Shop').managerIds).toEqual([12]);
    });

    it('uses at most three managers however many exist', () => {
      const plan = buildDemoPlan({ adminId: ADMIN_ID, managerIds: [11, 12, 13, 14, 15] }, NOW);
      const used = new Set(plan.clients.flatMap((client) => client.managerIds));

      expect([...used].sort()).toEqual([11, 12, 13]);
      expect(plan.personalTasks.filter((task) => task.assigneeId !== ADMIN_ID)).toHaveLength(3);
    });
  });

  describe('the data is valid for the real API rules', () => {
    const plan = planFor(3);

    it('has unique, valid markers on example.com that match DEMO_CLIENT_EMAILS', () => {
      const emails = plan.clients.map((client) => client.email);

      expect(new Set(emails).size).toBe(8);
      expect(emails).toEqual([...DEMO_CLIENT_EMAILS]);
      for (const email of emails) {
        expect(isEmail(email)).toBe(true);
        expect(email.endsWith('.example.com')).toBe(true);
      }
    });

    it('respects the DTO length limits', () => {
      for (const client of plan.clients) {
        expect(client.name.length).toBeGreaterThanOrEqual(2);
        expect(client.name.length).toBeLessThanOrEqual(100);
        expect(client.phone.length).toBeGreaterThanOrEqual(5);
        expect(client.phone.length).toBeLessThanOrEqual(30);
        for (const deal of client.deals) {
          expect(deal.title.length).toBeGreaterThanOrEqual(2);
          expect(deal.title.length).toBeLessThanOrEqual(100);
          for (const task of deal.tasks) {
            expect(task.title.length).toBeGreaterThanOrEqual(2);
            expect(task.title.length).toBeLessThanOrEqual(100);
            if (task.description !== null) {
              expect(task.description.length).toBeGreaterThanOrEqual(2);
              expect(task.description.length).toBeLessThanOrEqual(1000);
            }
          }
          for (const note of deal.notes) {
            expect(note.content).toBe(note.content.trim());
            expect(note.content.length).toBeGreaterThanOrEqual(1);
            expect(note.content.length).toBeLessThanOrEqual(5000);
          }
        }
      }
      for (const task of plan.personalTasks) {
        expect(task.title.length).toBeGreaterThanOrEqual(2);
        expect(task.title.length).toBeLessThanOrEqual(100);
      }
    });

    it('has positive deal values with at most two decimals, or none', () => {
      for (const deal of plan.clients.flatMap((client) => client.deals)) {
        if (deal.value !== null) {
          expect(deal.value).toBeGreaterThan(0);
          expect(Math.round(deal.value * 100) / 100).toBe(deal.value);
        }
      }
    });

    it('covers every client status, deal stage and task status', () => {
      const clientStatuses = new Set(plan.clients.map((client) => client.status));
      const deals = plan.clients.flatMap((client) => client.deals);
      const taskStatuses = new Set([
        ...deals.flatMap((deal) => deal.tasks.map((task) => task.status)),
        ...plan.personalTasks.map((task) => task.status),
      ]);

      expect(clientStatuses).toEqual(new Set(Object.values(ClientStatus)));
      expect(new Set(deals.map((deal) => deal.stage))).toEqual(new Set(Object.values(DealStage)));
      expect(taskStatuses).toEqual(new Set(Object.values(TaskStatus)));
    });

    it('gives the won deals a value (the dashboard revenue is not zero)', () => {
      const won = plan.clients
        .flatMap((client) => client.deals)
        .filter((deal) => deal.stage === DealStage.WON);

      expect(won.length).toBeGreaterThan(0);
      expect(won.every((deal) => deal.value !== null && deal.value > 0)).toBe(true);
    });

    it('has a single "due today" deal task and one for the admin, inside the current UTC day', () => {
      const { from, before } = utcDayRange(NOW);
      const inToday = (date: Date | null) =>
        date !== null && date.getTime() >= from.getTime() && date.getTime() < before.getTime();

      const dealTasks = plan.clients.flatMap((client) =>
        client.deals.flatMap((deal) => deal.tasks),
      );

      expect(dealTasks.filter((task) => inToday(task.dueDate))).toHaveLength(1);
      expect(plan.personalTasks.filter((task) => inToday(task.dueDate))).toHaveLength(1);
    });

    it('keeps "today" inside the UTC day at any time of the run', () => {
      for (const iso of [
        '2026-12-03T00:00:00.000Z',
        '2026-12-03T12:00:00.000Z',
        '2026-12-03T23:59:59.999Z',
      ]) {
        const now = new Date(iso);
        const { from, before } = utcDayRange(now);
        const today = planFor(3, now).personalTasks.find(
          (task) => task.title === 'Review the weekly pipeline',
        );

        expect(today!.dueDate!.getTime()).toBeGreaterThanOrEqual(from.getTime());
        expect(today!.dueDate!.getTime()).toBeLessThan(before.getTime());
      }
    });

    it('has one overdue open task and one open task in the future (a dashboard with variety)', () => {
      const open = plan.clients
        .flatMap((client) => client.deals.flatMap((deal) => deal.tasks))
        .filter((task) => task.status === TaskStatus.TODO && task.dueDate !== null);

      expect(open.some((task) => task.dueDate!.getTime() < NOW.getTime())).toBe(true);
      expect(open.some((task) => task.dueDate!.getTime() > NOW.getTime())).toBe(true);
    });

    it('stores expectedCloseDate as a date at midnight UTC', () => {
      for (const deal of plan.clients.flatMap((client) => client.deals)) {
        if (deal.expectedCloseDate !== null) {
          expect(deal.expectedCloseDate.getUTCHours()).toBe(0);
          expect(deal.expectedCloseDate.getUTCMinutes()).toBe(0);
        }
      }
    });

    it('never puts a record in the future or before its parent was created', () => {
      for (const client of plan.clients) {
        expect(client.createdAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
        for (const deal of client.deals) {
          expect(deal.createdAt.getTime()).toBeGreaterThanOrEqual(client.createdAt.getTime());
          expect(deal.createdAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
          for (const child of [...deal.tasks, ...deal.notes]) {
            expect(child.createdAt.getTime()).toBeGreaterThanOrEqual(deal.createdAt.getTime());
            expect(child.createdAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
          }
        }
      }
    });
  });

  describe('purity', () => {
    it('is deterministic for the same input', () => {
      expect(planFor(2)).toEqual(planFor(2));
    });

    it('moves only the dates when "now" changes', () => {
      const later = new Date(NOW.getTime() + 7 * 86_400_000);
      const strip = (plan: DemoPlan): unknown =>
        JSON.parse(
          JSON.stringify(plan, (key, value: unknown) =>
            typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) ? 'DATE' : value,
          ),
        ) as unknown;

      expect(strip(planFor(3, later))).toEqual(strip(planFor(3, NOW)));
    });

    it('does not modify the participants it is given', () => {
      const participants = { adminId: ADMIN_ID, managerIds: [11, 12, 13, 14] };
      const copy = JSON.parse(JSON.stringify(participants)) as typeof participants;

      buildDemoPlan(participants, NOW);

      expect(participants).toEqual(copy);
    });
  });
});
