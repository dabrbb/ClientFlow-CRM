import { ApiProperty } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { Colleague } from '../users.repository';

// The only user fields a manager may see about a coworker.
export class ColleagueResponseDto {
  constructor(colleague: Colleague) {
    this.id = colleague.id;
    this.name = colleague.name;
    this.role = colleague.role;
  }

  @ApiProperty({ example: 12 })
  readonly id: number;

  @ApiProperty({ example: 'Anna Petrova' })
  readonly name: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  readonly role: Role;
}
