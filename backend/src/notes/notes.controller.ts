import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiAuth, ApiError, ApiErrors } from 'src/common/swagger/api-errors.decorator';
import { NoteContentDto } from './dto/note-content.dto';
import { NoteResponseDto } from './dto/note-response.dto';
import { NotesService } from './notes.service';
import { LogActivity } from 'src/activity/log-activity.decorator';
import { noteCreated, noteDeleted, noteUpdated } from 'src/activity/activity-mappers';
import { ParseIdPipe } from 'src/common/validation/parse-id.pipe';

// Notes are created and listed through their deal, and changed by their own id.
@ApiTags('Notes')
@ApiAuth()
@Controller()
@UseGuards(JwtAuthGuard)
export class NotesController {
  constructor(private readonly notesService: NotesService) {}

  @Post('deals/:dealId/notes')
  @LogActivity(noteCreated)
  @ApiOperation({
    summary: 'Add a note to a deal',
    description:
      'Visible to everyone who may see the deal. A deal the caller may not see (missing, or its client is archived or not assigned to them) is reported as 404 with the same body as a missing one.',
  })
  @ApiCreatedResponse({ type: NoteResponseDto })
  @ApiErrors(400, 404)
  async create(
    @Param('dealId', ParseIdPipe) dealId: number,
    @Body() dto: NoteContentDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<NoteResponseDto> {
    return this.notesService.createNote(dealId, dto.content, user);
  }

  @Get('deals/:dealId/notes')
  @ApiOperation({
    summary: 'List the notes of a deal',
    description:
      'Newest first. A deal the caller may not see (missing, or its client is archived or not assigned to them) is reported as 404 with the same body as a missing one.',
  })
  @ApiOkResponse({ type: [NoteResponseDto] })
  @ApiErrors(400, 404)
  async findByDeal(
    @Param('dealId', ParseIdPipe) dealId: number,
    @CurrentUser() user: JwtPayload,
  ): Promise<NoteResponseDto[]> {
    return this.notesService.getNotesByDeal(dealId, user);
  }

  @Patch('notes/:id')
  @LogActivity(noteUpdated)
  @ApiOperation({
    summary: 'Edit a note',
    description:
      'Only the author or an admin. Seeing a note does not allow changing it: any other ' +
      'assigned manager gets 403. Visibility is checked first (404), then authorship (403).',
  })
  @ApiOkResponse({ type: NoteResponseDto })
  @ApiError(400)
  @ApiError(403, 'The caller is neither the author nor an admin')
  @ApiError(404, 'The note does not exist, or the caller may not see its deal')
  async update(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: NoteContentDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<NoteResponseDto> {
    return this.notesService.updateNote(id, dto.content, user);
  }

  @Delete('notes/:id')
  @LogActivity(noteDeleted)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a note',
    description:
      'Physical delete (notes have no soft delete). Only the author or an admin; same checks ' +
      'and order as editing.',
  })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiError(400)
  @ApiError(403, 'The caller is neither the author nor an admin')
  @ApiError(404, 'The note does not exist, or the caller may not see its deal')
  async remove(
    @Param('id', ParseIdPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ): Promise<void> {
    await this.notesService.deleteNote(id, user);
  }
}
