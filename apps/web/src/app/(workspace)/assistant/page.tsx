'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { streamAssistant, type AssistantReply } from '@/lib/voice';
import { AssistantMarkdown } from '@/components/assistant-markdown';
import { api } from '@/lib/api';

type Message = {
  role: 'user' | 'assistant';
  content: string;
  sources?: AssistantReply['sources'];
  knowledgeUsed?: boolean;
  id?: string;
};
type Conversation = { id: string; title: string; createdAt: string; messages: Array<Message & { createdAt: string }> };

export default function Assistant() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [conversation, setConversation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failedQuestion, setFailedQuestion] = useState('');
  const [firstTokenPending, setFirstTokenPending] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const refreshHistory = useCallback(async () => {
    try {
      const items = await api<Conversation[]>('/assistant/conversations');
      setConversations(items);
      setHistoryError('');
    } catch (cause) {
      setHistoryError(cause instanceof Error ? cause.message : 'Conversation history is unavailable.');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => { void refreshHistory(); }, [refreshHistory]);

  async function sendQuestion(question: string, addUserMessage = true) {
    if (!question.trim() || busy) return;
    const replyId = crypto.randomUUID();
    setMessages(current => [...current, ...(addUserMessage ? [{ role: 'user' as const, content: question }] : []), { role: 'assistant', content: '', id: replyId }]);
    setBusy(true);
    setFirstTokenPending(true);
    setError('');
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await streamAssistant(question, conversation || undefined, controller.signal, delta => {
        setFirstTokenPending(false);
        setMessages(current => current.map(message => message.id === replyId ? { ...message, content: message.content + delta } : message));
      }, setConversation);
      setMessages(current => current.map(message => message.id === replyId ? { ...message, sources: result.sources, knowledgeUsed: result.knowledge_used } : message));
      setFailedQuestion('');
      void refreshHistory();
    } catch (cause) {
      if (controller.signal.aborted) return;
      setError(cause instanceof Error ? cause.message : 'The assistant could not answer. Please retry.');
      setFailedQuestion(question);
    } finally {
      abortRef.current = null;
      setBusy(false);
      setFirstTokenPending(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const question = input.trim();
    if (!question || busy) return;
    setInput('');
    void sendQuestion(question);
  }

  function selectConversation(item: Conversation) {
    if (busy) return;
    setConversation(item.id);
    setMessages(item.messages.filter(message => message.role === 'user' || message.role === 'assistant').map(message => ({
      id: message.id,
      role: message.role,
      content: message.content,
      sources: Array.isArray(message.sources) ? message.sources as AssistantReply['sources'] : [],
      knowledgeUsed: Boolean(message.sources && Array.isArray(message.sources) && message.sources.length),
    })));
    setError('');
    setFailedQuestion('');
  }

  function newChat() {
    if (busy) return;
    setConversation('');
    setMessages([]);
    setInput('');
    setError('');
    setFailedQuestion('');
  }

  return <main className="content">
    <div className="pagehead">
      <div><div className="eyebrow">AI workspace</div><h1 className="title">Business assistant</h1>
        <p className="subtitle">Gemini answers general questions and uses your organization’s indexed knowledge when it matches.</p>
      </div><span className="pill">Human supervised</span>
    </div>
    <div className="assistant-workspace">
      <aside className="conversation-sidebar panel" aria-label="Conversation history">
        <div className="conversation-sidebar-head"><h2 className="panel-title">History</h2><button className="btn secondary" onClick={newChat} disabled={busy}>New chat</button></div>
        {historyLoading ? <p className="micro">Loading conversations…</p> : historyError ? <div className="notice error" role="alert">{historyError}<button className="btn secondary" onClick={() => { setHistoryLoading(true); void refreshHistory(); }}>Retry</button></div> : conversations.length === 0 ? <p className="micro">Your conversations will appear here.</p> : <div className="conversation-items">
          {conversations.map(item => <button key={item.id} className={`conversation-item ${conversation === item.id ? 'active' : ''}`} onClick={() => selectConversation(item)} disabled={busy}>
            <span>{item.title || item.messages.find(message => message.role === 'user')?.content || 'AI Assistant'}</span>
            <small>{new Date(item.createdAt).toLocaleDateString()}</small>
          </button>)}
        </div>}
      </aside>
      <section className="panel chat">
      <div className="messages">
        {messages.length === 0 && !busy && <div className="empty">Ask a general question or ask about your organization. Answers show when indexed company sources were used.</div>}
        {messages.map((message, index) => <article key={message.id ?? `${index}-${message.role}`} className={`bubble ${message.role}`}>
          {message.role === 'assistant' && <div className="micro" style={{ marginBottom: 6 }}>{message.knowledgeUsed ? 'Gemini · organization knowledge used' : 'Gemini · general answer, no indexed company source matched'}</div>}
          <AssistantMarkdown content={message.content} />
          {message.sources?.map(source => <div className="source" key={source.documentId}><b>Source: {source.fileName}</b><br />{source.excerpt}</div>)}
        </article>)}
        {busy && firstTokenPending && <div className="bubble assistant" role="status">Gemini is thinking…</div>}
      </div>
      {error && <div className="notice error" style={{ marginBottom: 10 }} role="alert">{error}{failedQuestion && <button className="btn secondary" style={{ marginLeft: 10 }} disabled={busy} onClick={() => void sendQuestion(failedQuestion, false)}>Retry</button>}</div>}
      <form className="chatform" onSubmit={submit}>
        <textarea className="textarea" aria-label="Question" placeholder="Ask a question about your business or anything else…" value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
        <button className="btn" disabled={busy || !input.trim()}>{busy ? 'Streaming…' : 'Send'}</button>
        {busy && <button className="btn secondary" type="button" onClick={() => abortRef.current?.abort()}>Stop generating</button>}
      </form>
      <div className="micro" style={{ marginTop: 8 }}>AI-generated content may be incomplete. Review source references before relying on company-specific answers.</div>
      </section>
    </div>
  </main>;
}
