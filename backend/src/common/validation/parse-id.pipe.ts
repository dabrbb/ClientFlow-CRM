import { ArgumentMetadata, BadRequestException, Injectable, ParseIntPipe } from '@nestjs/common';
import { INT4_MAX, INT4_MIN } from './int4';

// ParseIntPipe for a path id, which also refuses a number that does not fit the id column. Zero and
// negative ids do fit: they pass and end in the usual 404, like any id that is not in use.
@Injectable()
export class ParseIdPipe extends ParseIntPipe {
  async transform(value: string, metadata: ArgumentMetadata): Promise<number> {
    const id = await super.transform(value, metadata);
    if (id > INT4_MAX || id < INT4_MIN) {
      throw new BadRequestException('Validation failed (id is out of range)');
    }
    return id;
  }
}
