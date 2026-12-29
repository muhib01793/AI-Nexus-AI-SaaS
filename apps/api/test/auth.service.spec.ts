import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../src/auth/auth.service';
describe('AuthService', () => {
  it('does not reveal whether an email exists for invalid credentials', async () => {
    const db: any = { user: { findUnique: jest.fn().mockResolvedValue(null) } };
    const service = new AuthService(db, {} as any, {} as any);
    await expect(service.login({ email: 'nobody@example.test', password: 'very-long-password' })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
