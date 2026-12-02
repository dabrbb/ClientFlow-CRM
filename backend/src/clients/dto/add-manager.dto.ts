import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsPositive } from 'class-validator';

export class AddManagerDto {
  @ApiProperty({ description: 'Id of any existing user, an admin included', example: 3 })
  @IsInt()
  @IsPositive()
  userId!: number;
}
