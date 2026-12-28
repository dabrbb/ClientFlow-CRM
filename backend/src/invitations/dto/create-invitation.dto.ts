import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsEnum, ValidateIf } from 'class-validator';
import { IsEmailAddress } from 'src/common/validation/email-address.decorator';
import { NormalizeEmail } from 'src/common/validation/normalize-email';

export class CreateInvitationDto {
  @ApiProperty({ format: 'email', example: 'anna@example.com' })
  @NormalizeEmail()
  @IsEmailAddress()
  email!: string;

  @ApiPropertyOptional({ enum: Role, enumName: 'Role', default: Role.MANAGER })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(Role)
  role: Role = Role.MANAGER;
}
