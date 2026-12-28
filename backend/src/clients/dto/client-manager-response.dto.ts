import { ApiProperty } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { ClientManagerWithUser } from '../clients.repository';

export class ClientManagerResponseDto {
  constructor(link: ClientManagerWithUser) {
    this.id = link.user.id;
    this.name = link.user.name;
    this.role = link.user.role;
    this.disabled = link.user.disabledAt !== null;
    this.assignedAt = link.assignedAt;
  }

  @ApiProperty({ description: 'Id of the user', example: 3 })
  readonly id: number;

  @ApiProperty({ example: 'Anna Petrova' })
  readonly name: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  readonly role: Role;

  @ApiProperty({ description: 'Cannot sign in or be given tasks; replace this manager' })
  readonly disabled: boolean;

  @ApiProperty({ format: 'date-time' })
  readonly assignedAt: Date;
}
