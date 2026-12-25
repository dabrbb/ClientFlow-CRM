import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsPositive, Max } from 'class-validator';
import { INT4_MAX } from 'src/common/validation/int4';

export class AddManagerDto {
  @ApiProperty({ description: 'Id of any existing user, an admin included', example: 3 })
  @IsInt()
  @IsPositive()
  @Max(INT4_MAX)
  userId!: number;
}
