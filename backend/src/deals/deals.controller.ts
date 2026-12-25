import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { DealsService } from './deals.service';
import { UpdateDealDto } from './dto/update-deal.dto';
import { CreateDealDto } from './dto/create-deal.dto';
import { DealResponseDto } from './dto/deal-response.dto';
import { LogActivity } from 'src/activity/log-activity.decorator';
import { dealCreated, dealUpdated } from 'src/activity/activity-mappers';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiAuth, ApiError, ApiErrors } from 'src/common/swagger/api-errors.decorator';
import { NonEmptyBodyPipe } from 'src/common/validation/non-empty-body.pipe';
import { ParseIdPipe } from 'src/common/validation/parse-id.pipe';

@ApiTags('Deals')
@ApiAuth()
@Controller('deals')
@UseGuards(JwtAuthGuard)
export class DealsController {
  constructor(private readonly dealsService: DealsService) {}

  @Post()
  @LogActivity(dealCreated)
  @ApiOperation({
    summary: 'Create a deal',
    description:
      'The caller must be assigned to the client (an admin may use any active client); a client ' +
      'the caller cannot see is reported as 404.',
  })
  @ApiCreatedResponse({ type: DealResponseDto })
  @ApiError(400)
  @ApiError(404, 'The client does not exist or the caller may not see it')
  async create(
    @Body() dto: CreateDealDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<DealResponseDto> {
    return this.dealsService.createDeal(dto, user);
  }

  @Get()
  @ApiOperation({
    summary: 'List deals',
    description:
      'Not paged. A manager gets the deals of the clients assigned to them; an admin gets every ' +
      'deal of an active client.',
  })
  @ApiOkResponse({ type: [DealResponseDto] })
  async findAll(@CurrentUser() user: JwtPayload): Promise<DealResponseDto[]> {
    return this.dealsService.getAllDeals(user);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get a deal',
    description:
      'A deal the caller may not see (missing, or its client is archived or not assigned to them) is reported as 404 with the same body as a missing one.',
  })
  @ApiOkResponse({ type: DealResponseDto })
  @ApiErrors(400, 404)
  async findOne(
    @Param('id', ParseIdPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ): Promise<DealResponseDto> {
    return this.dealsService.getDealForActor(id, user);
  }

  @Patch(':id')
  @LogActivity(dealUpdated)
  @ApiOperation({
    summary: 'Update a deal',
    description:
      'Send at least one field. This is the only route that changes the stage. A closed ' +
      '(WON/LOST) deal can still be edited; only its stage is locked. title cannot be null. ' +
      'A deal the caller may not see (missing, or its client is archived or not assigned to them) is reported as 404 with the same body as a missing one.',
  })
  @ApiOkResponse({ type: DealResponseDto })
  @ApiError(400)
  @ApiError(404, 'The deal does not exist or the caller may not see it')
  @ApiError(409, 'Forbidden stage change: a WON or LOST deal cannot move to another stage')
  async update(
    @Param('id', ParseIdPipe) id: number,
    @Body(NonEmptyBodyPipe) dto: UpdateDealDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.dealsService.updateDeal(id, dto, user);
  }
}
