import { ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { User } from '@prisma/client';
import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';

describe('UsersService: disabling users', () => {
  let service: UsersService;

  const repository = {
    findById: jest.fn<Promise<User | null>, [number]>(),
    disable: jest.fn<ReturnType<UsersRepository['disable']>, [number, number]>(),
    enable: jest.fn<Promise<boolean>, [number]>(),
  };
  const user = { id: 5 } as User;

  beforeEach(async () => {
    jest.resetAllMocks();
    repository.findById.mockResolvedValue(user);

    const moduleRef = await Test.createTestingModule({
      providers: [UsersService, { provide: UsersRepository, useValue: repository }],
    }).compile();
    service = moduleRef.get(UsersService);
  });

  it('disables another user and returns the new row', async () => {
    repository.disable.mockResolvedValue('disabled');

    await expect(service.disableUser(5, 1)).resolves.toBe(user);
    expect(repository.disable).toHaveBeenCalledWith(5, 1);
  });

  it('refuses to disable the caller, so an admin cannot lock everyone out', async () => {
    await expect(service.disableUser(1, 1)).rejects.toThrow('You cannot disable yourself');
    expect(repository.disable).not.toHaveBeenCalled();
  });

  it('answers 401 when the caller has just been disabled by another admin', async () => {
    repository.disable.mockResolvedValue('actor_inactive');

    await expect(service.disableUser(5, 1)).rejects.toThrow(UnauthorizedException);
  });

  it('answers 409 when there is nothing to change', async () => {
    repository.disable.mockResolvedValue('unchanged');
    repository.enable.mockResolvedValue(false);

    await expect(service.disableUser(5, 1)).rejects.toThrow(ConflictException);
    await expect(service.enableUser(5)).rejects.toThrow(ConflictException);
  });

  it('answers 404 for a missing user', async () => {
    repository.findById.mockResolvedValue(null);
    repository.disable.mockResolvedValue('unchanged');
    repository.enable.mockResolvedValue(false);

    await expect(service.disableUser(5, 1)).rejects.toThrow(NotFoundException);
    await expect(service.enableUser(5)).rejects.toThrow(NotFoundException);
  });
});
