import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Length } from 'class-validator';
import { NoNullCharacter } from 'src/common/validation/no-null-character.decorator';

export class CreateClientDto {
  @ApiProperty({ minLength: 2, maxLength: 100, example: 'Acme Ltd' })
  @IsString()
  @Length(2, 100)
  @NoNullCharacter()
  name!: string;

  @ApiPropertyOptional({ format: 'email', example: 'office@acme.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ minLength: 5, maxLength: 30, example: '+34 600 000 000' })
  @IsOptional()
  @IsString()
  @Length(5, 30)
  @NoNullCharacter()
  phone?: string;
}
