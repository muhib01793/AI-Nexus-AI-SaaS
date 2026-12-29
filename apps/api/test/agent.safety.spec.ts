import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { BusinessController } from '../src/api/business.controller';

describe('Support agent tool safety', () => {
  it('requires administrator approval before execute and rejects malformed action inputs', async () => {
    const tx: any = {
      agentApproval: { findFirst: jest.fn().mockResolvedValue({ id: 'approval-1', organizationId: 'org-1', status: 'APPROVED', action: 'set_ticket_priority', ticketId: 'ticket-1', input: { recommendedPriority: 'DROP_TABLE' } }), updateMany: jest.fn() },
      ticket: { updateMany: jest.fn() }, auditEvent: { create: jest.fn() },
    };
    const db: any = { $transaction: (run: (transaction: any) => Promise<unknown>) => run(tx) };
    const controller = new BusinessController(db, {} as any, {} as any);
    await expect(controller.executeApproval({ membershipRole: 'MEMBER', organizationId: 'org-1' } as any, 'approval-1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.executeApproval({ membershipRole: 'ADMIN', organizationId: 'org-1', user: { sub: 'user-1' } } as any, 'approval-1')).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.ticket.updateMany).not.toHaveBeenCalled();
  });
});
