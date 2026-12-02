import { ApiProperty } from '@nestjs/swagger';
import { Role } from '@prisma/client';

// Schemas for Swagger only: AuthService returns plain objects of these shapes.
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

export class RegisteredUserDto {
  @ApiProperty({ example: 12 })
  id!: number;

  @ApiProperty({ example: 'anna@example.com' })
  email!: string;

  @ApiProperty({ example: 'Anna Petrova' })
  name!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  role!: Role;
}

export class RegisterResponseDto extends AuthTokensResponseDto {
  @ApiProperty({ type: RegisteredUserDto })
  user!: RegisteredUserDto;
}
