import { Client, ClientStatus } from '@prisma/client';

// The client exactly as the API has always returned it (every column of the table), but mapped
// field by field: a column added to the schema later is not exposed until it is added here.
// The field order is the order of the columns in schema.prisma.
export class ClientResponseDto {
  readonly id: number;
  readonly name: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly status: ClientStatus;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly userId: number;

  constructor(client: Client) {
    this.id = client.id;
    this.name = client.name;
    this.email = client.email;
    this.phone = client.phone;
    this.status = client.status;
    this.deletedAt = client.deletedAt;
    this.createdAt = client.createdAt;
    this.updatedAt = client.updatedAt;
    this.userId = client.userId;
  }
}
