import { ApiProperty } from '@nestjs/swagger';
import type { ErrorBody } from 'src/common/filters/all-exceptions.filter';

// The schema of the body AllExceptionsFilter sends for every error. `implements ErrorBody` keeps
// it in step with the filter at compile time; error-response.dto.spec.ts checks the property
// names against a real filter output.
export class ErrorResponseDto implements ErrorBody {
  @ApiProperty({ example: 404 })
  statusCode!: number;

  @ApiProperty({ description: 'HTTP reason phrase of the status', example: 'Not Found' })
  error!: string;

  @ApiProperty({
    description:
      'Human-readable text. A list of texts, one per violated rule, for validation errors (400).',
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: 'Client not found',
  })
  message!: string | string[];

  @ApiProperty({ description: 'Request URL, query string included', example: '/clients/5' })
  path!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-02T17:51:13.715Z' })
  timestamp!: string;
}
