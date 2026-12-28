import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import { IsStorableText } from 'src/common/validation/storable-text.decorator';

// Used for both create and update: a note has only one editable field, and it is required.
export class NoteContentDto {
  // Trimmed before validation, so a whitespace-only note is rejected.
  @ApiProperty({
    minLength: 1,
    maxLength: 5000,
    description: 'Trimmed before validation, so a whitespace-only note is rejected',
    example: 'Client asked for a discount',
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 5000)
  @IsStorableText()
  content!: string;
}
