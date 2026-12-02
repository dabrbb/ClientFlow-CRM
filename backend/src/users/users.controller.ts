import { Controller, Get, UseGuards } from '@nestjs/common';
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
import { ApiAuth, ApiErrors } from 'src/common/swagger/api-errors.decorator';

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
      'Open to any signed-in user. Only id, name and role: use it to pick a user for ' +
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
}
