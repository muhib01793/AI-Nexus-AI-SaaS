import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { TenantGuard } from '../src/auth/tenant.guard';

describe('TenantGuard', () => {
  it('accepts only an organization membership and binds trusted tenant context', async () => {
    const db = { membership: { findUnique: jest.fn().mockResolvedValue({ role: 'AGENT' }) } };
    const req: any = { user: { sub: 'user-1', organizationId: 'org-from-token' }, headers: {} };
    const context = { switchToHttp: () => ({ getRequest: () => req }) } as ExecutionContext;
    const guard = new TenantGuard(db as any);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(db.membership.findUnique).toHaveBeenCalledWith({ where: { userId_organizationId: { userId: 'user-1', organizationId: 'org-from-token' } } });
    expect(req.organizationId).toBe('org-from-token');
    expect(req.membershipRole).toBe('AGENT');
  });
  it('rejects a tenant supplied by a user without membership', async () => {
    const db = { membership: { findUnique: jest.fn().mockResolvedValue(null) } };
    const req: any = { user: { sub: 'user-1' }, headers: { 'x-organization-id': 'other-org' } };
    const context = { switchToHttp: () => ({ getRequest: () => req }) } as ExecutionContext;
    const guard = new TenantGuard(db as any);
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
