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
import {
  MarkPaidDto,
  RejectPayoutDto,
  RequestPayoutDto,
} from './payouts.dto.js';
import { PayoutsService } from './payouts.service.js';

@Controller('payouts')
export class PayoutsController {
  constructor(private readonly service: PayoutsService) {}

  @Post()
  request(@CurrentUser() user: User, @Body() dto: RequestPayoutDto) {
    return this.service.request(user, dto);
  }

  @Get('mine')
  mine(@CurrentUser() user: User) {
    return this.service.mine(user);
  }
}

@Roles(Role.Admin)
@Controller('admin/payouts')
export class AdminPayoutsController {
  constructor(private readonly service: PayoutsService) {}

  @Get()
  pending() {
    return this.service.listPending();
  }

  @Post(':id/mark-paid')
  markPaid(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarkPaidDto,
  ) {
    return this.service.markPaid(id, dto);
  }

  @Post(':id/reject')
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectPayoutDto,
  ) {
    return this.service.reject(id, dto);
  }
}
