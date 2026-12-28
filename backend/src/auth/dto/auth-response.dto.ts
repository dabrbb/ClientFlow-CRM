import { ApiProperty } from '@nestjs/swagger';
import { Invitation, Role } from '@prisma/client';

// Schemas for Swagger only, except InvitationInfoDto: AuthService returns plain objects of these shapes.
export class AuthTokensResponseDto {
  @ApiProperty({ description: 'Short-lived JWT for the Authorization header of every request' })
  accessToken!: string;

  @ApiProperty({
    description:
      'Long-lived JWT, accepted only by POST /auth/refresh. One refresh session per user: ' +
      'signing in again or refreshing invalidates the previous refresh token.',
  })
  refreshToken!: string;
}

export class NewUserDto {
  @ApiProperty({ example: 12 })
  id!: number;

  @ApiProperty({ example: 'anna@example.com' })
  email!: string;

  @ApiProperty({ example: 'Anna Petrova' })
  name!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  role!: Role;
}

export class AcceptInvitationResponseDto extends AuthTokensResponseDto {
  @ApiProperty({ type: NewUserDto })
  user!: NewUserDto;
}

export class InvitationInfoDto {
  constructor({ email, role, expiresAt }: Invitation) {
    this.email = email;
    this.role = role;
    this.expiresAt = expiresAt;
  }

  @ApiProperty({ format: 'email', example: 'anna@example.com' })
  readonly email: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  readonly role: Role;

  @ApiProperty({ format: 'date-time' })
  readonly expiresAt: Date;
}
