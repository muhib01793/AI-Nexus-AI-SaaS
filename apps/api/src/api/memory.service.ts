import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type MemoryCategory = 'identity' | 'preference' | 'project' | 'general';

export type MemoryCandidate = {
  category: MemoryCategory;
  content: string;
  preferredName?: string;
};

const SENSITIVE_PATTERNS = [
  /\b(password|passcode|pin|secret|api[_ -]?key|access[_ -]?token|refresh[_ -]?token|private[_ -]?key|ssn|social security)\b/i,
  /\b(AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z]{16,}|ghp_[0-9A-Za-z]{20,}|xox[baprs]-[0-9A-Za-z\-]{10,})\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b\d{3}-\d{2}-\d{4}\b/,
  /\b(?:\d[ -]*?){13,19}\b/,
];

export function containsSensitiveData(text: string): boolean {
  return SENSITIVE_PATTERNS.some(pattern => pattern.test(text));
}

function cleanSnippet(raw: string, maxLength = 240): string {
  return raw.replace(/\s+/g, ' ').trim().replace(/[.!?,;:]+$/, '').slice(0, maxLength);
}

export function extractMemoryCandidates(text: string): MemoryCandidate[] {
  const input = text.trim();
  if (!input || input.length > 2000 || containsSensitiveData(input)) return [];

  const candidates: MemoryCandidate[] = [];
  const nameMatch = input.match(/(?:^|[.!?\n]\s*)(?:my name is|call me|i am called|you can call me)\s+([A-Za-z][A-Za-z0-9 .'-]{0,60}?)(?=[.!?\n,]|$)/i);
  if (nameMatch?.[1]) {
    const preferredName = cleanSnippet(nameMatch[1], 80);
    if (preferredName && !/^(a|an|the|not|here|asking|testing)\b/i.test(preferredName)) {
      candidates.push({
        category: 'identity',
        content: `Preferred name: ${preferredName}`,
        preferredName,
      });
    }
  }

  const rememberMatch = input.match(/(?:^|[.!?\n]\s*)(?:please\s+)?remember\s+(?:that\s+)?([^.!?\n]{4,240})/i);
  if (rememberMatch?.[1]) {
    const fact = cleanSnippet(rememberMatch[1]);
    if (fact && !containsSensitiveData(fact)) {
      candidates.push({ category: 'general', content: fact });
    }
  }

  const preferMatch = input.match(/(?:^|[.!?\n]\s*)(?:i prefer|my preference is|please always)\s+([^.!?\n]{4,220})/i);
  if (preferMatch?.[1]) {
    const pref = cleanSnippet(preferMatch[1]);
    if (pref && !containsSensitiveData(pref)) {
      candidates.push({ category: 'preference', content: `Prefers: ${pref}` });
    }
  }

  return candidates;
}

@Injectable()
export class MemoryService {
  constructor(private db: PrismaService) {}

  async loadContext(userId: string, organizationId: string): Promise<{ userName?: string; memories: string[] }> {
    const [user, memories] = await Promise.all([
      this.db.user.findUnique({ where: { id: userId }, select: { name: true } }),
      this.db.userMemory.findMany({
        where: { userId, organizationId },
        orderBy: { updatedAt: 'desc' },
        take: 20,
        select: { content: true },
      }),
    ]);
    return {
      ...(user?.name ? { userName: user.name } : {}),
      memories: memories.map(item => item.content),
    };
  }

  async recordFromMessage(userId: string, organizationId: string, message: string): Promise<void> {
    const candidates = extractMemoryCandidates(message);
    if (!candidates.length) return;

    const existing = await this.db.userMemory.findMany({
      where: { userId, organizationId },
      select: { id: true, category: true, content: true },
    });

    for (const candidate of candidates) {
      if (candidate.preferredName) {
        await this.db.user.update({
          where: { id: userId },
          data: { name: candidate.preferredName },
        });
        const existingIdentity = existing.find(item => item.category === 'identity' && item.content.startsWith('Preferred name: '));
        if (existingIdentity) {
          if (existingIdentity.content !== candidate.content) {
            await this.db.userMemory.update({ where: { id: existingIdentity.id }, data: { content: candidate.content, source: 'assistant' } });
          }
          continue;
        }
      }

      const duplicate = existing.some(item => item.content.toLowerCase() === candidate.content.toLowerCase());
      if (!duplicate) {
        await this.db.userMemory.create({
          data: { userId, organizationId, category: candidate.category, content: candidate.content, source: 'assistant' },
        });
      }
    }
  }
}
