import { ApiProperty } from '@nestjs/swagger';
import { DealStage } from '@prisma/client';
import { ClientShortDto } from './client-short.dto';
import { DealWithClient } from '../deals.repository';
import { formatDateOnly } from '../date-only';

export class DealResponseDto {
  @ApiProperty({ example: 8 })
  readonly id: number;

  @ApiProperty({ example: 'Website redesign' })
  readonly title: string;

  @ApiProperty({ type: Number, nullable: true, example: 3500 })
  readonly value: number | null;

  @ApiProperty({ enum: DealStage, enumName: 'DealStage' })
  readonly stage: DealStage;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'YYYY-MM-DD, or null when no date is set',
    example: '2026-12-31',
  })
  readonly expectedCloseDate: string | null;

  @ApiProperty({ format: 'date-time' })
  readonly createdAt: Date;

  @ApiProperty({ format: 'date-time' })
  readonly updatedAt: Date;

  @ApiProperty({ type: ClientShortDto })
  readonly client: ClientShortDto;

  constructor(deal: DealWithClient) {
    this.id = deal.id;
    this.title = deal.title;
    this.value = deal.value;
    this.stage = deal.stage;
    this.expectedCloseDate =
      deal.expectedCloseDate === null ? null : formatDateOnly(deal.expectedCloseDate);
    this.createdAt = deal.createdAt;
    this.updatedAt = deal.updatedAt;

    this.client = new ClientShortDto(deal.client);
  }
}
