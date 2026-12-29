import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type UploadFile = { buffer: Buffer; mimetype: string; originalname: string };

@Injectable()
export class AiClient {
  constructor(private config: ConfigService) {}
  async *askStream(payload: Record<string, unknown>, signal: AbortSignal): AsyncGenerator<Record<string, unknown>> {
    let response: Response;
    try {
      response = await fetch(`${this.config.get('AI_SERVICE_URL', 'http://localhost:8000')}/v1/assistant/ask`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'text/event-stream',
          'x-ai-service-token': this.config.get('AI_SERVICE_TOKEN', 'local-development-token-change-before-deploy'),
        },
        body: JSON.stringify(payload),
        signal,
      });
    } catch {
      if (signal.aborted) return;
      throw new ServiceUnavailableException('AI service is unavailable');
    }
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const detail = typeof body.detail === 'string' ? body.detail : 'Assistant provider is temporarily unavailable. Please retry.';
      throw new ServiceUnavailableException(detail);
    }
    if (!response.body) throw new ServiceUnavailableException('AI service returned an empty stream');
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const cancelRead = () => { void reader.cancel().catch(() => undefined); };
    signal.addEventListener('abort', cancelRead, { once: true });
    let buffer = '';
    let sawDone = false;
    try {
      while (!signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let boundary: number;
        while ((boundary = buffer.indexOf('\n\n')) >= 0) {
          const frame = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const data = frame.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
          if (!data) continue;
          try {
            const event = JSON.parse(data) as Record<string, unknown>;
            if (event.type === 'done') sawDone = true;
            yield event;
          }
          catch { throw new ServiceUnavailableException('AI service returned an invalid stream event'); }
        }
      }
    } finally {
      signal.removeEventListener('abort', cancelRead);
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
    if (!signal.aborted && !sawDone) throw new ServiceUnavailableException('Assistant stream ended unexpectedly. Please retry.');
  }
  async ask(payload: Record<string, unknown>) {
    try {
      const response = await fetch(`${this.config.get('AI_SERVICE_URL', 'http://localhost:8000')}/v1/assistant/ask`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-ai-service-token': this.config.get('AI_SERVICE_TOKEN', 'local-development-token-change-before-deploy') }, body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        const detail = typeof body.detail === 'string' ? body.detail : `AI service returned ${response.status}`;
        throw new ServiceUnavailableException(detail);
      }
      return await response.json();
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException('AI service is unavailable');
    }
  }
  async createVoiceSession(
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    memory?: { userName?: string; memories?: string[] },
  ) {
    try {
      const response = await fetch(`${this.config.get('AI_SERVICE_URL', 'http://localhost:8000')}/v1/voice/session`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-ai-service-token': this.config.get('AI_SERVICE_TOKEN', 'local-development-token-change-before-deploy') },
        body: JSON.stringify({
          history,
          ...(memory?.userName ? { user_name: memory.userName } : {}),
          ...(memory?.memories?.length ? { memories: memory.memories } : {}),
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new ServiceUnavailableException('Real-time voice is temporarily unavailable. Check Gemini configuration and retry.');
      const result = await response.json() as { interactionId?: string; authToken?: string; expiresAt?: string };
      if (!result.interactionId || !result.authToken) throw new ServiceUnavailableException('Voice service returned an invalid session.');
      return result;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException('Real-time voice is temporarily unavailable. Please retry.');
    }
  }
  async searchVoiceKnowledge(organizationId: string, query: string) {
    try {
      const response = await fetch(`${this.config.get('AI_SERVICE_URL', 'http://localhost:8000')}/v1/voice/knowledge-search`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-ai-service-token': this.config.get('AI_SERVICE_TOKEN', 'local-development-token-change-before-deploy') },
        body: JSON.stringify({ organization_id: organizationId, query }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new ServiceUnavailableException('Company knowledge search is temporarily unavailable.');
      return await response.json() as { sources: Array<{ documentId: string; fileName: string; excerpt: string }>; knowledge_used: boolean };
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException('Company knowledge search is temporarily unavailable.');
    }
  }
  async endVoiceSession(interactionId: string, authToken: string) {
    try {
      const response = await fetch(`${this.config.get('AI_SERVICE_URL', 'http://localhost:8000')}/v1/voice/session/end`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-ai-service-token': this.config.get('AI_SERVICE_TOKEN', 'local-development-token-change-before-deploy') },
        body: JSON.stringify({ interaction_id: interactionId, auth_token: authToken }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new ServiceUnavailableException('Temporary voice credential cleanup failed.');
      return { revoked: true };
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException('Temporary voice credential cleanup failed.');
    }
  }
  async get(path: string) {
    try {
      const response = await fetch(`${this.config.get('AI_SERVICE_URL', 'http://localhost:8000')}${path}`, { headers: { 'x-ai-service-token': this.config.get('AI_SERVICE_TOKEN', 'local-development-token-change-before-deploy') }, signal: AbortSignal.timeout(45_000) });
      if (!response.ok) throw new ServiceUnavailableException(`AI service returned ${response.status}`);
      return await response.json();
    } catch (error) { if (error instanceof ServiceUnavailableException) throw error; throw new ServiceUnavailableException('AI service is unavailable'); }
  }
  async upload(organizationId: string, file: UploadFile) {
    const body = new FormData();
    body.append('organization_id', organizationId);
    body.append('file', new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), file.originalname);
    const response = await fetch(`${this.config.get('AI_SERVICE_URL', 'http://localhost:8000')}/v1/knowledge/upload`, { method: 'POST', headers: { 'x-ai-service-token': this.config.get('AI_SERVICE_TOKEN', 'local-development-token-change-before-deploy') }, body, signal: AbortSignal.timeout(90_000) });
    if (!response.ok) throw new ServiceUnavailableException('Knowledge indexing failed');
    return response.json();
  }
}
