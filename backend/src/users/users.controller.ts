import { Controller, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { UserResponseDto } from './dto/user-response.dto';
import { ColleagueResponseDto } from './dto/colleague-response.dto';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { Roles } from 'src/common/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { ApiAuth, ApiError, ApiErrors } from 'src/common/swagger/api-errors.decorator';
import { ParseIdPipe } from 'src/common/validation/parse-id.pipe';
import { LogActivity } from 'src/activity/log-activity.decorator';
import { userDisabled, userEnabled } from 'src/activity/activity-mappers';

@ApiTags('Users')
@ApiAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'The signed-in user' })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiErrors(404)
  async getMe(@CurrentUser() user: JwtPayload): Promise<UserResponseDto> {
    const currentUser = await this.usersService.getUserById(user.sub);

    return new UserResponseDto(currentUser);
  }

  // Open to any signed-in user: managers pick coworkers from this list.
  @Get('colleagues')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'List coworkers',
    description:
      'Open to any signed-in user. Disabled users are left out. Only id, name and role: use it to pick a user for ' +
      'POST /clients/{id}/managers or as a task assignee.',
  })
  @ApiOkResponse({ type: [ColleagueResponseDto] })
  async getColleagues(): Promise<ColleagueResponseDto[]> {
    const colleagues = await this.usersService.getColleagues();

    return colleagues.map((colleague) => new ColleagueResponseDto(colleague));
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: 'List all users (admin only)',
    description: 'Includes email addresses. A manager gets 403.',
  })
  @ApiOkResponse({ type: [UserResponseDto] })
  @ApiErrors(403)
  async getAllUsers(): Promise<UserResponseDto[]> {
    const users = await this.usersService.getAllUsers();

    return users.map((user) => new UserResponseDto(user));
  }

  @Post(':id/disable')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @LogActivity(userDisabled)
  @ApiOperation({
    summary: 'Disable a user (admin only)',
    description:
      'The user can no longer sign in, and the tokens they hold stop working at once. Their ' +
      'clients, tasks and history stay; new clients and tasks cannot be given to them.',
  })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiErrors(400, 403, 404)
  @ApiError(409, 'The user is already disabled, or it is you')
  async disableUser(
    @Param('id', ParseIdPipe) id: number,
    @CurrentUser() actor: JwtPayload,
  ): Promise<UserResponseDto> {
    return new UserResponseDto(await this.usersService.disableUser(id, actor.sub));
  }

  @Post(':id/enable')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @LogActivity(userEnabled)
  @ApiOperation({
    summary: 'Enable a disabled user again (admin only)',
    description: 'The user signs in with the same password; earlier sessions do not come back.',
  })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiErrors(400, 403, 404)
  @ApiError(409, 'The user is not disabled')
  async enableUser(@Param('id', ParseIdPipe) id: number): Promise<UserResponseDto> {
    return new UserResponseDto(await this.usersService.enableUser(id));
  }
}
