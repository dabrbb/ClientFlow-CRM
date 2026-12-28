import { Injectable } from '@nestjs/common';
import { Invitation, Prisma, Role, User } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

export type InvitationWithAuthor = Prisma.InvitationGetPayload<{
  include: { createdBy: { select: { id: true; name: true } } };
}>;

const withAuthor = {
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.InvitationInclude;

// Neither used nor revoked. The links of someone who is no longer an active admin do not count:
// otherwise a disabled admin could come back through a link they kept.
const open = {
  acceptedAt: null,
  revokedAt: null,
  createdBy: { role: Role.ADMIN, disabledAt: null },
} satisfies Prisma.InvitationWhereInput;

@Injectable()
export class InvitationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  // The earlier open links for this email stop working: the newest one is the one that counts.
  async create(
    data: Pick<Invitation, 'email' | 'role' | 'tokenHash' | 'expiresAt' | 'createdById'>,
  ): Promise<InvitationWithAuthor> {
    return this.prisma.$transaction(async (tx) => {
      await tx.invitation.updateMany({
        where: { email: data.email, acceptedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      return tx.invitation.create({ data, include: withAuthor });
    });
  }

  // Expired ones too, so that an admin sees whom to invite again.
  async findOpen(): Promise<InvitationWithAuthor[]> {
    return this.prisma.invitation.findMany({
      where: open,
      include: withAuthor,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  async findUsable(tokenHash: string, now: Date): Promise<Invitation | null> {
    return this.prisma.invitation.findFirst({
      where: { ...open, tokenHash, expiresAt: { gt: now } },
    });
  }

  async revoke(id: number): Promise<boolean> {
    const { count } = await this.prisma.invitation.updateMany({
      where: { id, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    return count > 0;
  }

  // Null when the invitation was used or revoked in the meantime. Marking it comes first: it locks
  // the row, so of two people who open one link at the same moment the second gets null. If the user
  // cannot be created (the email is taken), the mark is rolled back too.
  async accept(
    { id, email, role }: Pick<Invitation, 'id' | 'email' | 'role'>,
    person: Pick<User, 'name' | 'passwordHash'>,
  ): Promise<User | null> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.invitation.updateMany({
        where: { id, acceptedAt: null, revokedAt: null },
        data: { acceptedAt: new Date() },
      });

      return count > 0 ? tx.user.create({ data: { ...person, email, role } }) : null;
    });
  }
}
