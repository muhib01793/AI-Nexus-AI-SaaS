import { containsSensitiveData, extractMemoryCandidates, MemoryService } from './memory.service';

describe('MemoryService', () => {
  it('detects and rejects sensitive credentials and secrets', () => {
    expect(containsSensitiveData('Remember my Gemini API key is AIzaSyD1234567890abcdefghij')).toBe(true);
    expect(containsSensitiveData('My password is supersecret123')).toBe(true);
    expect(containsSensitiveData('I prefer concise TypeScript examples')).toBe(false);
    expect(extractMemoryCandidates('Remember my API key is AIzaSyD1234567890abcdefghij')).toEqual([]);
  });

  it('extracts preferred name, preferences, and explicit memories safely', () => {
    expect(extractMemoryCandidates('My name is Muhib Khan.')).toEqual([
      { category: 'identity', content: 'Preferred name: Muhib Khan', preferredName: 'Muhib Khan' },
    ]);
    expect(extractMemoryCandidates('Remember that I am building AI Nexus for my portfolio.')).toEqual([
      { category: 'general', content: 'I am building AI Nexus for my portfolio' },
    ]);
    expect(extractMemoryCandidates('I prefer short answers with Windows CMD instructions.')).toEqual([
      { category: 'preference', content: 'Prefers: short answers with Windows CMD instructions' },
    ]);
  });

  it('loads user name and tenant-scoped memories for the authenticated user', async () => {
    const db = {
      user: { findUnique: jest.fn().mockResolvedValue({ name: 'Muhib Khan' }) },
      userMemory: { findMany: jest.fn().mockResolvedValue([{ content: 'Prefers: TypeScript' }]) },
    };
    const service = new MemoryService(db as never);
    await expect(service.loadContext('user-1', 'org-1')).resolves.toEqual({
      userName: 'Muhib Khan',
      memories: ['Prefers: TypeScript'],
    });
    expect(db.userMemory.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'user-1', organizationId: 'org-1' },
    }));
  });

  it('updates user name and deduplicates recorded memories', async () => {
    const db = {
      user: { update: jest.fn().mockResolvedValue({ id: 'user-1', name: 'Muhib Khan' }) },
      userMemory: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'mem-1' }),
        update: jest.fn(),
      },
    };
    const service = new MemoryService(db as never);
    await service.recordFromMessage('user-1', 'org-1', 'My name is Muhib Khan.');
    expect(db.user.update).toHaveBeenCalledWith({ where: { id: 'user-1' }, data: { name: 'Muhib Khan' } });
    expect(db.userMemory.create).toHaveBeenCalledWith({
      data: { userId: 'user-1', organizationId: 'org-1', category: 'identity', content: 'Preferred name: Muhib Khan', source: 'assistant' },
    });
  });
});
