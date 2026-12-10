import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { normalizeKenyanPhone } from '../common/phone.js';
import { UserStatus } from '../common/enums.js';
import type { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import type { LoginDto, RegisterDto } from './auth.dto.js';

export function toPublicUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: user.role,
    qualified: user.qualified,
    activated: user.activated,
    createdAt: user.createdAt,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase();
    if (await this.users.findByEmail(email)) {
      throw new ConflictException('An account with this email already exists');
    }

    let phone: string | null = null;
    if (dto.phone) {
      phone = normalizeKenyanPhone(dto.phone);
      if (!phone) {
        throw new BadRequestException('Enter a valid Kenyan mobile number');
      }
    }

    const user = await this.users.create({
      email,
      fullName: dto.fullName?.trim() || null,
      phone,
      passwordHash: await bcrypt.hash(dto.password, 12),
    });
    return this.session(user);
  }

  async login(dto: LoginDto) {
    const user = await this.users.findByEmail(dto.email);
    const ok = user && (await bcrypt.compare(dto.password, user.passwordHash));
    if (!user || !ok || user.status !== UserStatus.Active) {
      throw new UnauthorizedException('Incorrect email or password');
    }
    return this.session(user);
  }

  private async session(user: User) {
    const accessToken = await this.jwt.signAsync({ sub: user.id });
    return { accessToken, user: toPublicUser(user) };
  }
}
