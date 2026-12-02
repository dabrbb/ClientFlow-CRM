import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Length } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ minLength: 2, maxLength: 50, example: 'Anna Petrova' })
  @IsString()
  @Length(2, 50)
  name!: string;

  @ApiProperty({ format: 'email', example: 'anna@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 6, maxLength: 32, example: 'secret123' })
  @IsString()
  @Length(6, 32)
  password!: string;
}
