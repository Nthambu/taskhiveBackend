import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../common/auth.decorators.js';
import { Role } from '../common/enums.js';
import type { User } from '../users/user.entity.js';
import { ReviewDto, SubmitTaskDto } from './submissions.dto.js';
import { SubmissionsService } from './submissions.service.js';

@Controller('submissions')
export class SubmissionsController {
  constructor(private readonly service: SubmissionsService) {}

  @Post()
  submit(@CurrentUser() user: User, @Body() dto: SubmitTaskDto) {
    return this.service.submit(user, dto);
  }

  @Get('mine')
  mine(@CurrentUser() user: User) {
    return this.service.mine(user);
  }
}

@Roles(Role.Reviewer)
@Controller('review')
export class ReviewController {
  constructor(private readonly service: SubmissionsService) {}

  @Get('queue')
  queue() {
    return this.service.queue();
  }

  @Post(':id')
  review(
    @CurrentUser() reviewer: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDto,
  ) {
    return this.service.review(reviewer, id, dto);
  }
}
