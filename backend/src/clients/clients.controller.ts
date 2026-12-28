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
  Query,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { ClientsService } from './clients.service';
import { CreateClientDto } from './dto/create-client.dto';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { Roles } from 'src/common/decorators/roles.decorator';
import { UpdateClientDto } from './dto/update-client.dto';
import { GetClientsQueryDto } from './dto/get-clients-query.dto';
import { ClientsPageResponseDto } from './dto/clients-response.dto';
import { ClientResponseDto } from './dto/client-response.dto';
import { GetPoolQueryDto } from './dto/get-pool-query.dto';
import { PoolResponseDto } from './dto/pool-response.dto';
import { AddManagerDto } from './dto/add-manager.dto';
import { ClientManagerResponseDto } from './dto/client-manager-response.dto';
import { LogActivity } from 'src/activity/log-activity.decorator';
import {
  clientArchived,
  clientClaimed,
  clientCreated,
  clientRestored,
  clientUpdated,
  managerAdded,
  managerRemoved,
} from 'src/activity/activity-mappers';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiAuth, ApiError, ApiErrors } from 'src/common/swagger/api-errors.decorator';
import { NonEmptyBodyPipe } from 'src/common/validation/non-empty-body.pipe';
import { ParseIdPipe } from 'src/common/validation/parse-id.pipe';

