import { BadRequestException, NotFoundException } from '@nestjs/common';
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
    expect(ai.createVoiceSession).toHaveBeenCalledWith([{ role: 'user', content: 'What is our refund policy?' }], {});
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

describe('BusinessController identity, memory, and conversation management', () => {
  it('scopes conversations, rename, and delete to the authenticated user and organization', async () => {
    const db = {
      conversation: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const controller = new BusinessController(db as never, {} as never, {} as never);
    const req = { user: { sub: 'user-1' }, organizationId: 'tenant-a' } as never;

    await controller.conversations(req, 'billing');
    expect(db.conversation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ organizationId: 'tenant-a', userId: 'user-1' }),
    }));

    await expect(controller.renameConversation(req, 'conv-1', { title: 'Billing Q&A' }))
      .resolves.toEqual({ id: 'conv-1', title: 'Billing Q&A' });
    expect(db.conversation.updateMany).toHaveBeenCalledWith({
      where: { id: 'conv-1', organizationId: 'tenant-a', userId: 'user-1' },
      data: { title: 'Billing Q&A' },
    });

    await expect(controller.deleteConversation(req, 'foreign-conv')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects sensitive secrets in user memories and scopes memory CRUD', async () => {
    const db = {
      userMemory: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'mem-1', content: 'Prefers concise answers' }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const controller = new BusinessController(db as never, {} as never, {} as never);
    const req = { user: { sub: 'user-1' }, organizationId: 'tenant-a' } as never;

    await expect(controller.createMemory(req, { content: 'My password is secret123' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(controller.createMemory(req, { content: 'Prefers concise answers', category: 'preference' }))
      .resolves.toEqual({ id: 'mem-1', content: 'Prefers concise answers' });
    await expect(controller.deleteMemory(req, 'mem-1')).resolves.toEqual({ deleted: true });
    expect(db.userMemory.deleteMany).toHaveBeenCalledWith({
      where: { id: 'mem-1', userId: 'user-1', organizationId: 'tenant-a' },
    });
  });
});
