import { streamAssistant } from './voice';

const event = (payload: object) => `data: ${JSON.stringify(payload)}\n\n`;

describe('streaming voice assistant request', () => {
  afterEach(() => jest.restoreAllMocks());

  it('streams the actual transcript, reports first chunks and preserves conversation metadata', async () => {
    const body = [
      event({ type: 'start', conversationId: 'conversation-2' }),
      event({ type: 'delta', text: 'Gemini ' }),
      event({ type: 'delta', text: 'reply' }),
      event({ type: 'meta', sources: [], knowledge_used: false }),
      event({ type: 'done' }),
    ].join('');
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }));
    const chunks: string[] = [];
    const starts: string[] = [];
    await expect(streamAssistant('  What is our refund policy?  ', 'conversation-1', undefined, text => chunks.push(text), id => starts.push(id)))
      .resolves.toMatchObject({ answer: 'Gemini reply', conversationId: 'conversation-2', knowledge_used: false });
    const [, request] = fetch.mock.calls[0];
    expect(JSON.parse(String(request?.body))).toEqual({ question: 'What is our refund policy?', conversationId: 'conversation-1' });
    expect(new Headers(request?.headers).get('accept')).toBe('text/event-stream');
    expect(chunks).toEqual(['Gemini ', 'reply']);
    expect(starts).toEqual(['conversation-2']);
  });

  it('surfaces sanitized stream errors', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(event({ type: 'error', message: 'Assistant temporarily unavailable.' }), { status: 200 }));
    await expect(streamAssistant('Hello')).rejects.toThrow('Assistant temporarily unavailable.');
  });

  it('treats an incomplete SSE response as an interruption', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(event({ type: 'delta', text: 'partial' }), { status: 200 }));
    await expect(streamAssistant('hello')).rejects.toThrow('assistant stream was interrupted');
  });

  it('stops reading after cancellation and keeps the partial response', async () => {
    const encoder = new TextEncoder();
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(event({ type: 'delta', text: 'partial' })));
      },
      cancel() { cancelled = true; },
    });
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(stream, { status: 200 }));
    const abort = new AbortController();
    const result = await streamAssistant('hello', undefined, abort.signal, () => abort.abort());
    expect(result.answer).toBe('partial');
    expect(cancelled).toBe(true);
  });

  it('rejects empty transcripts', async () => {
    await expect(streamAssistant('   ')).rejects.toThrow('A question is required.');
  });
});
