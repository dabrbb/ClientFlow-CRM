import { ApiProperty } from '@nestjs/swagger';
import { Role } from '@prisma/client';

import { NoteWithAuthor } from '../notes.repository';

// Documentation-only shape of the `author` object below.
export class NoteAuthorDto {
  @ApiProperty({ example: 2 })
  id!: number;

  @ApiProperty({ example: 'Anna Petrova' })
  name!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  role!: Role;
}

export class NoteResponseDto {
  @ApiProperty({ example: 4 })
  id: number;

  @ApiProperty({ example: 'Client asked for a discount' })
  content: string;

  @ApiProperty({ example: 8 })
  dealId: number;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ format: 'date-time' })
  updatedAt: Date;

  @ApiProperty({ type: NoteAuthorDto })
  author: {
    id: number;
    name: string;
    email: string;
    role: Role;
  };

  constructor(note: NoteWithAuthor) {
    this.id = note.id;
    this.content = note.content;
    this.dealId = note.dealId;
    this.createdAt = note.createdAt;
    this.updatedAt = note.updatedAt;
    this.author = note.author;
  }
}
