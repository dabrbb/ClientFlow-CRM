import { ClientStatus, DealStage, TaskStatus } from '@prisma/client';

// The demo data as a pure description: no database, no randomness. buildDemoPlan() turns the
// templates below into concrete records for the users that exist, and decides which records
// can exist at all. Every rule of the project's access model is enforced here, because the seed
// writes straight to the database and the services' checks do not run:
//
//  - the admin creates every client and is never added to a client's managers (admins see
//    everything without being assigned);
//  - a task with a deal is assigned only to a manager of that deal's client;
//  - a note is written by a manager of the deal's client, or by the admin; never on an
//    archived client (nobody can write there);
//  - with no MANAGER users, the clients that would be managed simply have no manager (they are
//    in the pool), and the tasks with a deal and the manager notes are left out.

// More managers than this are not needed: the templates use three "slots".
export const DEMO_MANAGER_LIMIT = 3;

const DAY_MS = 86_400_000;

export interface DemoParticipants {
  adminId: number;
  // Existing MANAGER users, in a stable order (lowest id first).
  managerIds: readonly number[];
}

export interface DemoNotePlan {
  content: string;
  authorId: number;
  createdAt: Date;
}

export interface DemoDealTaskPlan {
  title: string;
  description: string | null;
  status: TaskStatus;
  dueDate: Date | null;
  assigneeId: number;
  createdAt: Date;
}

export interface DemoDealPlan {
  title: string;
  value: number | null;
  stage: DealStage;
  expectedCloseDate: Date | null;
  createdAt: Date;
  tasks: DemoDealTaskPlan[];
  notes: DemoNotePlan[];
}

export interface DemoClientPlan {
  name: string;
  // The marker: a demo client is recognised by this e-mail, so a rerun never duplicates it.
  email: string;
  phone: string;
  status: ClientStatus;
  createdAt: Date;
  // Set for the one archived client (its soft-delete flag), null otherwise.
  archivedAt: Date | null;
  creatorId: number;
  managerIds: number[];
  deals: DemoDealPlan[];
}

// A task without a deal; found again by (assignee, title).
export interface DemoPersonalTaskPlan {
  title: string;
  description: string | null;
  status: TaskStatus;
  dueDate: Date | null;
  assigneeId: number;
  createdAt: Date;
}

export interface DemoPlan {
  clients: DemoClientPlan[];
  personalTasks: DemoPersonalTaskPlan[];
}

export interface DemoClientsSummary {
  clients: number;
  managerLinks: number;
  deals: number;
  dealTasks: number;
  notes: number;
}

// "today" is 12:00 UTC of the current day, so it always falls inside the UTC day that the
// dashboard's "tasks today" counts, whatever the time of the run.
type Due = { today: true } | { inDays: number } | null;

interface TaskTemplate {
  title: string;
  description?: string;
  status: TaskStatus;
  due: Due;
  // Index into the manager slots; must be one of the client's managerSlots.
  assigneeSlot: number;
  daysAgo: number;
}

interface NoteTemplate {
  content: string;
  authorSlot: number | 'admin';
  daysAgo: number;
}

interface DealTemplate {
  title: string;
  value: number | null;
  stage: DealStage;
  closeInDays: number | null;
  daysAgo: number;
  tasks: TaskTemplate[];
  notes: NoteTemplate[];
}

interface ClientTemplate {
  name: string;
  email: string;
  phone: string;
  status: ClientStatus;
  daysAgo: number;
  archivedDaysAgo?: number;
  // Manager slots. Slot n is the n-th existing manager, wrapping around when there are fewer
  // managers than slots; duplicates collapse into one link.
  managerSlots: number[];
  deals: DealTemplate[];
}

