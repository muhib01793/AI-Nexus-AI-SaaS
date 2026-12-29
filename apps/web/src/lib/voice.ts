import { apiStream } from './api';

export type AssistantReply = {
  conversationId: string;
  answer: string;
  sources: { documentId: string; fileName: string; excerpt: string }[];
  knowledge_used?: boolean;
  timings?: { retrieval_ms: number; first_token_ms: number; total_ms: number };
};

type StreamEvent = {
  type?: 'start' | 'delta' | 'meta' | 'done' | 'error';
  conversationId?: string;
  text?: string;
  message?: string;
  sources?: AssistantReply['sources'];
  knowledge_used?: boolean;
  timings?: AssistantReply['timings'];
};

export async function streamAssistant(
  question: string,
  conversationId?: string,
  signal?: AbortSignal,
  onDelta?: (text: string) => void,
  onStart?: (id: string) => void,
): Promise<AssistantReply> {
  const transcript = question.trim();
  if (!transcript) throw new Error('A question is required.');
  const response = await apiStream('/assistant/ask', {
    method: 'POST',
    signal,
    body: JSON.stringify({ question: transcript, ...(conversationId ? { conversationId } : {}) }),
  });
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  const cancelRead = () => { void reader.cancel().catch(() => undefined); };
  signal?.addEventListener('abort', cancelRead, { once: true });
  let buffer = '';
  let answer = '';
  let completed = false;
  let result: AssistantReply = { conversationId: conversationId ?? '', answer, sources: [] };
  const consume = (frame: string) => {
    const data = frame.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
    if (!data) return;
    const event = JSON.parse(data) as StreamEvent;
    if (event.type === 'start' && event.conversationId) {
      result.conversationId = event.conversationId;
      onStart?.(event.conversationId);
    } else if (event.type === 'delta' && event.text) {
      answer += event.text;
      result.answer = answer;
      onDelta?.(event.text);
    } else if (event.type === 'meta') {
      result = { ...result, sources: event.sources ?? [], knowledge_used: event.knowledge_used, timings: event.timings };
    } else if (event.type === 'done') {
      completed = true;
    } else if (event.type === 'error') {
      throw new Error(event.message ?? 'The assistant stream was interrupted. Please retry.');
    }
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let boundary: number;
      while ((boundary = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        consume(frame);
      }
      if (done) break;
    }
  } finally {
    signal?.removeEventListener('abort', cancelRead);
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  if (!signal?.aborted && !completed) throw new Error('The assistant stream was interrupted. Please retry.');
  if (!signal?.aborted && !answer) throw new Error('The assistant stream ended without an answer. Please retry.');
  return { ...result, answer };
}

export const askAssistant = streamAssistant;
