import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';
import { IsEmailAddress } from 'src/common/validation/email-address.decorator';
import { NormalizeEmail } from 'src/common/validation/normalize-email';

export class LoginDto {
  @ApiProperty({ format: 'email', example: 'anna@example.com' })
  @NormalizeEmail()
  @IsEmailAddress()
  email!: string;

  @ApiProperty({ example: 'secret123' })
  @IsString()
  password!: string;
}
