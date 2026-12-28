import { ApiPropertyOptional } from '@nestjs/swagger';
import { ClientStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, Length, ValidateIf } from 'class-validator';
import { IsEmailAddress } from 'src/common/validation/email-address.decorator';
import { IsStorableText } from 'src/common/validation/storable-text.decorator';
import { Trim } from 'src/common/validation/trim.decorator';

export class UpdateClientDto {
  // ValidateIf instead of IsOptional: name and status are required columns, so null must be a 400.
  // email and phone are nullable columns, so null (clear the value) stays allowed for them.
  @ApiPropertyOptional({
    description: 'Required column: cannot be null',
    minLength: 2,
    maxLength: 100,
  })
  @ValidateIf((_, value) => value !== undefined)
  @Trim()
  @IsString()
  @Length(2, 100)
  @IsStorableText()
  name?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'email',
    nullable: true,
    description: 'null clears it',
  })
  @IsOptional()
  @IsEmailAddress()
  email?: string;

  @ApiPropertyOptional({
    type: String,
    minLength: 5,
    maxLength: 30,
    nullable: true,
    description: 'null clears it',
  })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(5, 30)
  @IsStorableText()
  phone?: string;

  @ApiPropertyOptional({
    enum: ClientStatus,
    enumName: 'ClientStatus',
    description:
      'Any status may follow any other, LOST included. It is a label only: deals, tasks and ' +
      'access do not depend on it. Required column: cannot be null.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(ClientStatus)
  status?: ClientStatus;
}
