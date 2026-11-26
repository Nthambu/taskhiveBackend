import { Body, Controller, Get, Post } from '@nestjs/common';
import { CurrentUser } from '../common/auth.decorators.js';
import type { User } from '../users/user.entity.js';
import { SubmitAttemptDto } from './qualification.dto.js';
import { QualificationService } from './qualification.service.js';

@Controller('qualification')
export class QualificationController {
  constructor(private readonly service: QualificationService) {}

  @Get('test')
  getTest() {
    return this.service.getTest();
  }

  @Post('attempts')
  submit(@CurrentUser() user: User, @Body() dto: SubmitAttemptDto) {
    return this.service.submit(user, dto);
  }
}
