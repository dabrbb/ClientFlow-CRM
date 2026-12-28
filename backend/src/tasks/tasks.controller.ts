import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { GetTasksQueryDto } from './dto/get-tasks-query.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { TaskResponseDto } from './dto/task-response.dto';
import { TaskCreatedResponseDto } from './dto/task-created-response.dto';
import { LogActivity } from 'src/activity/log-activity.decorator';
import { taskCreated, taskStatusChanged, taskUpdated } from 'src/activity/activity-mappers';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiAuth, ApiError, ApiErrors } from 'src/common/swagger/api-errors.decorator';
import { NonEmptyBodyPipe } from 'src/common/validation/non-empty-body.pipe';
import { ParseIdPipe } from 'src/common/validation/parse-id.pipe';

@ApiTags('Tasks')
@ApiAuth()
@Controller('tasks')
@UseGuards(JwtAuthGuard)
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Post()
  @LogActivity(taskCreated)
  @ApiOperation({
    summary: 'Create a task',
    description:
      'Returns the bare task row (assigneeId, dealId), without the assignee and deal objects ' +
      'that the other task routes include. A task with a deal may only be given to a user ' +
      "assigned to the deal's client (400 otherwise, an admin assignee included). A task " +
      'without a deal: a manager may name only themselves (403), an admin anyone.',
  })
  @ApiCreatedResponse({ type: TaskCreatedResponseDto })
  @ApiError(400, "Invalid body, or the assignee is not assigned to the deal's client")
  @ApiError(403, 'A manager named someone else as the assignee of a task without a deal')
  @ApiError(404, 'The deal or the assignee does not exist, or the caller may not see the deal')
  async create(
    @Body() dto: CreateTaskDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<TaskCreatedResponseDto> {
    return new TaskCreatedResponseDto(await this.tasksService.createTask(dto, user));
  }

  @Get()
  @ApiOperation({
    summary: 'List tasks',
    description:
      'Not paged. Returns the tasks the caller may see; with mine=true only those assigned to ' +
      'the caller.',
  })
  @ApiOkResponse({ type: [TaskResponseDto] })
  @ApiError(400, 'Unknown query parameter, or mine is not exactly "true" or "false"')
  async findAll(@Query() query: GetTasksQueryDto, @CurrentUser() user: JwtPayload) {
    return this.tasksService.getAllTasks(user, { assigneeId: query.mine ? user.sub : undefined });
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get a task',
    description:
      "A task the caller may not see is reported as 404 with the same body as a missing one: a task with a deal is visible to everyone assigned to the deal's client, a task without a deal only to its assignee and admins; tasks of an archived client are hidden.",
  })
  @ApiOkResponse({ type: TaskResponseDto })
  @ApiErrors(400, 404)
  async findOne(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: JwtPayload) {
    return this.tasksService.getTaskById(id, user);
  }

  @Patch(':id')
  @LogActivity(taskUpdated)
  @ApiOperation({
    summary: 'Update a task, or hand it over',
    description:
      'Send at least one field. title, status and assigneeId cannot be null; null clears ' +
      'description and dueDate. Handing over (assigneeId) follows the creation rules. Reopening a ' +
      'DONE or CANCELLED task with a deal needs an assignee who still works with the client: ' +
      'otherwise send a new assigneeId in the same request (409 without it). ' +
      "A task the caller may not see is reported as 404 with the same body as a missing one: a task with a deal is visible to everyone assigned to the deal's client, a task without a deal only to its assignee and admins; tasks of an archived client are hidden.",
  })
  @ApiOkResponse({ type: TaskResponseDto })
  @ApiError(400, "Invalid body, or the new assignee is not assigned to the deal's client")
  @ApiError(403, 'A manager handed a task without a deal to someone else')
  @ApiError(404, 'The task or the new assignee does not exist, or the caller may not see the task')
  @ApiError(409, 'Reopening a task whose assignee no longer works with the client or is disabled')
  async update(
    @Param('id', ParseIdPipe) id: number,
    @Body(NonEmptyBodyPipe) dto: UpdateTaskDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.tasksService.updateTask(id, dto, user);
  }

  @Patch(':id/status')
  @LogActivity(taskStatusChanged)
  @ApiOperation({
    summary: 'Change the status of a task',
    description:
      'Shortcut for PATCH /tasks/{id} with only a status. A DONE or CANCELLED task whose assignee ' +
      'no longer works with the client cannot be reopened here (409): use PATCH /tasks/{id} with ' +
      "status and a new assigneeId. A task the caller may not see is reported as 404 with the same body as a missing one: a task with a deal is visible to everyone assigned to the deal's client, a task without a deal only to its assignee and admins; tasks of an archived client are hidden.",
  })
  @ApiOkResponse({ type: TaskResponseDto })
  @ApiErrors(400, 404)
  @ApiError(409, 'Reopening a task whose assignee no longer works with the client or is disabled')
  async updateStatus(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UpdateTaskStatusDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<TaskResponseDto> {
    return this.tasksService.updateTaskStatus(id, dto.status, user);
  }
}
