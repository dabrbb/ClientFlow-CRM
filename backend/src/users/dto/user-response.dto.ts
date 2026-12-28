import { ApiProperty } from '@nestjs/swagger';
import { Role, User } from '@prisma/client';

export class UserResponseDto {
  constructor(user: User) {
    this.id = user.id;
    this.name = user.name;
    this.email = user.email;
    this.role = user.role;
    this.disabledAt = user.disabledAt;
    this.createdAt = user.createdAt;
  }

  @ApiProperty({ example: 12 })
  readonly id: number;

  @ApiProperty({ example: 'Anna Petrova' })
  readonly name: string;

  @ApiProperty({ format: 'email', example: 'anna@example.com' })
  readonly email: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  readonly role: Role;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'When the user was disabled; null for an active one',
  })
  readonly disabledAt: Date | null;

  @ApiProperty({ format: 'date-time' })
  readonly createdAt: Date;
}
