import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { BCRYPT_COST, ensureAdmin, SeedPrisma } from './seed-admin';

const ADMIN = { email: 'Admin@Example.com', password: 'correct-horse-battery', name: 'Boss' };

type FindArgs = Parameters<SeedPrisma['user']['findUnique']>[0];
type CreateArgs = Parameters<SeedPrisma['user']['create']>[0];

describe('ensureAdmin', () => {
  // The mock has exactly the two operations the seed may use. If the code called anything else
  // (update, upsert, delete, another model) it would throw a TypeError and fail the test.
  const findUnique = jest.fn<Promise<{ role: Role } | null>, [FindArgs]>();
  const create = jest.fn<Promise<unknown>, [CreateArgs]>();
  const prisma = { user: { findUnique, create } } as unknown as SeedPrisma;

  beforeEach(() => {
    jest.resetAllMocks();
  });

  function uniqueViolation() {
    return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: 'test',
    });
  }

  describe('the user does not exist', () => {
    beforeEach(() => {
      findUnique.mockResolvedValue(null);
      create.mockResolvedValue({ id: 1 });
    });

    it('creates an ADMIN with the given email, name and a bcrypt hash of the password', async () => {
      const result = await ensureAdmin(prisma, ADMIN);

      expect(result).toEqual({ status: 'created' });
      expect(create).toHaveBeenCalledTimes(1);

      const { data } = create.mock.calls[0][0];
      expect(data.email).toBe('Admin@Example.com');
      expect(data.name).toBe('Boss');
      expect(data.role).toBe(Role.ADMIN);
      expect(data.passwordHash).not.toBe(ADMIN.password);
      expect(await bcrypt.compare(ADMIN.password, data.passwordHash)).toBe(true);
    });

    it('hashes with cost 12, like AuthService.acceptInvitation', async () => {
      await ensureAdmin(prisma, ADMIN);

      const { data } = create.mock.calls[0][0];
      expect(BCRYPT_COST).toBe(12);
      expect(bcrypt.getRounds(data.passwordHash)).toBe(12);
    });

    it('stores the plain password nowhere', async () => {
      await ensureAdmin(prisma, ADMIN);

      expect(JSON.stringify(create.mock.calls)).not.toContain(ADMIN.password);
    });

    it('looks the user up by the exact email, selecting only the role', async () => {
      await ensureAdmin(prisma, ADMIN);

      expect(findUnique).toHaveBeenCalledWith({
        where: { email: 'Admin@Example.com' },
        select: { role: true },
      });
    });
  });

  describe('the user already exists: nothing is changed at all', () => {
    it.each([Role.ADMIN, Role.MANAGER])(
      'reports a %s as existing and does not write',
      async (role) => {
        findUnique.mockResolvedValue({ role });

        const result = await ensureAdmin(prisma, ADMIN);

        expect(result).toEqual({ status: 'exists', role });
        expect(create).not.toHaveBeenCalled();
        expect(findUnique).toHaveBeenCalledTimes(1);
      },
    );

    it('does not promote an existing MANAGER', async () => {
      findUnique.mockResolvedValue({ role: Role.MANAGER });

      const result = await ensureAdmin(prisma, ADMIN);

      expect(result).toEqual({ status: 'exists', role: Role.MANAGER });
      expect(create).not.toHaveBeenCalled();
    });
  });

  describe('a parallel run creates the user first (P2002)', () => {
    it('treats the unique violation as "already exists" and reads the winner', async () => {
      findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ role: Role.ADMIN });
      create.mockRejectedValue(uniqueViolation());

      const result = await ensureAdmin(prisma, ADMIN);

      expect(result).toEqual({ status: 'exists', role: Role.ADMIN });
      expect(create).toHaveBeenCalledTimes(1);
      expect(findUnique).toHaveBeenCalledTimes(2);
    });

    it('reports the role the winner really has (an invitation may have won as MANAGER)', async () => {
      findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ role: Role.MANAGER });
      create.mockRejectedValue(uniqueViolation());

      expect(await ensureAdmin(prisma, ADMIN)).toEqual({ status: 'exists', role: Role.MANAGER });
    });

    it('rethrows when the violation is reported but no such user can be found', async () => {
      const error = uniqueViolation();
      findUnique.mockResolvedValue(null);
      create.mockRejectedValue(error);

      await expect(ensureAdmin(prisma, ADMIN)).rejects.toBe(error);
    });
  });

  describe('other failures are not swallowed', () => {
    it('rethrows a non-unique Prisma error without a second lookup', async () => {
      const error = new Prisma.PrismaClientKnownRequestError('Foreign key failed', {
        code: 'P2003',
        clientVersion: 'test',
      });
      findUnique.mockResolvedValue(null);
      create.mockRejectedValue(error);

      await expect(ensureAdmin(prisma, ADMIN)).rejects.toBe(error);
      expect(findUnique).toHaveBeenCalledTimes(1);
    });

    it('rethrows a plain error', async () => {
      const error = new Error('connection refused');
      findUnique.mockResolvedValue(null);
      create.mockRejectedValue(error);

      await expect(ensureAdmin(prisma, ADMIN)).rejects.toBe(error);
    });

    it('rethrows when the lookup itself fails and writes nothing', async () => {
      findUnique.mockRejectedValue(new Error('db down'));

      await expect(ensureAdmin(prisma, ADMIN)).rejects.toThrow('db down');
      expect(create).not.toHaveBeenCalled();
    });
  });
});
