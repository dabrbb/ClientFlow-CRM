import { ApiProperty } from '@nestjs/swagger';
import { Client, ClientStatus } from '@prisma/client';

// The client exactly as the API has always returned it (every column of the table), but mapped
// field by field: a column added to the schema later is not exposed until it is added here.
// The field order is the order of the columns in schema.prisma.
export class ClientResponseDto {
  @ApiProperty({ example: 5 })
  readonly id: number;

  @ApiProperty({ example: 'Acme Ltd' })
  readonly name: string;

  @ApiProperty({ type: String, nullable: true, example: 'office@acme.com' })
  readonly email: string | null;

  @ApiProperty({ type: String, nullable: true, example: '+34 600 000 000' })
  readonly phone: string | null;

  @ApiProperty({ enum: ClientStatus, enumName: 'ClientStatus' })
  readonly status: ClientStatus;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description:
      'Set only on an archived client; archived clients are visible through the admin archive routes only',
  })
  readonly deletedAt: Date | null;

  @ApiProperty({ format: 'date-time' })
  readonly createdAt: Date;

  @ApiProperty({ format: 'date-time' })
  readonly updatedAt: Date;

  @ApiProperty({
    description: 'Id of the user who created the client. It grants no access.',
    example: 1,
  })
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
