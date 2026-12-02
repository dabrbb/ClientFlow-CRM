import { ApiProperty } from '@nestjs/swagger';
import { Client, ClientStatus } from '@prisma/client';

export class ClientShortDto {
  @ApiProperty({ example: 5 })
  readonly id: number;

  @ApiProperty({ example: 'Acme Ltd' })
  readonly name: string;

  @ApiProperty({ type: String, nullable: true })
  readonly email: string | null;

  @ApiProperty({ type: String, nullable: true })
  readonly phone: string | null;

  @ApiProperty({ enum: ClientStatus, enumName: 'ClientStatus' })
  readonly status: ClientStatus;

  constructor(client: Client) {
    this.id = client.id;
    this.name = client.name;
    this.email = client.email;
    this.phone = client.phone;
    this.status = client.status;
  }
}