@ApiTags('Clients')
@ApiAuth()
@Controller('clients')
@UseGuards(JwtAuthGuard)
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  // Only an admin creates clients; a new client waits in the pool until a manager takes it.
  @Post()
  @LogActivity(clientCreated)
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: 'Create a client (admin only)',
    description: 'The new client starts in the pool: nobody is assigned until a manager claims it.',
  })
  @ApiCreatedResponse({ type: ClientResponseDto })
  @ApiErrors(400, 403)
  async create(
    @Body() dto: CreateClientDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ClientResponseDto> {
    return new ClientResponseDto(await this.clientsService.createClient(dto, user));
  }

  // Declared before ':id' so the word "pool" is not parsed as a client id.
  @Get('pool')
  @ApiOperation({
    summary: 'List the client pool',
    description:
      'Clients with no manager, oldest first. Any signed-in user. Only id, name, status and ' +
      'createdAt are shown: contacts stay hidden until the client is claimed.',
  })
  @ApiOkResponse({ type: PoolResponseDto })
  @ApiErrors(400)
  async findPool(@Query() query: GetPoolQueryDto): Promise<PoolResponseDto> {
    return this.clientsService.getPool(query);
  }

  // Admin only. Declared before ':id' for the same reason as 'pool'.
  @Get('archived')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: 'List archived clients (admin only)',
    description:
      'Newest archived first. An archived client is invisible to everyone, an admin included, ' +
      'on every route except the three archive routes.',
  })
  @ApiOkResponse({ type: ClientsPageResponseDto })
  @ApiErrors(400, 403)
  async findArchived(@Query() query: GetPoolQueryDto): Promise<ClientsPageResponseDto> {
    return this.clientsService.getArchivedClients(query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get a client',
    description:
      'A manager sees a client only while assigned to it; an admin sees every active client. ' +
      'A client the caller may not see (missing, archived, in the pool, or not assigned to them) is reported as 404 with the same body as a missing one. Use the pool endpoint for pool clients.',
  })
  @ApiOkResponse({ type: ClientResponseDto })
  @ApiErrors(400, 404)
  async findOne(
    @Param('id', ParseIdPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ): Promise<ClientResponseDto> {
    return new ClientResponseDto(await this.clientsService.getClientForActor(id, user));
  }

  @Get()
  @ApiOperation({
    summary: 'List clients',
    description:
      'Paged, with search, filters and sort. A manager gets only the clients assigned to them; ' +
      'an admin gets every active client, pool clients included.',
  })
  @ApiOkResponse({ type: ClientsPageResponseDto })
  @ApiErrors(400)
  async findAll(
    @Query() query: GetClientsQueryDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ClientsPageResponseDto> {
    return this.clientsService.getAllClients(query, user);
  }

  @Patch(':id')
  @LogActivity(clientUpdated)
  @ApiOperation({
    summary: 'Update a client',
    description:
      'Send at least one field. name and status cannot be null; null clears email and phone. A client the caller may not see (missing, archived, in the pool, or not assigned to them) is reported as 404 with the same body as a missing one.',
  })
  @ApiOkResponse({ type: ClientResponseDto })
  @ApiErrors(400, 404)
  async update(
    @Param('id', ParseIdPipe) id: number,
    @Body(NonEmptyBodyPipe) dto: UpdateClientDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ClientResponseDto> {
    return new ClientResponseDto(await this.clientsService.updateClient(id, dto, user));
  }

  // Archiving hides the client and everything hanging off it from every non-archive route.
  // Only an admin archives and restores.
  @Delete(':id')
  @LogActivity(clientArchived)
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Archive a client (admin only)',
    description:
      'Soft delete: only stamps deletedAt. Managers, deals, tasks and notes are kept and come ' +
      'back with a restore. Open tasks do not block archiving.',
  })
  @ApiNoContentResponse({ description: 'Archived' })
  @ApiError(400)
  @ApiError(403)
  @ApiError(404, 'The client does not exist or is already archived')
  async archive(@Param('id', ParseIdPipe) id: number): Promise<void> {
    await this.clientsService.archiveClient(id);
  }

  @Post(':id/restore')
  @LogActivity(clientRestored)
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: 'Restore an archived client (admin only)',
    description: 'The same managers, deals, tasks and notes are visible again.',
  })
  @ApiCreatedResponse({ type: ClientResponseDto })
  @ApiError(400)
  @ApiError(403)
  @ApiError(404, 'The client does not exist')
  @ApiError(409, 'The client is not archived')
  async restore(
    @Param('id', ParseIdPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ): Promise<ClientResponseDto> {
    return new ClientResponseDto(await this.clientsService.restoreClient(id, user));
  }

  @Post(':id/claim')
  @LogActivity(clientClaimed)
  @ApiOperation({
    summary: 'Take a client from the pool',
    description:
      'Assigns the caller as the only manager. Two managers claiming at once: one succeeds, ' +
      'the other gets 409.',
  })
  @ApiCreatedResponse({ type: ClientResponseDto })
  @ApiError(400)
  @ApiError(404, 'The client does not exist or is archived')
  @ApiError(409, 'The client is already assigned to a manager')
  async claim(
    @Param('id', ParseIdPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ): Promise<ClientResponseDto> {
    return new ClientResponseDto(await this.clientsService.claimClient(id, user));
  }

  @Get(':id/managers')
  @ApiOperation({
    summary: 'List the managers of a client',
    description:
      'A client the caller may not see (missing, archived, in the pool, or not assigned to them) is reported as 404 with the same body as a missing one.',
  })
  @ApiOkResponse({ type: [ClientManagerResponseDto] })
  @ApiErrors(400, 404)
  async findManagers(
    @Param('id', ParseIdPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ): Promise<ClientManagerResponseDto[]> {
    return this.clientsService.getManagers(id, user);
  }

  @Post(':id/managers')
  @LogActivity(managerAdded)
  @ApiOperation({
    summary: 'Assign a user to a client',
    description:
      'Any assigned manager or an admin may add any existing user, an admin included, with no ' +
      'consent step.',
  })
  @ApiCreatedResponse({ type: ClientManagerResponseDto })
  @ApiError(400)
  @ApiError(404, 'The client is not visible to the caller, or the user does not exist')
  @ApiError(409, 'The user is already assigned to the client, or is disabled')
  async addManager(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: AddManagerDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ClientManagerResponseDto> {
    return this.clientsService.addManager(id, dto.userId, user);
  }

  @Delete(':id/managers/:userId')
  @LogActivity(managerRemoved)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove a manager from a client',
    description:
      'Any assigned manager or an admin may remove anyone, themselves included. When the last ' +
      'manager goes, the client returns to the pool.',
  })
  @ApiNoContentResponse({ description: 'Removed' })
  @ApiError(400)
  @ApiError(404, 'The client is not visible to the caller, or the user is not assigned to it')
  @ApiError(
    409,
    'The manager still has TODO or IN_PROGRESS tasks on this client: hand them over with PATCH /tasks/{id} or close them first',
  )
  async removeManager(
    @Param('id', ParseIdPipe) id: number,
    @Param('userId', ParseIdPipe) userId: number,
    @CurrentUser() user: JwtPayload,
  ): Promise<void> {
    await this.clientsService.removeManager(id, userId, user);
  }
}
