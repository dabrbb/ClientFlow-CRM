import { Client } from '@prisma/client';
import { ClientResponseDto } from './client-response.dto';

export class ClientsPageResponseDto {
  readonly data: ClientResponseDto[];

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
