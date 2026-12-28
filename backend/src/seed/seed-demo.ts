import { Prisma, PrismaClient, Role } from '@prisma/client';
import { isProductionEnv } from 'src/seed/seed-config';
import {
  buildDemoPlan,
  DEMO_CLIENT_EMAILS,
  DEMO_MANAGER_LIMIT,
  DemoClientPlan,
  DemoClientsSummary,
  DemoPersonalTaskPlan,
  summarizeClients,
} from 'src/seed/seed-demo-plan';

// Writes the demo data described by seed-demo-plan.ts. It only reads and creates:
//  - users are only read (the admin and the existing managers); none is created or changed;
//  - there is no update, upsert or delete, and nothing is written to the activity log;
//  - an existing demo client (found by its marker e-mail, archived ones included) is skipped
//    together with all its deals, tasks and notes, so a rerun never duplicates or overwrites.
// Known limitation: the Client table has no unique e-mail, so two demo runs started at the
// same moment can both create the clients. The demo is a manual one-off command.

// The narrowest view of Prisma the demo needs. Users can only be looked up, never written.
export interface SeedDemoPrisma {
  user: Pick<PrismaClient['user'], 'findUnique' | 'findFirst' | 'findMany'>;
  client: Pick<PrismaClient['client'], 'findMany' | 'create'>;
  task: Pick<PrismaClient['task'], 'findFirst' | 'create'>;
}

export interface SeedDemoOptions {
  // SEED_ADMIN_EMAIL: used when that user is an ADMIN.
  adminEmail: string;
  nodeEnv: string | undefined;
  now?: Date;
}

export interface SeedDemoResult {
  managerCount: number;
  clientsCreated: number;
  clientsSkipped: number;
  // What the created clients brought with them.
  created: Omit<DemoClientsSummary, 'clients'>;
  personalTasksCreated: number;
  personalTasksSkipped: number;
}

export class DemoSeedError extends Error {}

async function findAdminId(prisma: SeedDemoPrisma, adminEmail: string): Promise<number | null> {
  const byEmail = await prisma.user.findUnique({
    where: { email: adminEmail },
    select: { id: true, role: true },
  });
  if (byEmail && byEmail.role === Role.ADMIN) {
    return byEmail.id;
  }

  // The configured e-mail belongs to a non-admin (or nobody): any existing admin will do.
  const firstAdmin = await prisma.user.findFirst({
    where: { role: Role.ADMIN },
    orderBy: { id: 'asc' },
    select: { id: true },
  });

  return firstAdmin ? firstAdmin.id : null;
}

function toCreateInput(client: DemoClientPlan): Prisma.ClientCreateInput {
  return {
    name: client.name,
    email: client.email,
    phone: client.phone,
    status: client.status,
    createdAt: client.createdAt,
    deletedAt: client.archivedAt,
    user: { connect: { id: client.creatorId } },
    managers: {
      create: client.managerIds.map((managerId) => ({
        assignedAt: client.createdAt,
        user: { connect: { id: managerId } },
        assignedBy: { connect: { id: client.creatorId } },
      })),
    },
    deals: {
      create: client.deals.map((deal) => ({
        title: deal.title,
        value: deal.value,
        stage: deal.stage,
        expectedCloseDate: deal.expectedCloseDate,
        createdAt: deal.createdAt,
        tasks: {
          create: deal.tasks.map((task) => ({
            title: task.title,
            description: task.description,
            status: task.status,
            dueDate: task.dueDate,
            createdAt: task.createdAt,
            assignee: { connect: { id: task.assigneeId } },
          })),
        },
        notes: {
          create: deal.notes.map((note) => ({
            content: note.content,
            createdAt: note.createdAt,
            author: { connect: { id: note.authorId } },
          })),
        },
      })),
    },
  };
}

function toPersonalTaskInput(task: DemoPersonalTaskPlan): Prisma.TaskCreateInput {
  return {
    title: task.title,
    description: task.description,
    status: task.status,
    dueDate: task.dueDate,
    createdAt: task.createdAt,
    assignee: { connect: { id: task.assigneeId } },
  };
}

export async function seedDemo(
  prisma: SeedDemoPrisma,
  options: SeedDemoOptions,
): Promise<SeedDemoResult> {
  // A second line of defence: the configuration already refuses demo data in production, and
  // the runner only calls this when it is enabled. If either is ever broken, this still stops.
  if (isProductionEnv(options.nodeEnv)) {
    throw new DemoSeedError('Demo data is never created in production');
  }

  const adminId = await findAdminId(prisma, options.adminEmail);
  if (adminId === null) {
    throw new DemoSeedError(
      'Demo data needs an ADMIN user (a client is always created by an admin), and none exists',
    );
  }

  const managers = await prisma.user.findMany({
    where: { role: Role.MANAGER, disabledAt: null },
    orderBy: { id: 'asc' },
    take: DEMO_MANAGER_LIMIT,
    select: { id: true },
  });

  const plan = buildDemoPlan(
    { adminId, managerIds: managers.map((manager) => manager.id) },
    options.now ?? new Date(),
  );

  // No filter on deletedAt: an archived demo client still counts as present.
  const existing = await prisma.client.findMany({
    where: { email: { in: [...DEMO_CLIENT_EMAILS] } },
    select: { email: true },
  });
  const existingEmails = new Set(existing.map((client) => client.email));

  const missing = plan.clients.filter((client) => !existingEmails.has(client.email));

  // One nested create per client: the client with its managers, deals, tasks and notes is
  // written atomically, so a failure never leaves half a client.
  for (const client of missing) {
    await prisma.client.create({ data: toCreateInput(client), select: { id: true } });
  }

  let personalTasksCreated = 0;
  let personalTasksSkipped = 0;
  for (const task of plan.personalTasks) {
    const found = await prisma.task.findFirst({
      where: { assigneeId: task.assigneeId, title: task.title, dealId: null },
      select: { id: true },
    });
    if (found) {
      personalTasksSkipped += 1;
      continue;
    }

    await prisma.task.create({ data: toPersonalTaskInput(task), select: { id: true } });
    personalTasksCreated += 1;
  }

  const { clients: clientsCreated, ...created } = summarizeClients(missing);

  return {
    managerCount: managers.length,
    clientsCreated,
    clientsSkipped: plan.clients.length - missing.length,
    created,
    personalTasksCreated,
    personalTasksSkipped,
  };
}
