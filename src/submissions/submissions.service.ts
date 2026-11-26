import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  LedgerType,
  ProjectStatus,
  SubmissionStatus,
  TaskStatus,
} from '../common/enums.js';
import { Project, Task } from '../projects/project.entities.js';
import type { User } from '../users/user.entity.js';
import { WalletService } from '../wallet/wallet.service.js';
import type { ReviewDto, SubmitTaskDto } from './submissions.dto.js';
import { Submission } from './submission.entity.js';

@Injectable()
export class SubmissionsService {
  constructor(
    @InjectRepository(Submission)
    private readonly submissions: Repository<Submission>,
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly wallet: WalletService,
  ) {}

  async submit(user: User, dto: SubmitTaskDto) {
    return this.ds.transaction(async (m) => {
      const task = await m
        .getRepository(Task)
        .createQueryBuilder('t')
        .setLock('pessimistic_write')
        .where('t.id = :id', { id: dto.taskId })
        .getOne();
      if (!task) throw new NotFoundException('Task not found');

      if (
        task.status !== TaskStatus.Open ||
        task.reservedBy !== user.id ||
        !task.reservedUntil ||
        task.reservedUntil.getTime() < Date.now()
      ) {
        throw new ConflictException(
          'This task is no longer reserved for you. Request a new task.',
        );
      }

      const project = await m.findOneByOrFail(Project, { id: task.projectId });
      if (project.status !== ProjectStatus.Active) {
        throw new BadRequestException('This project is not accepting work');
      }

      const submission = await m.save(
        Submission,
        m.create(Submission, {
          taskId: task.id,
          projectId: project.id,
          workerId: user.id,
          answer: dto.answer,
          timeSpentSec: dto.timeSpentSec,
          flagged: dto.timeSpentSec < project.minSeconds,
          payoutKes: project.payPerTaskKes,
        }),
      );

      task.status = TaskStatus.InReview;
      task.reservedBy = null;
      task.reservedUntil = null;
      await m.save(task);
      return { id: submission.id, status: submission.status };
    });
  }

  async mine(user: User) {
    const rows = await this.submissions.find({
      where: { workerId: user.id },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    const projects = await this.projects.find({
      where: { id: In([...new Set(rows.map((r) => r.projectId))]) },
    });
    const titles = new Map(projects.map((p) => [p.id, p.title]));
    return rows.map((r) => ({
      id: r.id,
      projectTitle: titles.get(r.projectId) ?? '',
      status: r.status,
      payoutKes: r.payoutKes,
      reviewNote: r.status === SubmissionStatus.Rejected ? r.reviewNote : null,
      createdAt: r.createdAt,
      reviewedAt: r.reviewedAt,
    }));
  }

  // ---- Review ------------------------------------------------------------

  async queue(limit = 20) {
    const rows = await this.submissions.find({
      where: { status: SubmissionStatus.Pending },
      order: { flagged: 'DESC', createdAt: 'ASC' },
      take: Math.min(limit, 100),
    });
    const tasks = await this.tasks.find({
      where: { id: In(rows.map((r) => r.taskId)) },
    });
    const projects = await this.projects.find({
      where: { id: In([...new Set(rows.map((r) => r.projectId))]) },
    });
    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    return rows.map((r) => ({
      id: r.id,
      flagged: r.flagged,
      timeSpentSec: r.timeSpentSec,
      answer: r.answer,
      payoutKes: r.payoutKes,
      task: taskMap.get(r.taskId)?.payload ?? null,
      project: {
        title: projectMap.get(r.projectId)?.title ?? '',
        type: projectMap.get(r.projectId)?.type,
        instructions: projectMap.get(r.projectId)?.instructions ?? '',
      },
      createdAt: r.createdAt,
    }));
  }

  /**
   * Approving credits the worker's ledger in the same transaction. Rejecting
   * puts the task back in the pool for someone else.
   */
  async review(reviewer: User, submissionId: string, dto: ReviewDto) {
    return this.ds.transaction(async (m) => {
      const sub = await m
        .getRepository(Submission)
        .createQueryBuilder('s')
        .setLock('pessimistic_write')
        .where('s.id = :id', { id: submissionId })
        .getOne();
      if (!sub) throw new NotFoundException('Submission not found');
      if (sub.status !== SubmissionStatus.Pending) {
        throw new ConflictException('Submission has already been reviewed');
      }
      if (sub.workerId === reviewer.id) {
        throw new ForbiddenException('You cannot review your own work');
      }
      if (!dto.approve && !dto.note?.trim()) {
        throw new BadRequestException('Give the worker a reason for rejecting');
      }

      sub.status = dto.approve
        ? SubmissionStatus.Approved
        : SubmissionStatus.Rejected;
      sub.reviewerId = reviewer.id;
      sub.reviewNote = dto.note?.trim() || null;
      sub.reviewedAt = new Date();
      await m.save(sub);

      const task = await m.findOneByOrFail(Task, { id: sub.taskId });
      task.status = dto.approve ? TaskStatus.Done : TaskStatus.Open;
      await m.save(task);

      if (dto.approve) {
        await this.wallet.credit(m, {
          userId: sub.workerId,
          amountKes: sub.payoutKes,
          type: LedgerType.TaskEarning,
          refType: 'submission',
          refId: sub.id,
        });
      }
      return { id: sub.id, status: sub.status };
    });
  }
}
