import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';
import { IsEmailAddress } from 'src/common/validation/email-address.decorator';
import { IsStorableText } from 'src/common/validation/storable-text.decorator';
import { Trim } from 'src/common/validation/trim.decorator';

export class CreateClientDto {
  @ApiProperty({ minLength: 2, maxLength: 100, example: 'Acme Ltd' })
  @Trim()
  @IsString()
  @Length(2, 100)
  @IsStorableText()
  name!: string;

  @ApiPropertyOptional({ format: 'email', example: 'office@acme.com' })
  @IsOptional()
  @IsEmailAddress()
  email?: string;

  @ApiPropertyOptional({ minLength: 5, maxLength: 30, example: '+34 600 000 000' })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(5, 30)
  @IsStorableText()
  phone?: string;
}
