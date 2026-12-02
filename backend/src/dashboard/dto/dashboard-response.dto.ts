import { ApiProperty } from '@nestjs/swagger';

export class DashboardResponseDto {
  @ApiProperty({
    description: 'Clients the caller may see (an admin: all active clients, pool included)',
    example: 12,
  })
  clients!: number;

  @ApiProperty({ description: 'Deals in NEW, QUALIFICATION or NEGOTIATION', example: 7 })
  activeDeals!: number;

  @ApiProperty({ description: 'Deals in WON', example: 3 })
  wonDeals!: number;

  @ApiProperty({ description: 'Deals in LOST', example: 2 })
  lostDeals!: number;

  @ApiProperty({
    description:
      "The caller's own TODO or IN_PROGRESS tasks (among those they may see) due in the " +
      'current UTC day',
    example: 4,
  })
  tasksToday!: number;

  @ApiProperty({
    description:
      'Sum of the value of WON deals, rounded to 2 decimals (deals without a value add nothing)',
    example: 10500.5,
  })
  revenue!: number;
}
