import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { Roles } from 'src/common/decorators/roles.decorator';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiAuth, ApiErrors } from 'src/common/swagger/api-errors.decorator';
import { ActivityService } from './activity.service';
import { ActivityListResponseDto } from './dto/activity-response.dto';
import { GetActivityQueryDto } from './dto/get-activity-query.dto';

// Read-only on purpose: the log has no create, update or delete endpoint.
@ApiTags('Activity log')
@ApiAuth()
@Controller('activity')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  @Get()
  @ApiOperation({
    summary: 'Read the activity log (admin only)',
    description:
      'Append-only audit trail of successful data-changing requests, newest first. There is no ' +
      'write endpoint. One request can produce several records (for example CHANGE_STAGE plus ' +
      'UPDATE). A manager gets 403.',
  })
  @ApiOkResponse({ type: ActivityListResponseDto })
  @ApiErrors(400, 403)
  async findAll(@Query() query: GetActivityQueryDto): Promise<ActivityListResponseDto> {
    return this.activityService.getActivity(query);
  }
}
