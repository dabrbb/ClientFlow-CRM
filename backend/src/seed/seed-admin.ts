import { Prisma, PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { SeedAdminConfig } from 'src/seed/seed-config';

// The same cost as AuthService.acceptInvitation. It is repeated here on purpose: the seed must not
// depend on, or change, the auth module.
export const BCRYPT_COST = 12;

// The seed may only read and create users. Typing it this narrowly means the code cannot reach
// any other model or operation, and tests can mock exactly what is allowed.
export interface SeedPrisma {
  user: Pick<PrismaClient['user'], 'findUnique' | 'create'>;
}

export type EnsureAdminResult = { status: 'created' } | { status: 'exists'; role: Role };

async function findRole(prisma: SeedPrisma, email: string): Promise<Role | null> {
  const user = await prisma.user.findUnique({ where: { email }, select: { role: true } });

  return user ? user.role : null;
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

// Idempotent: a user that already has this email is left completely untouched (no password,
// role or token change, whatever its role is). Only a missing user is created.
export async function ensureAdmin(
  prisma: SeedPrisma,
  admin: SeedAdminConfig,
): Promise<EnsureAdminResult> {
  const existingRole = await findRole(prisma, admin.email);
  if (existingRole) {
    return { status: 'exists', role: existingRole };
  }

  // Hashed only when the user is really missing: bcrypt is slow on purpose.
  const passwordHash = await bcrypt.hash(admin.password, BCRYPT_COST);

  try {
    await prisma.user.create({
      data: { email: admin.email, name: admin.name, passwordHash, role: Role.ADMIN },
      select: { id: true },
    });
  } catch (error) {
    if (!isUniqueViolation(error)) {
      throw error;
    }

    // A parallel run (or an accepted invitation) created the user between our check and our insert;
    // the unique index rejected the second one. That is the same outcome as "already exists".
    const winnerRole = await findRole(prisma, admin.email);
    if (!winnerRole) {
      throw error;
    }

    return { status: 'exists', role: winnerRole };
  }

  return { status: 'created' };
}
