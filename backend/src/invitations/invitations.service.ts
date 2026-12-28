import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Invitation, User } from '@prisma/client';
import { UsersService } from 'src/users/users.service';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { hashInvitationSecret, newInvitationSecret } from './invitation-secret';
import { InvitationsRepository, InvitationWithAuthor } from './invitations.repository';

export const INVITATION_DAYS = 7;

// One answer for every reason, so nothing is told about a link that does not work.
const notUsable = () =>
  new NotFoundException(
    'This invitation does not work: it has expired, was already used or was revoked. ' +
      'Ask an administrator for a new one',
  );

@Injectable()
export class InvitationsService {
  constructor(
    private readonly invitationsRepository: InvitationsRepository,
    private readonly usersService: UsersService,
  ) {}

  // The only moment when the secret is known: later the database holds just its hash.
  async invite(
    dto: CreateInvitationDto,
    adminId: number,
  ): Promise<{ invitation: InvitationWithAuthor; secret: string }> {
    if (await this.usersService.getUserByEmail(dto.email)) {
      throw new ConflictException('A user with this email already exists');
    }

    const secret = newInvitationSecret();
    const invitation = await this.invitationsRepository.create({
      email: dto.email,
      role: dto.role,
      tokenHash: hashInvitationSecret(secret),
      expiresAt: new Date(Date.now() + INVITATION_DAYS * 24 * 60 * 60 * 1000),
      createdById: adminId,
    });

    return { invitation, secret };
  }

  async getOpen(): Promise<InvitationWithAuthor[]> {
    return this.invitationsRepository.findOpen();
  }

  async revoke(id: number): Promise<void> {
    if (!(await this.invitationsRepository.revoke(id))) {
      throw new NotFoundException('Invitation not found, or already used or revoked');
    }
  }

  async getUsable(secret: string): Promise<Invitation> {
    const invitation = await this.invitationsRepository.findUsable(
      hashInvitationSecret(secret),
      new Date(),
    );

    if (!invitation) {
      throw notUsable();
    }

    return invitation;
  }

  // Takes what getUsable returned.
  async accept(invitation: Invitation, person: Pick<User, 'name' | 'passwordHash'>): Promise<User> {
    const user = await this.invitationsRepository.accept(invitation, person);

    if (!user) {
      throw notUsable();
    }

    return user;
  }
}
