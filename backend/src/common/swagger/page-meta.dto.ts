import { ApiProperty } from '@nestjs/swagger';

// Schema of the `meta` object of every paged response (clients, pool, archive, activity).
// Documentation only: the response classes build the object themselves.
export class PageMetaDto {
  @ApiProperty({ description: 'Current page, starting at 1', example: 1 })
  page!: number;

  @ApiProperty({ description: 'Items per page', example: 10 })
  limit!: number;

  @ApiProperty({ description: 'Items on all pages', example: 42 })
  total!: number;

  @ApiProperty({ description: 'Number of pages (not "totalPages")', example: 5 })
  pages!: number;
}
