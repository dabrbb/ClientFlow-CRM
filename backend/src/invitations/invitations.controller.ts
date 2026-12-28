import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { invitationCreated, invitationRevoked } from 'src/activity/activity-mappers';
import { LogActivity } from 'src/activity/log-activity.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { ApiAuth, ApiError, ApiErrors } from 'src/common/swagger/api-errors.decorator';
import { ParseIdPipe } from 'src/common/validation/parse-id.pipe';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { CreatedInvitationResponseDto, InvitationResponseDto } from './dto/invitation-response.dto';
import { InvitationsService } from './invitations.service';

// Accepting an invitation needs no account, so it lives next to the sign-in: see AuthController.
@ApiTags('Invitations')
@ApiAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitationsService: InvitationsService) {}

  @Post()
  @LogActivity(invitationCreated)
  @ApiOperation({
    summary: 'Invite a person (admin only)',
    description:
      'Returns the secret of a link that works once, for 7 days and only for this email. No email ' +
      'is sent: pass the link on yourself. An earlier open invitation of the same email stops ' +
      'working.',
  })
  @ApiCreatedResponse({ type: CreatedInvitationResponseDto })
  @ApiErrors(400, 403)
  @ApiError(409, 'A user with this email already exists')
  async create(
    @Body() dto: CreateInvitationDto,
    @CurrentUser() admin: JwtPayload,
  ): Promise<CreatedInvitationResponseDto> {
    const { invitation, secret } = await this.invitationsService.invite(dto, admin.sub);

    return new CreatedInvitationResponseDto(invitation, secret);
  }

  @Get()
  @ApiOperation({
    summary: 'List open invitations (admin only)',
    description: 'Neither used nor revoked, newest first; expired ones are included.',
  })
  @ApiOkResponse({ type: [InvitationResponseDto] })
  @ApiErrors(403)
  async findOpen(): Promise<InvitationResponseDto[]> {
    const invitations = await this.invitationsService.getOpen();

    return invitations.map((invitation) => new InvitationResponseDto(invitation));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @LogActivity(invitationRevoked)
  @ApiOperation({ summary: 'Revoke an invitation (admin only)' })
  @ApiNoContentResponse({ description: 'The link no longer works' })
  @ApiErrors(400, 403)
  @ApiError(404, 'No such invitation, or it was already used or revoked')
  async revoke(@Param('id', ParseIdPipe) id: number): Promise<void> {
    await this.invitationsService.revoke(id);
  }
}
