import { NotFoundException } from '@nestjs/common';
import { BusinessController } from './business.controller';

describe('BusinessController live voice tenancy', () => {
  it('creates a live session from tenant-scoped conversation history', async () => {
    const db = {
      conversation: { findFirst: jest.fn().mockResolvedValue({ id: 'conversation-1' }) },
      message: { findMany: jest.fn().mockResolvedValue([{ role: 'user', content: 'What is our refund policy?' }]) },
    };
    const ai = { createVoiceSession: jest.fn().mockResolvedValue({ interactionId: 'int-1', authToken: 'auth_tokens/temp' }) };
    const controller = new BusinessController(db as never, ai as never, {} as never);
    await expect(controller.createVoiceSession({ organizationId: 'tenant-a' } as never, { conversationId: 'conversation-1' }))
      .resolves.toEqual({ conversationId: 'conversation-1', interactionId: 'int-1', authToken: 'auth_tokens/temp' });
    expect(db.conversation.findFirst).toHaveBeenCalledWith({ where: { id: 'conversation-1', organizationId: 'tenant-a' } });
    expect(ai.createVoiceSession).toHaveBeenCalledWith([{ role: 'user', content: 'What is our refund policy?' }]);
  });

  it('does not create a session for a conversation owned by another organization', async () => {
    const db = { conversation: { findFirst: jest.fn().mockResolvedValue(null) } };
    const ai = { createVoiceSession: jest.fn() };
    const controller = new BusinessController(db as never, ai as never, {} as never);
    await expect(controller.createVoiceSession({ organizationId: 'tenant-a' } as never, { conversationId: 'foreign-conversation' })).rejects.toBeInstanceOf(NotFoundException);
    expect(ai.createVoiceSession).not.toHaveBeenCalled();
  });

  it('uses the guarded organization for RAG and checks conversation ownership first', async () => {
    const db = { conversation: { findFirst: jest.fn().mockResolvedValue({ id: 'conversation-1' }) } };
    const ai = { searchVoiceKnowledge: jest.fn().mockResolvedValue({ sources: [], knowledge_used: false }) };
    const controller = new BusinessController(db as never, ai as never, {} as never);
    await controller.voiceKnowledge({ organizationId: 'tenant-a' } as never, 'conversation-1', { query: 'refunds' });
    expect(db.conversation.findFirst).toHaveBeenCalledWith({ where: { id: 'conversation-1', organizationId: 'tenant-a' }, select: { id: true } });
    expect(ai.searchVoiceKnowledge).toHaveBeenCalledWith('tenant-a', 'refunds');
  });
});
