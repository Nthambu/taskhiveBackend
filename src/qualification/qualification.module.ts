import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QualificationController } from './qualification.controller.js';
import {
  QualificationAttempt,
  QualificationQuestion,
} from './qualification.entities.js';
import { QualificationService } from './qualification.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([QualificationQuestion, QualificationAttempt]),
  ],
  controllers: [QualificationController],
  providers: [QualificationService],
  exports: [TypeOrmModule],
})
export class QualificationModule {}
