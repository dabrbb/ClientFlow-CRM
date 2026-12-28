import { Injectable } from '@nestjs/common';
import { Client, ClientStatus, Prisma, TaskStatus } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

interface ClientFilters {
  search?: string;
  status?: ClientStatus;
  createdAfter?: Date;
  // Visibility: only clients this user is assigned to. Left undefined, nothing is restricted.
  managerId?: number;
  // A filter chosen by the caller: only clients this user is assigned to. Combined with
  // managerId, never replacing it.
  assignedTo?: number;
}

interface FindAllClientsParams extends ClientFilters {
  skip: number;
  take: number;
  sort: 'name' | 'createdAt';
  order: 'asc' | 'desc';
}

export type PoolClient = Prisma.ClientGetPayload<{
  select: { id: true; name: true; status: true; createdAt: true };
}>;

const managerWithUser = {
  user: { select: { id: true, name: true, role: true, disabledAt: true } },
} satisfies Prisma.ClientManagerInclude;

export type ClientManagerWithUser = Prisma.ClientManagerGetPayload<{
  include: typeof managerWithUser;
}>;

export type ClaimResult = 'claimed' | 'taken' | 'not_found';

export type RestoreResult = 'restored' | 'not_archived' | 'not_found';

// Archived clients are hidden from every query below except the archive ones.
const notArchived = { deletedAt: null } satisfies Prisma.ClientWhereInput;

