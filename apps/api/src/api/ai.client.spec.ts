import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { AiClient } from './ai.client';

describe('AiClient streaming proxy', () => {
  afterEach(() => jest.restoreAllMocks());

  it('forwards streaming events from FastAPI', async () => {
    const events = 'data: {"type":"delta","text":"hello"}\n\ndata: {"type":"done"}\n\n';
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(events, { status: 200 }));
    const config = { get: (_key: string, fallback: string) => fallback } as unknown as ConfigService;
    const client = new AiClient(config);
    const received = [];
    for await (const event of client.askStream({ question: 'hello' }, new AbortController().signal)) received.push(event);
    expect(received).toEqual([{ type: 'delta', text: 'hello' }, { type: 'done' }]);
  });

  it('surfaces sanitized pre-stream provider failures', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ detail: 'Gemini temporarily unavailable. Retry shortly.' }), { status: 503 }));
    const config = { get: (_key: string, fallback: string) => fallback } as unknown as ConfigService;
    const client = new AiClient(config);
    await expect(async () => {
      for await (const event of client.askStream({}, new AbortController().signal)) expect(event).toBeDefined();
    }).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('creates a Gemini Live session through the private AI service boundary', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ interactionId: 'int-1', authToken: 'auth_tokens/short-lived' }), { status: 200 }));
    const config = { get: (key: string, fallback: string) => key === 'AI_SERVICE_TOKEN' ? 'service-only-token' : fallback } as unknown as ConfigService;
    const client = new AiClient(config);
    await expect(client.createVoiceSession([{ role: 'user', content: 'hello' }])).resolves.toEqual({ interactionId: 'int-1', authToken: 'auth_tokens/short-lived' });
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toContain('/v1/voice/session');
    expect(new Headers(init?.headers).get('x-ai-service-token')).toBe('service-only-token');
    expect(JSON.parse(String(init?.body))).toEqual({ history: [{ role: 'user', content: 'hello' }] });
    expect(JSON.stringify(init)).not.toContain('GEMINI_API_KEY');
  });

  it('sanitizes live session provider failures and rejects malformed credentials', async () => {
    const config = { get: (_key: string, fallback: string) => fallback } as unknown as ConfigService;
    const client = new AiClient(config);
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('provider key detail', { status: 403 }));
    await expect(client.createVoiceSession([])).rejects.toThrow('Real-time voice is temporarily unavailable');
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ interactionId: 'int-2' }), { status: 200 }));
    await expect(client.createVoiceSession([])).rejects.toThrow('Voice service returned an invalid session');
  });

  it('forwards only the server-attested tenant and query to the knowledge search service', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ sources: [], knowledge_used: false }), { status: 200 }));
    const config = { get: (_key: string, fallback: string) => fallback } as unknown as ConfigService;
    await expect(new AiClient(config).searchVoiceKnowledge('tenant-from-guard', 'refund policy')).resolves.toEqual({ sources: [], knowledge_used: false });
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({ organization_id: 'tenant-from-guard', query: 'refund policy' });
  });
});
