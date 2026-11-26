import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ProjectStatus, TaskStatus } from '../common/enums.js';
import type { User } from '../users/user.entity.js';
import type {
  AddTasksDto,
  CreateProjectDto,
  UpdateProjectStatusDto,
} from './projects.dto.js';
import { Project, Task } from './project.entities.js';

const RESERVATION_MINUTES = 30;

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  // ---- Admin -------------------------------------------------------------

  createProject(dto: CreateProjectDto) {
    return this.projects.save(
      this.projects.create({
        ...dto,
        status: dto.status ?? ProjectStatus.Draft,
        minSeconds: dto.minSeconds ?? 10,
        labels: dto.labels ?? null,
      }),
    );
  }

  async setStatus(id: string, dto: UpdateProjectStatusDto) {
    const project = await this.projects.findOne({ where: { id } });
    if (!project) throw new NotFoundException('Project not found');
    project.status = dto.status;
    return this.projects.save(project);
  }

  async addTasks(projectId: string, dto: AddTasksDto) {
    if (!(await this.projects.exists({ where: { id: projectId } }))) {
      throw new NotFoundException('Project not found');
    }
    const rows = dto.tasks.map((t) =>
      this.tasks.create({ projectId, payload: t.payload }),
    );
    await this.tasks.save(rows, { chunk: 100 });
    return { added: rows.length };
  }

  listAll() {
    return this.projects.find({ order: { createdAt: 'DESC' } });
  }

  // ---- Workers -----------------------------------------------------------

  private assertQualified(user: User) {
    if (!user.qualified) {
      throw new ForbiddenException(
        'Pass the free qualification test to start working on projects',
      );
    }
  }

  async listForWorker(user: User) {
    this.assertQualified(user);
    const rows = await this.projects
      .createQueryBuilder('p')
      .leftJoin(
        Task,
        't',
        `t."projectId" = p.id AND t.status = :open
         AND (t."reservedUntil" IS NULL OR t."reservedUntil" < now())
         AND NOT EXISTS (SELECT 1 FROM submissions s WHERE s."taskId" = t.id AND s."workerId" = :uid)`,
        { open: TaskStatus.Open, uid: user.id },
      )
      .select([
        'p.id AS id',
        'p.title AS title',
        'p.description AS description',
        'p.type AS type',
        'p."payPerTaskKes" AS "payPerTaskKes"',
      ])
      .addSelect('COUNT(t.id)', 'availableTasks')
      .where('p.status = :active', { active: ProjectStatus.Active })
      .groupBy('p.id')
      .orderBy('p."payPerTaskKes"', 'DESC')
      .getRawMany<{ id: string; availableTasks: string }>();
    return rows.map((r) => ({ ...r, availableTasks: Number(r.availableTasks) }));
  }

  /**
   * Hands the worker one task and reserves it for 30 minutes so two workers
   * never get the same one. Reuses an unexpired reservation if they have one.
   */
  async claimNext(user: User, projectId: string) {
    this.assertQualified(user);
    const project = await this.projects.findOne({
      where: { id: projectId, status: ProjectStatus.Active },
    });
    if (!project) throw new NotFoundException('Project not available');

    const task = await this.ds.transaction(async (m) => {
      const mine = await m
        .getRepository(Task)
        .createQueryBuilder('t')
        .where('t.projectId = :projectId', { projectId })
        .andWhere('t.status = :open', { open: TaskStatus.Open })
        .andWhere('t.reservedBy = :uid AND t.reservedUntil > now()', {
          uid: user.id,
        })
        .getOne();
      if (mine) return mine;

      const next = await m
        .getRepository(Task)
        .createQueryBuilder('t')
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .where('t.projectId = :projectId', { projectId })
        .andWhere('t.status = :open', { open: TaskStatus.Open })
        .andWhere('(t.reservedUntil IS NULL OR t.reservedUntil < now())')
        .andWhere(
          'NOT EXISTS (SELECT 1 FROM submissions s WHERE s."taskId" = t.id AND s."workerId" = :uid)',
          { uid: user.id },
        )
        .orderBy('t.createdAt', 'ASC')
        .getOne();
      if (!next) return null;

      next.reservedBy = user.id;
      next.reservedUntil = new Date(Date.now() + RESERVATION_MINUTES * 60_000);
      return m.save(next);
    });

    if (!task) return { task: null, message: 'No tasks available right now' };
    return {
      task: { id: task.id, payload: task.payload, reservedUntil: task.reservedUntil },
      project: {
        id: project.id,
        title: project.title,
        type: project.type,
        instructions: project.instructions,
        labels: project.labels,
        payPerTaskKes: project.payPerTaskKes,
      },
    };
  }
}
