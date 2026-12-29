import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private db: PrismaService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    if (!req.user?.sub) throw new UnauthorizedException();
    const organizationId = req.headers['x-organization-id'] ?? req.user.organizationId;
    if (typeof organizationId !== 'string') throw new ForbiddenException('Organization context is required');
    const membership = await this.db.membership.findUnique({ where: { userId_organizationId: { userId: req.user.sub, organizationId } } });
    if (!membership) throw new ForbiddenException('You do not belong to this organization');
    req.organizationId = organizationId;
    req.membershipRole = membership.role;
    return true;
  }
}