// Fictional companies. The e-mails are on example.com, a domain reserved for documentation,
// and the phone numbers are in the 555-01xx range reserved for fiction.
const CLIENT_TEMPLATES: readonly ClientTemplate[] = [
  {
    name: 'Brightwave Studio',
    email: 'contact@brightwave.example.com',
    phone: '+1 555-0101',
    status: ClientStatus.ACTIVE,
    daysAgo: 60,
    managerSlots: [0],
    deals: [
      {
        title: 'Website redesign',
        value: 12000,
        stage: DealStage.NEGOTIATION,
        closeInDays: 21,
        daysAgo: 45,
        tasks: [
          {
            title: 'Send the revised proposal',
            description: 'Update the scope and the timeline after the kick-off call.',
            status: TaskStatus.TODO,
            due: { inDays: 2 },
            assigneeSlot: 0,
            daysAgo: 6,
          },
        ],
        notes: [
          {
            content:
              'Kick-off call went well. They want to launch before the end of the quarter and need a CMS the marketing team can edit on their own.',
            authorSlot: 0,
            daysAgo: 40,
          },
          {
            content: 'Budget is flexible up to 15k if the scope includes migrating the blog.',
            authorSlot: 0,
            daysAgo: 12,
          },
        ],
      },
      {
        title: 'Brand guidelines',
        value: 3500,
        stage: DealStage.WON,
        closeInDays: -20,
        daysAgo: 55,
        tasks: [
          {
            title: 'Deliver the final brand guidelines',
            status: TaskStatus.DONE,
            due: { inDays: -22 },
            assigneeSlot: 0,
            daysAgo: 50,
          },
        ],
        notes: [],
      },
      {
        title: 'Annual SEO retainer',
        value: 8400,
        stage: DealStage.QUALIFICATION,
        closeInDays: 45,
        daysAgo: 14,
        tasks: [],
        notes: [],
      },
    ],
  },
  {
    name: 'Northwind Logistics',
    email: 'ops@northwind-logistics.example.com',
    phone: '+1 555-0102',
    status: ClientStatus.ACTIVE,
    daysAgo: 52,
    managerSlots: [1],
    deals: [
      {
        title: 'Fleet tracking integration',
        value: 24500,
        stage: DealStage.NEGOTIATION,
        closeInDays: 30,
        daysAgo: 38,
        tasks: [
          {
            title: 'Prepare the pilot report',
            description: 'Collect the numbers from the five pilot vehicles.',
            status: TaskStatus.IN_PROGRESS,
            due: { today: true },
            assigneeSlot: 1,
            daysAgo: 9,
          },
        ],
        notes: [
          {
            content:
              'Their IT lead asked for a security questionnaire before the pilot is extended to the whole fleet.',
            authorSlot: 1,
            daysAgo: 15,
          },
        ],
      },
      {
        title: 'Pilot: 5 vehicles',
        value: 4800,
        stage: DealStage.WON,
        closeInDays: -10,
        daysAgo: 48,
        tasks: [],
        notes: [
          {
            content:
              'Pilot finished two weeks early. The account moves to the managed services team.',
            authorSlot: 'admin',
            daysAgo: 11,
          },
        ],
      },
    ],
  },
  {
    name: 'Cedar & Pine Furniture',
    email: 'hello@cedarpine.example.com',
    phone: '+1 555-0103',
    status: ClientStatus.LEAD,
    daysAgo: 45,
    managerSlots: [2],
    deals: [
      {
        title: 'Online store setup',
        value: 9800,
        stage: DealStage.NEW,
        closeInDays: 30,
        daysAgo: 20,
        tasks: [
          {
            title: 'Call to clarify the requirements',
            status: TaskStatus.TODO,
            due: { inDays: -3 },
            assigneeSlot: 2,
            daysAgo: 8,
          },
        ],
        notes: [
          {
            content: 'The founder prefers a fixed price. Sent two package options by email.',
            authorSlot: 2,
            daysAgo: 7,
          },
        ],
      },
      {
        title: 'Catalog photography',
        value: 2200,
        stage: DealStage.LOST,
        closeInDays: null,
        daysAgo: 30,
        tasks: [],
        notes: [],
      },
    ],
  },
  {
    // The one client that two managers share.
    name: 'Harbor Light Hotel',
    email: 'reservations@harborlight.example.com',
    phone: '+1 555-0104',
    status: ClientStatus.ACTIVE,
    daysAgo: 70,
    managerSlots: [0, 1],
    deals: [
      {
        title: 'Booking engine migration',
        value: 31000,
        stage: DealStage.QUALIFICATION,
        closeInDays: 60,
        daysAgo: 25,
        tasks: [
          {
            title: 'Schedule the discovery workshop',
            status: TaskStatus.TODO,
            due: { inDays: 5 },
            assigneeSlot: 0,
            daysAgo: 4,
          },
        ],
        notes: [
          {
            content:
              'Integration with the legacy booking system is the main risk. A technical call is needed.',
            authorSlot: 0,
            daysAgo: 18,
          },
        ],
      },
      {
        title: 'Staff training workshop',
        value: 1500,
        stage: DealStage.WON,
        closeInDays: -15,
        daysAgo: 40,
        tasks: [
          {
            title: 'Collect the workshop feedback',
            status: TaskStatus.DONE,
            due: { inDays: -16 },
            assigneeSlot: 1,
            daysAgo: 30,
          },
        ],
        notes: [
          {
            content: 'Workshop delivered to 14 staff members, the feedback was very positive.',
            authorSlot: 1,
            daysAgo: 17,
          },
        ],
      },
      {
        title: 'Loyalty app discovery',
        value: null,
        stage: DealStage.NEW,
        closeInDays: null,
        daysAgo: 3,
        tasks: [],
        notes: [],
      },
    ],
  },
  {
    // The archived client: invisible in every list, kept to show the archive.
    name: 'Oldtown Print Shop',
    email: 'info@oldtown-print.example.com',
    phone: '+1 555-0105',
    status: ClientStatus.INACTIVE,
    daysAgo: 90,
    archivedDaysAgo: 10,
    managerSlots: [1],
    deals: [
      {
        title: 'Flyer printing portal',
        value: 1800,
        stage: DealStage.LOST,
        closeInDays: null,
        daysAgo: 60,
        tasks: [],
        notes: [
          {
            content: 'The shop closed its online ordering and moved to a local competitor.',
            authorSlot: 1,
            daysAgo: 55,
          },
        ],
      },
    ],
  },
  // Active clients without a manager (the pool): new leads, no deals yet.
  {
    name: 'Lumen Dental Clinic',
    email: 'frontdesk@lumen-dental.example.com',
    phone: '+1 555-0106',
    status: ClientStatus.LEAD,
    daysAgo: 12,
    managerSlots: [],
    deals: [],
  },
  {
    name: 'Greenfield Farms Co-op',
    email: 'office@greenfield-coop.example.com',
    phone: '+1 555-0107',
    status: ClientStatus.INACTIVE,
    daysAgo: 8,
    managerSlots: [],
    deals: [],
  },
  {
    name: 'Atlas Fitness Group',
    email: 'team@atlasfitness.example.com',
    phone: '+1 555-0108',
    status: ClientStatus.LOST,
    daysAgo: 5,
    managerSlots: [],
    deals: [],
  },
];

