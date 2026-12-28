import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { IsStorableText } from 'src/common/validation/storable-text.decorator';
import { Trim } from 'src/common/validation/trim.decorator';

export class InvitationTokenDto {
  @ApiProperty({ description: 'The secret of the invitation link', maxLength: 100 })
  @Trim()
  @IsString()
  @Length(1, 100)
  @IsStorableText()
  token!: string;
}

// The email and the role come from the invitation, so they cannot be chosen here.
export class AcceptInvitationDto extends InvitationTokenDto {
  @ApiProperty({ minLength: 2, maxLength: 50, example: 'Anna Petrova' })
  @Trim()
  @IsString()
  @Length(2, 50)
  @IsStorableText()
  name!: string;

  @ApiProperty({ minLength: 6, maxLength: 32, example: 'secret123' })
  @IsString()
  @Length(6, 32)
  password!: string;
}