// Prisma turns `contains` into ILIKE and leaves %, _ and the backslash in the text as they are, so
// PostgreSQL would read them as a pattern: a search for "_" would match every client.
const escapeLike = (text: string): string => text.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class ClientsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private managedBy(userId: number): Prisma.ClientManagerListRelationFilter {
    return { some: { userId } };
  }

  private buildWhere({
    search,
    status,
    createdAfter,
    managerId,
    assignedTo,
  }: ClientFilters): Prisma.ClientWhereInput {
    const where: Prisma.ClientWhereInput = { ...notArchived };

    if (managerId !== undefined) {
      where.managers = this.managedBy(managerId);
    }

    // Its own AND clause, so it cannot overwrite the visibility condition above.
    if (assignedTo !== undefined) {
      where.AND = [{ managers: this.managedBy(assignedTo) }];
    }

    if (search) {
      const contains = escapeLike(search);

      where.OR = [
        {
          name: {
            contains,
            mode: 'insensitive',
          },
        },
        {
          email: {
            contains,
            mode: 'insensitive',
          },
        },
        {
          phone: {
            contains,
            mode: 'insensitive',
          },
        },
      ];
    }

    if (status) {
      where.status = status;
    }

    if (createdAfter) {
      where.createdAt = { gte: createdAfter };
    }

    return where;
  }

  async create(data: Prisma.ClientCreateInput): Promise<Client> {
    return this.prisma.client.create({
      data,
    });
  }

  async findById(id: number, managerId?: number): Promise<Client | null> {
    return this.prisma.client.findFirst({
      where: {
        id,
        ...notArchived,
        ...(managerId !== undefined && { managers: this.managedBy(managerId) }),
      },
    });
  }

  async findAll(params: FindAllClientsParams): Promise<Client[]> {
    const { skip, take, sort, order, ...filters } = params;

    return this.prisma.client.findMany({
      where: this.buildWhere(filters),
      skip,
      take,
      // Equal names or dates have no order of their own in SQL, so a row could repeat on one page and
      // be missing from the next. The id settles ties, in the same direction as the sort.
      orderBy: [{ [sort]: order }, { id: order }],
    });
  }

  async update(id: number, data: Prisma.ClientUpdateInput): Promise<Client> {
    return this.prisma.client.update({
      where: { id },
      data,
    });
  }

  async count(filters: ClientFilters): Promise<number> {
    return this.prisma.client.count({
      where: this.buildWhere(filters),
    });
  }

  // The pool is every client with no manager; it is derived, never stored.
  private readonly poolWhere: Prisma.ClientWhereInput = {
    ...notArchived,
    managers: { none: {} },
  };

  async findPool(params: { skip: number; take: number }): Promise<PoolClient[]> {
    return this.prisma.client.findMany({
      where: this.poolWhere,
      select: { id: true, name: true, status: true, createdAt: true },
      // The id keeps pages stable when several clients share one timestamp.
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip: params.skip,
      take: params.take,
    });
  }

  async countPool(): Promise<number> {
    return this.prisma.client.count({ where: this.poolWhere });
  }

  // Taking a client must be atomic: the primary key (clientId, userId) does not stop two
  // different managers from both being inserted. The row lock makes concurrent claims queue up,
  // so the second one sees the first one's manager and reports 'taken'.
  async claim(clientId: number, userId: number): Promise<ClaimResult> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: number }[]>`
        SELECT "id" FROM "Client" WHERE "id" = ${clientId} AND "deletedAt" IS NULL FOR UPDATE
      `;

      if (locked.length === 0) {
        return 'not_found';
      }

      const managers = await tx.clientManager.count({ where: { clientId } });

      if (managers > 0) {
        return 'taken';
      }

      await tx.clientManager.create({ data: { clientId, userId, assignedById: userId } });

      return 'claimed';
    });
  }

  // Archiving only stamps deletedAt: managers, deals, tasks and notes stay as they are, so a
  // restore brings everything back. Returns false when the client is missing or already archived.
  async archive(id: number): Promise<boolean> {
    const { count } = await this.prisma.client.updateMany({
      where: { id, ...notArchived },
      data: { deletedAt: new Date() },
    });

    return count > 0;
  }

  // The conditional update decides atomically; the existence check only tells apart the two
  // reasons for "nothing restored".
  async restore(id: number): Promise<RestoreResult> {
    const { count } = await this.prisma.client.updateMany({
      where: { id, deletedAt: { not: null } },
      data: { deletedAt: null },
    });

    if (count > 0) {
      return 'restored';
    }

    const exists = await this.prisma.client.count({ where: { id } });

    return exists > 0 ? 'not_archived' : 'not_found';
  }

  // Most recently archived first; id keeps pages stable when several share one timestamp.
  async findArchived(params: { skip: number; take: number }): Promise<Client[]> {
    return this.prisma.client.findMany({
      where: { deletedAt: { not: null } },
      orderBy: [{ deletedAt: 'desc' }, { id: 'desc' }],
      skip: params.skip,
      take: params.take,
    });
  }

  async countArchived(): Promise<number> {
    return this.prisma.client.count({ where: { deletedAt: { not: null } } });
  }

  async isAssigned(clientId: number, userId: number): Promise<boolean> {
    const count = await this.prisma.clientManager.count({ where: { clientId, userId } });

    return count > 0;
  }

  // Tasks that are still being worked on (not DONE or CANCELLED) which a user holds on this
  // client's deals.
  async countOpenTasks(clientId: number, userId: number): Promise<number> {
    return this.prisma.task.count({
      where: {
        assigneeId: userId,
        status: { in: [TaskStatus.TODO, TaskStatus.IN_PROGRESS] },
        deal: { clientId },
      },
    });
  }

  async findManagers(clientId: number): Promise<ClientManagerWithUser[]> {
    return this.prisma.clientManager.findMany({
      where: { clientId },
      include: managerWithUser,
      orderBy: { assignedAt: 'asc' },
    });
  }

  // Returns null when the user is already assigned (skipDuplicates makes that a no-op).
  async addManager(
    clientId: number,
    userId: number,
    assignedById: number,
  ): Promise<ClientManagerWithUser | null> {
    const { count } = await this.prisma.clientManager.createMany({
      data: [{ clientId, userId, assignedById }],
      skipDuplicates: true,
    });

    if (count === 0) {
      return null;
    }

    return this.prisma.clientManager.findUniqueOrThrow({
      where: { clientId_userId: { clientId, userId } },
      include: managerWithUser,
    });
  }

  // Returns false when the user was not assigned. Removing the last manager puts the client back
  // into the pool by itself.
  async removeManager(clientId: number, userId: number): Promise<boolean> {
    const { count } = await this.prisma.clientManager.deleteMany({
      where: { clientId, userId },
    });

    return count > 0;
  }
}
