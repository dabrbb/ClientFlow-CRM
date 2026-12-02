import { ApiProperty } from '@nestjs/swagger';
import { Client } from '@prisma/client';
import { PageMetaDto } from 'src/common/swagger/page-meta.dto';
import { ClientResponseDto } from './client-response.dto';

export class ClientsPageResponseDto {
  @ApiProperty({ type: [ClientResponseDto] })
  readonly data: ClientResponseDto[];

  @ApiProperty({ type: PageMetaDto })
  readonly meta: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };

  constructor(clients: Client[], page: number, limit: number, total: number) {
    this.data = clients.map((client) => new ClientResponseDto(client));

    this.meta = {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    };
  }
}