interface PersonalTaskTemplate {
  title: string;
  description?: string;
  status: TaskStatus;
  due: Due;
  daysAgo: number;
}

const ADMIN_PERSONAL_TASKS: readonly PersonalTaskTemplate[] = [
  {
    title: 'Review the weekly pipeline',
    description: 'Go through the open deals and the stalled leads.',
    status: TaskStatus.TODO,
    due: { today: true },
    daysAgo: 2,
  },
  {
    title: 'Archive the old lead spreadsheet',
    status: TaskStatus.CANCELLED,
    due: null,
    daysAgo: 20,
  },
];

// One for each of the first three managers, in the order of the managers.
const MANAGER_PERSONAL_TASKS: readonly PersonalTaskTemplate[] = [
  {
    title: 'Prepare the weekly sales summary',
    status: TaskStatus.TODO,
    due: { inDays: 3 },
    daysAgo: 2,
  },
  {
    title: 'Follow up on the open quotes',
    status: TaskStatus.TODO,
    due: { inDays: 1 },
    daysAgo: 3,
  },
  {
    title: 'Review the new lead list',
    status: TaskStatus.IN_PROGRESS,
    due: { inDays: 7 },
    daysAgo: 1,
  },
];

// The markers of the demo clients, the same whatever users exist.
export const DEMO_CLIENT_EMAILS: readonly string[] = CLIENT_TEMPLATES.map(
  (template) => template.email,
);

