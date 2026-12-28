import { Injectable } from '@nestjs/common';
import { Prisma, User } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

export type Colleague = Prisma.UserGetPayload<{
  select: { id: true; name: true; role: true };
}>;

export type Identity = Prisma.UserGetPayload<{ select: { email: true; role: true } }>;

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { email },
    });
  }

  async findById(id: number): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { id },
    });
  }

  async create(data: Prisma.UserCreateInput): Promise<User> {
    return this.prisma.user.create({
      data,
    });
  }

  async updateRefreshToken(userId: number, hashedRefreshToken: string | null): Promise<User> {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        hashedRefreshToken,
      },
    });
  }

  // Runs on every request with an access token, so it reads as little as possible.
  async findActiveIdentity(id: number): Promise<Identity | null> {
    return this.prisma.user.findFirst({
      where: { id, disabledAt: null },
      select: { email: true, role: true },
    });
  }

  // Locks the active admins first: of two admins who disable each other at the same moment the
  // second one waits, finds itself disabled and is refused, so one admin always stays.
  // The lock is the one a plain update takes, so writing rows that refer to them is not blocked.
  async disable(id: number, actorId: number): Promise<'disabled' | 'unchanged' | 'actor_inactive'> {
    return this.prisma.$transaction(async (tx) => {
      const admins = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM "User" WHERE role = 'ADMIN' AND "disabledAt" IS NULL
        ORDER BY id FOR NO KEY UPDATE
      `;

      if (!admins.some((admin) => admin.id === actorId)) {
        return 'actor_inactive';
      }

      const { count } = await tx.user.updateMany({
        where: { id, disabledAt: null },
        data: { disabledAt: new Date(), hashedRefreshToken: null },
      });

      return count > 0 ? 'disabled' : 'unchanged';
    });
  }

  // Clears the refresh token too: a sign-in that was running while the user was disabled may have
  // stored one, and it must not come back to life.
  async enable(id: number): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: { id, disabledAt: { not: null } },
      data: { disabledAt: null, hashedRefreshToken: null },
    });

    return count > 0;
  }

  // The people work can be given to, so a disabled user is left out.
  // Selects only public fields, so the password hash never leaves this layer.
  async findAllColleagues(): Promise<Colleague[]> {
    return this.prisma.user.findMany({
      where: { disabledAt: null },
      select: { id: true, name: true, role: true },
      orderBy: { name: 'asc' },
    });
  }

  async findAll(): Promise<User[]> {
    return this.prisma.user.findMany({
      orderBy: {
        createdAt: 'desc',
      },
    });
  }
}
