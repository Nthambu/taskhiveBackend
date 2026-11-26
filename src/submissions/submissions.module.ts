import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectsModule } from '../projects/projects.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { Submission } from './submission.entity.js';
import {
  ReviewController,
  SubmissionsController,
} from './submissions.controller.js';
import { SubmissionsService } from './submissions.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Submission]), ProjectsModule, WalletModule],
  controllers: [SubmissionsController, ReviewController],
  providers: [SubmissionsService],
})
export class SubmissionsModule {}
