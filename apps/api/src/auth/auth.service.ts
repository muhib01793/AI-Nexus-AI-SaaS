import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RegisterDto } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(private db: PrismaService, private jwt: JwtService, private config: ConfigService) {}
  private hashToken(value: string) { return createHash('sha256').update(value).digest('hex'); }
  private async issue(user: { id: string; email: string }, organizationId: string) {
    const accessToken = await this.jwt.signAsync({ sub: user.id, email: user.email, organizationId }, {
      secret: this.config.getOrThrow('JWT_ACCESS_SECRET'), expiresIn: '15m',
    });
    const raw = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + Number(this.config.get('REFRESH_TOKEN_TTL_DAYS', 30)) * 86400000);
    await this.db.refreshToken.create({ data: { userId: user.id, tokenHash: this.hashToken(raw), expiresAt } });
    return { accessToken, refreshToken: raw, expiresAt };
  }
  async register(input: RegisterDto) {
    const slugBase = input.organizationName.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 56) || 'organization';
    const existing = await this.db.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (existing) throw new ConflictException('An account with this email already exists');
    const passwordHash = await bcrypt.hash(input.password, 12);
    const suffix = randomBytes(3).toString('hex');
    const { user, organization } = await this.db.$transaction(async tx => {
      const org = await tx.organization.create({ data: { name: input.organizationName, slug: `${slugBase}-${suffix}` } });
      const createdUser = await tx.user.create({ data: { email: input.email.toLowerCase(), passwordHash, name: input.name } });
      await tx.membership.create({ data: { userId: createdUser.id, organizationId: org.id, role: 'OWNER' } });
      return { user: createdUser, organization: org };
    });
    return { user: { id: user.id, email: user.email, name: user.name }, organization: { id: organization.id, name: organization.name }, ...(await this.issue(user, organization.id)) };
  }
  async login(input: LoginDto) {
    const user = await this.db.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (!user || !user.active || !(await bcrypt.compare(input.password, user.passwordHash))) throw new UnauthorizedException('Invalid email or password');
    const membership = await this.db.membership.findFirst({ where: { userId: user.id }, include: { organization: true }, orderBy: { createdAt: 'asc' } });
    if (!membership) throw new UnauthorizedException('No active organization membership');
    return { user: { id: user.id, email: user.email, name: user.name }, organization: { id: membership.organizationId, name: membership.organization.name }, role: membership.role, ...(await this.issue(user, membership.organizationId)) };
  }
  async refresh(token: string) {
    const stored = await this.db.refreshToken.findUnique({ where: { tokenHash: this.hashToken(token) }, include: { user: true } });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.active) throw new UnauthorizedException('Refresh token is invalid or expired');
    const membership = await this.db.membership.findFirst({ where: { userId: stored.userId }, orderBy: { createdAt: 'asc' } });
    if (!membership) throw new UnauthorizedException();
    const rotated = await this.db.refreshToken.updateMany({ where: { id: stored.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (!rotated.count) throw new UnauthorizedException('Refresh token has already been used');
    return { user: { id: stored.user.id, email: stored.user.email, name: stored.user.name }, organization: { id: membership.organizationId }, ...(await this.issue(stored.user, membership.organizationId)) };
  }
  async logout(token: string) {
    await this.db.refreshToken.updateMany({ where: { tokenHash: this.hashToken(token), revokedAt: null }, data: { revokedAt: new Date() } });
    return { ok: true };
  }
}
