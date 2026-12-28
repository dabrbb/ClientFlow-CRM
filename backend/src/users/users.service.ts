import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Colleague, Identity, UsersRepository } from './users.repository';
import { Prisma, User } from '@prisma/client';

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async getUserByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findByEmail(email);
  }

  async getUserById(id: number): Promise<User> {
    const user = await this.usersRepository.findById(id);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async createUser(data: Prisma.UserCreateInput): Promise<User> {
    return this.usersRepository.create(data);
  }

  async updateRefreshToken(userId: number, hashedRefreshToken: string | null): Promise<User> {
    return this.usersRepository.updateRefreshToken(userId, hashedRefreshToken);
  }

  // Null for a missing user and for a disabled one: neither may use the API.
  async getActiveIdentity(id: number): Promise<Identity | null> {
    return this.usersRepository.findActiveIdentity(id);
  }

  // The clients and tasks of the user stay as they are; an admin hands them over.
  async disableUser(id: number, actorId: number): Promise<User> {
    if (id === actorId) {
      throw new ConflictException('You cannot disable yourself');
    }

    const outcome = await this.usersRepository.disable(id, actorId);

    if (outcome === 'actor_inactive') {
      throw new UnauthorizedException();
    }

    const user = await this.getUserById(id);

    if (outcome === 'unchanged') {
      throw new ConflictException('This user is already disabled');
    }

    return user;
  }

  async enableUser(id: number): Promise<User> {
    const enabled = await this.usersRepository.enable(id);
    const user = await this.getUserById(id);

    if (!enabled) {
      throw new ConflictException('This user is not disabled');
    }

    return user;
  }

  async getAllUsers(): Promise<User[]> {
    return this.usersRepository.findAll();
  }

  async getColleagues(): Promise<Colleague[]> {
    return this.usersRepository.findAllColleagues();
  }
}
