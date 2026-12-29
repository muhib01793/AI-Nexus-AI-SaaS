import { api, apiStream } from './api';
describe('API client', () => {
  afterEach(() => jest.restoreAllMocks());
  it('returns parsed backend data for a successful response', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ value: 7 }), { status: 200, headers: { 'content-type': 'application/json' } }));
    await expect(api('/health')).resolves.toEqual({ value: 7 });
  });
  it('surfaces API failures instead of fabricating success data', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ message: 'Database unavailable' }), { status: 503, headers: { 'content-type': 'application/json' } }));
    await expect(api('/dashboard')).rejects.toThrow('Database unavailable');
  });
  it('requests a streamed authenticated assistant response', async () => {
    const response = new Response('data: {}\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(response);
    await expect(apiStream('/assistant/ask', { method: 'POST', body: JSON.stringify({ question: 'hello' }) })).resolves.toBe(response);
    expect(new Headers(fetch.mock.calls[0][1]?.headers).get('accept')).toBe('text/event-stream');
  });
});
