import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiAuth } from 'src/common/swagger/api-errors.decorator';
import { DashboardService } from './dashboard.service';
import { DashboardResponseDto } from './dto/dashboard-response.dto';

@ApiTags('Dashboard')
@ApiAuth()
@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  @ApiOperation({
    summary: 'Aggregate numbers for the signed-in user',
    description:
      'No query parameters. Every number covers only what the caller may see (a manager: the ' +
      'clients assigned to them; an admin: everything). Archived clients and their data are left ' +
      'out for everyone. tasksToday uses the current UTC day; there is no time-zone or period option.',
  })
  @ApiOkResponse({ type: DashboardResponseDto })
  async get(@CurrentUser() user: JwtPayload): Promise<DashboardResponseDto> {
    return this.dashboardService.getDashboard(user);
  }
}
