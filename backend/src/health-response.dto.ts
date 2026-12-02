import { ApiProperty } from '@nestjs/swagger';

// Documentation-only shape of GET /: AppController returns a plain object.
export class HealthResponseDto {
  @ApiProperty({ example: 'ClientFlow CRM API' })
  name!: string;

  @ApiProperty({ example: 'ok' })
  status!: string;

  @ApiProperty({ example: '1.0.0' })
  version!: string;
}
