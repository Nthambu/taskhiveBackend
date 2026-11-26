import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../common/auth.decorators.js';
import { Role } from '../common/enums.js';
import type { User } from '../users/user.entity.js';
import {
  AddTasksDto,
  CreateProjectDto,
  UpdateProjectStatusDto,
} from './projects.dto.js';
import { ProjectsService } from './projects.service.js';

@Controller('projects')
export class ProjectsController {
  constructor(private readonly service: ProjectsService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.service.listForWorker(user);
  }

  @Post(':id/next-task')
  next(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.claimNext(user, id);
  }
}

@Roles(Role.Admin)
@Controller('admin/projects')
export class AdminProjectsController {
  constructor(private readonly service: ProjectsService) {}

  @Get()
  list() {
    return this.service.listAll();
  }

  @Post()
  create(@Body() dto: CreateProjectDto) {
    return this.service.createProject(dto);
  }

  @Patch(':id/status')
  setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectStatusDto,
  ) {
    return this.service.setStatus(id, dto);
  }

  @Post(':id/tasks')
  addTasks(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddTasksDto,
  ) {
    return this.service.addTasks(id, dto);
  }
}