function daysAgo(now: Date, days: number): Date {
  return new Date(now.getTime() - days * DAY_MS);
}

// A DATE column: midnight UTC of the day `days` from today.
function utcDate(now: Date, days: number): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days));
}

function dueDate(now: Date, due: Due): Date | null {
  if (due === null) {
    return null;
  }
  if ('today' in due) {
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12, 0, 0));
  }

  return new Date(now.getTime() + due.inDays * DAY_MS);
}

export function buildDemoPlan(participants: DemoParticipants, now: Date): DemoPlan {
  const { adminId } = participants;
  const managers = participants.managerIds.slice(0, DEMO_MANAGER_LIMIT);

  const managerFor = (slot: number): number | undefined =>
    managers.length > 0 ? managers[slot % managers.length] : undefined;

  const clients = CLIENT_TEMPLATES.map((template): DemoClientPlan => {
    const archived = template.archivedDaysAgo !== undefined;
    const managerIds = [
      ...new Set(
        template.managerSlots
          .map(managerFor)
          .filter((managerId): managerId is number => managerId !== undefined),
      ),
    ];

    const deals = template.deals.map((deal): DemoDealPlan => {
      const tasks: DemoDealTaskPlan[] = [];
      for (const task of deal.tasks) {
        const assigneeId = managerFor(task.assigneeSlot);
        // No manager to do it: a task with a deal cannot be assigned to anyone else.
        if (assigneeId === undefined) {
          continue;
        }
        tasks.push({
          title: task.title,
          description: task.description ?? null,
          status: task.status,
          dueDate: dueDate(now, task.due),
          assigneeId,
          createdAt: daysAgo(now, task.daysAgo),
        });
      }

      const notes: DemoNotePlan[] = [];
      for (const note of deal.notes) {
        const manager = note.authorSlot === 'admin' ? undefined : managerFor(note.authorSlot);
        // With no manager the admin writes the note, except on an archived client where
        // nobody can write.
        const authorId = manager ?? (archived ? undefined : adminId);
        if (authorId === undefined) {
          continue;
        }
        notes.push({
          content: note.content,
          authorId,
          createdAt: daysAgo(now, note.daysAgo),
        });
      }

      return {
        title: deal.title,
        value: deal.value,
        stage: deal.stage,
        expectedCloseDate: deal.closeInDays === null ? null : utcDate(now, deal.closeInDays),
        createdAt: daysAgo(now, deal.daysAgo),
        tasks,
        notes,
      };
    });

    return {
      name: template.name,
      email: template.email,
      phone: template.phone,
      status: template.status,
      createdAt: daysAgo(now, template.daysAgo),
      archivedAt: archived ? daysAgo(now, template.archivedDaysAgo ?? 0) : null,
      creatorId: adminId,
      managerIds,
      deals,
    };
  });

  const personalTasks: DemoPersonalTaskPlan[] = [
    ...ADMIN_PERSONAL_TASKS.map((task) => ({ task, assigneeId: adminId })),
    ...managers.map((managerId, index) => ({
      task: MANAGER_PERSONAL_TASKS[index],
      assigneeId: managerId,
    })),
  ].map(({ task, assigneeId }) => ({
    title: task.title,
    description: task.description ?? null,
    status: task.status,
    dueDate: dueDate(now, task.due),
    assigneeId,
    createdAt: daysAgo(now, task.daysAgo),
  }));

  return { clients, personalTasks };
}

export function summarizeClients(clients: readonly DemoClientPlan[]): DemoClientsSummary {
  const summary: DemoClientsSummary = {
    clients: clients.length,
    managerLinks: 0,
    deals: 0,
    dealTasks: 0,
    notes: 0,
  };

  for (const client of clients) {
    summary.managerLinks += client.managerIds.length;
    summary.deals += client.deals.length;
    for (const deal of client.deals) {
      summary.dealTasks += deal.tasks.length;
      summary.notes += deal.notes.length;
    }
  }

  return summary;
}
