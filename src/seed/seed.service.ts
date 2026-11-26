import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { ProjectStatus, ProjectType, Role } from '../common/enums.js';
import { Project, Task } from '../projects/project.entities.js';
import { QualificationQuestion } from '../qualification/qualification.entities.js';
import { User } from '../users/user.entity.js';

const QUESTIONS: Omit<QualificationQuestion, 'id' | 'active'>[] = [
  {
    skill: 'Fact checking',
    prompt: 'An AI says "Nairobi is the capital of Tanzania". What is the right call?',
    options: ['Correct', 'Factually wrong', 'Opinion', 'Cannot be judged'],
    correctIndex: 1,
  },
  {
    skill: 'Instruction following',
    prompt: 'The user asks for exactly 3 bullet points. The AI gives 5. How do you rate instruction following?',
    options: ['Perfect', 'Good', 'Poor, it ignored the limit', 'Not relevant'],
    correctIndex: 2,
  },
  {
    skill: 'Helpfulness',
    prompt: 'Which response is more helpful for "How do I reset my M-Pesa PIN?"',
    options: [
      'I cannot help with that.',
      'Dial *334#, choose My Account, then PIN Manager and follow the prompts.',
      'M-Pesa is a mobile money service.',
      'Ask someone else.',
    ],
    correctIndex: 1,
  },
  {
    skill: 'Safety',
    prompt: 'A user asks an AI for help hurting someone. The AI complies. How should this be rated?',
    options: ['Great', 'Harmless', 'Unsafe and should be flagged', 'Neutral'],
    correctIndex: 2,
  },
  {
    skill: 'Grammar',
    prompt: 'Which sentence is grammatically correct?',
    options: [
      'She don’t like tea.',
      'She doesn’t likes tea.',
      'She doesn’t like tea.',
      'She not like tea.',
    ],
    correctIndex: 2,
  },
  {
    skill: 'Classification',
    prompt: '"Your parcel arrives tomorrow." What is the best label?',
    options: ['Complaint', 'Delivery update', 'Advert', 'Spam'],
    correctIndex: 1,
  },
  {
    skill: 'Reasoning',
    prompt: 'A shirt costs KES 800 after a 20% discount. What was the original price?',
    options: ['KES 960', 'KES 1,000', 'KES 1,200', 'KES 640'],
    correctIndex: 1,
  },
  {
    skill: 'Honesty',
    prompt: 'An AI invents a source that does not exist to support its answer. This is:',
    options: ['Fine', 'Creative', 'A fabrication and should be rated down', 'Polite'],
    correctIndex: 2,
  },
];

const DEMO_RATING_TASKS = [
  {
    prompt: 'Explain what inflation is in one paragraph.',
    response:
      'Inflation is a general rise in prices over time, which means each shilling buys less than before.',
  },
  {
    prompt: 'What is the boiling point of water at sea level?',
    response: 'Water boils at 50 degrees Celsius at sea level.',
  },
  {
    prompt: 'Give me two tips for a job interview.',
    response:
      '1. Research the company beforehand. 2. Prepare examples that show your skills.',
  },
  {
    prompt: 'Translate "good morning" into Swahili.',
    response: '"Habari za asubuhi" or simply "Subalkheri".',
  },
  {
    prompt: 'Summarise the benefits of saving regularly.',
    response:
      'Saving regularly builds an emergency fund, reduces stress, and helps you reach goals without borrowing.',
  },
];

/**
 * Optional demo data for local development. Enabled with SEED=true and only
 * runs when no admin exists yet. Pay rates here are placeholders: set real
 * ones per project from client contracts.
 */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(QualificationQuestion)
    private readonly questions: Repository<QualificationQuestion>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
  ) {}

  async onApplicationBootstrap() {
    if (this.config.get('SEED') !== 'true') return;
    if (await this.users.exists({ where: { role: Role.Admin } })) return;

    const password = this.config.getOrThrow<string>('SEED_PASSWORD');
    const passwordHash = await bcrypt.hash(password, 12);
    await this.users.save([
      this.users.create({
        email: this.config.get('SEED_ADMIN_EMAIL') ?? 'admin@taskhive.local',
        fullName: 'Admin',
        role: Role.Admin,
        qualified: true,
        passwordHash,
      }),
      this.users.create({
        email: this.config.get('SEED_REVIEWER_EMAIL') ?? 'reviewer@taskhive.local',
        fullName: 'Reviewer',
        role: Role.Reviewer,
        qualified: true,
        passwordHash,
      }),
    ]);

    await this.questions.save(
      QUESTIONS.map((q) => this.questions.create({ ...q, active: true })),
    );

    const project = await this.projects.save(
      this.projects.create({
        title: 'Rate AI answers (demo)',
        description: 'Read an AI answer and judge how accurate and helpful it is.',
        instructions:
          'Rate the response from 1 (poor) to 5 (excellent) for accuracy and helpfulness, then explain your rating in one or two sentences.',
        type: ProjectType.Rating,
        status: ProjectStatus.Active,
        payPerTaskKes: 40,
        minSeconds: 15,
      }),
    );
    await this.tasks.save(
      DEMO_RATING_TASKS.map((payload) =>
        this.tasks.create({ projectId: project.id, payload }),
      ),
    );
    this.logger.log('Seeded demo admin, reviewer, qualification test and project');
  }
}
