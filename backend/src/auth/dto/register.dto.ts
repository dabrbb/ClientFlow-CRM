import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Length } from 'class-validator';
import { NoNullCharacter } from 'src/common/validation/no-null-character.decorator';
import { NormalizeEmail } from 'src/common/validation/normalize-email';

export class RegisterDto {
  @ApiProperty({ minLength: 2, maxLength: 50, example: 'Anna Petrova' })
  @IsString()
  @Length(2, 50)
  @NoNullCharacter()
  name!: string;

  @ApiProperty({ format: 'email', example: 'anna@example.com' })
  @NormalizeEmail()
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 6, maxLength: 32, example: 'secret123' })
  @IsString()
  @Length(6, 32)
  password!: string;
}
