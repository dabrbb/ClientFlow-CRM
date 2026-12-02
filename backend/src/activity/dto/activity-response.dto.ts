import { ApiProperty } from '@nestjs/swagger';
import { Prisma, Role } from '@prisma/client';
import { PageMetaDto } from 'src/common/swagger/page-meta.dto';

import type { ActivityWithUser } from '../activity.repository';
import { ACTIVITY_ACTIONS, ACTIVITY_ENTITIES } from '../activity-actions';

// Documentation-only shape of the `user` object below.
export class ActivityUserDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'Admin' })
  name!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  role!: Role;
}

export class ActivityResponseDto {
  @ApiProperty({ example: 31 })
  id: number;

  @ApiProperty({ enum: ACTIVITY_ACTIONS, example: 'CHANGE_STAGE' })
  action: string;

  @ApiProperty({ enum: ACTIVITY_ENTITIES, example: 'Deal' })
  entity: string;

  @ApiProperty({ example: 8 })
  entityId: number;

  @ApiProperty({
    type: 'object',
    nullable: true,
    additionalProperties: true,
    description:
      'null, or a flat object of ids, enum values and (for UPDATE) the list of changed field ' +
      'names under `fields`. Never field values, names, emails or note text. Examples: ' +
      '{"stage":"WON"}, {"fields":["title","value"]}, {"assigneeId":3}.',
    example: { stage: 'WON' },
  })
  details: Prisma.JsonValue;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ type: ActivityUserDto, description: 'Who made the change' })
  user: {
    id: number;
    name: string;
    email: string;
    role: Role;
  };

  constructor(entry: ActivityWithUser) {
    this.id = entry.id;
    this.action = entry.action;
    this.entity = entry.entity;
    this.entityId = entry.entityId;
    this.details = entry.details;
    this.createdAt = entry.createdAt;
    this.user = entry.user;
  }
}

export class ActivityListResponseDto {
  @ApiProperty({ type: [ActivityResponseDto] })
  readonly data: ActivityResponseDto[];

  @ApiProperty({ type: PageMetaDto })
  readonly meta: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };

  constructor(entries: ActivityWithUser[], page: number, limit: number, total: number) {
    this.data = entries.map((entry) => new ActivityResponseDto(entry));
    this.meta = { page, limit, total, pages: Math.ceil(total / limit) };
  }
}
