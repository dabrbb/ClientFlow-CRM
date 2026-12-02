import { IsEmail, IsOptional, IsString, Length, ValidateIf } from 'class-validator';

export class UpdateClientDto {
  // ValidateIf instead of IsOptional: the name column is required, so null must be a 400.
  // email and phone are nullable columns, so null (clear the value) stays allowed for them.
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(2, 100)
  name?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @Length(5, 30)
  phone?: string;
}
