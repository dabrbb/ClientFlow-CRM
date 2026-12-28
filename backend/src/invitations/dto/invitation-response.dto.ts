import { ApiProperty } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { InvitationWithAuthor } from '../invitations.repository';

export class InvitationAuthorDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'Admin' })
  name!: string;
}

export class InvitationResponseDto {
  constructor(invitation: InvitationWithAuthor) {
    this.id = invitation.id;
    this.email = invitation.email;
    this.role = invitation.role;
    this.expiresAt = invitation.expiresAt;
    this.createdAt = invitation.createdAt;
    this.createdBy = { id: invitation.createdBy.id, name: invitation.createdBy.name };
  }

  @ApiProperty({ example: 4 })
  readonly id: number;

  @ApiProperty({ format: 'email', example: 'anna@example.com' })
  readonly email: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  readonly role: Role;

  @ApiProperty({ format: 'date-time', description: 'After this moment the link does not work' })
  readonly expiresAt: Date;

  @ApiProperty({ format: 'date-time' })
  readonly createdAt: Date;

  @ApiProperty({ type: InvitationAuthorDto })
  readonly createdBy: InvitationAuthorDto;
}

export class CreatedInvitationResponseDto extends InvitationResponseDto {
  constructor(invitation: InvitationWithAuthor, secret: string) {
    super(invitation);
    this.token = secret;
  }

  @ApiProperty({
    description:
      'The secret of the link. Shown only in this answer: the database keeps its hash. Whoever ' +
      'has it can create the account, so give it only to the invited person.',
  })
  readonly token: string;
}
