import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import type { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import {
  QualificationAttempt,
  QualificationQuestion,
} from './qualification.entities.js';
import type { SubmitAttemptDto } from './qualification.dto.js';

export const PASS_MARK = 0.75;
export const MAX_ATTEMPTS_PER_DAY = 3;

@Injectable()
export class QualificationService {
  constructor(
    @InjectRepository(QualificationQuestion)
    private readonly questions: Repository<QualificationQuestion>,
    @InjectRepository(QualificationAttempt)
    private readonly attempts: Repository<QualificationAttempt>,
    private readonly users: UsersService,
  ) {}

  /** Questions are served without the answer key. The test is always free. */
  async getTest() {
    const list = await this.questions.find({
      where: { active: true },
      order: { id: 'ASC' },
    });
    return {
      passMark: PASS_MARK,
      maxAttemptsPerDay: MAX_ATTEMPTS_PER_DAY,
      questions: list.map(({ id, skill, prompt, options }) => ({
        id,
        skill,
        prompt,
        options,
      })),
    };
  }

  async submit(user: User, dto: SubmitAttemptDto) {
    if (user.qualified) {
      return { passed: true, alreadyQualified: true };
    }

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recent = await this.attempts.count({
      where: { userId: user.id, createdAt: MoreThan(since) },
    });
    if (recent >= MAX_ATTEMPTS_PER_DAY) {
      throw new HttpException(
        'You have used all attempts for today. Please try again tomorrow.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const active = await this.questions.find({ where: { active: true } });
    const byId = new Map(active.map((q) => [q.id, q]));
    if (dto.answers.length !== active.length) {
      throw new BadRequestException('Please answer every question');
    }

    const seen = new Set<string>();
    let correct = 0;
    for (const answer of dto.answers) {
      const q = byId.get(answer.questionId);
      if (!q || seen.has(q.id)) {
        throw new BadRequestException('Invalid answer set');
      }
      seen.add(q.id);
      if (answer.choice === q.correctIndex) correct++;
    }

    const total = active.length;
    const passed = total > 0 && correct / total >= PASS_MARK;
    await this.attempts.save(
      this.attempts.create({ userId: user.id, correct, total, passed }),
    );

    if (passed) {
      user.qualified = true;
      await this.users.save(user);
    }
    return {
      passed,
      correct,
      total,
      attemptsLeftToday: MAX_ATTEMPTS_PER_DAY - recent - 1,
    };
  }
}
