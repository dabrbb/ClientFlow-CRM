import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { IsEmailAddress } from 'src/common/validation/email-address.decorator';
import { IsStorableText } from 'src/common/validation/storable-text.decorator';
import { NormalizeEmail } from 'src/common/validation/normalize-email';
import { Trim } from 'src/common/validation/trim.decorator';

export class RegisterDto {
  @ApiProperty({ minLength: 2, maxLength: 50, example: 'Anna Petrova' })
  @Trim()
  @IsString()
  @Length(2, 50)
  @IsStorableText()
  name!: string;

  @ApiProperty({ format: 'email', example: 'anna@example.com' })
  @NormalizeEmail()
  @IsEmailAddress()
  email!: string;

  @ApiProperty({ minLength: 6, maxLength: 32, example: 'secret123' })
  @IsString()
  @Length(6, 32)
  password!: string;
}
