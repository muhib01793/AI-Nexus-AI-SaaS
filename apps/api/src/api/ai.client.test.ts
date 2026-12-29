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
      for await (const _event of client.askStream({}, new AbortController().signal)) { /* no-op */ }
    }).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
