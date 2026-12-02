import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

export class GetTasksQueryDto {
  @ApiPropertyOptional({
    type: Boolean,
    description:
      'true: only tasks assigned to the signed-in user, among those they may see. false or ' +
      'absent: every task the caller may see. Only the exact strings "true" and "false" are ' +
      'accepted (anything else is 400).',
  })
  @IsOptional()
  // Only the exact strings "true" and "false" are converted. @Type(() => Boolean) would turn
  // "false" (and any other non-empty string) into true.
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  mine?: boolean;
}
