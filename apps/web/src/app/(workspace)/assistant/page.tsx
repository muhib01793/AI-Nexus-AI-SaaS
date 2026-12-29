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
type Conversation = { id: string; title: string; createdAt: string; updatedAt?: string; messages: Array<Message & { createdAt: string }> };
type MemoryItem = { id: string; category: 'identity' | 'preference' | 'project' | 'general'; content: string; source: string; updatedAt: string };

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
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingId, setRenamingId] = useState('');
  const [renameText, setRenameText] = useState('');
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [preferredName, setPreferredName] = useState('');
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [newMemory, setNewMemory] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryItem['category']>('preference');
  const [editingMemoryId, setEditingMemoryId] = useState('');
  const [editingMemoryText, setEditingMemoryText] = useState('');
  const [memoryStatus, setMemoryStatus] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const refreshHistory = useCallback(async (query = '') => {
    try {
      const path = query.trim() ? `/assistant/conversations?q=${encodeURIComponent(query.trim())}` : '/assistant/conversations';
      const items = await api<Conversation[]>(path);
      setConversations(items);
      setHistoryError('');
    } catch (cause) {
      setHistoryError(cause instanceof Error ? cause.message : 'Conversation history is unavailable.');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const refreshMemory = useCallback(async () => {
    try {
      const [me, list] = await Promise.all([
        api<{ user: { id: string; name: string; email: string } }>('/me'),
        api<MemoryItem[]>('/memories'),
      ]);
      setPreferredName(me.user.name ?? '');
      setMemories(list);
    } catch {
      // Keep UI usable even if optional memory load fails transiently.
    }
  }, []);

  useEffect(() => {
    void refreshHistory(searchQuery);
  }, [refreshHistory, searchQuery]);

  useEffect(() => {
    void refreshMemory();
  }, [refreshMemory]);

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
      void refreshHistory(searchQuery);
      void refreshMemory();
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

  async function saveRename(id: string) {
    const title = renameText.trim();
    if (!title) return;
    try {
      await api(`/assistant/conversations/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ title }) });
      setRenamingId('');
      setRenameText('');
      await refreshHistory(searchQuery);
    } catch (cause) {
      setHistoryError(cause instanceof Error ? cause.message : 'Could not rename conversation.');
    }
  }

  async function removeConversation(id: string) {
    if (busy) return;
    try {
      await api(`/assistant/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (conversation === id) newChat();
      await refreshHistory(searchQuery);
    } catch (cause) {
      setHistoryError(cause instanceof Error ? cause.message : 'Could not delete conversation.');
    }
  }

  async function saveProfileName(event: FormEvent) {
    event.preventDefault();
    const name = preferredName.trim();
    if (!name) return;
    setMemoryStatus('');
    try {
      await api('/me', { method: 'PATCH', body: JSON.stringify({ name }) });
      setMemoryStatus('Preferred name saved.');
      await refreshMemory();
    } catch (cause) {
      setMemoryStatus(cause instanceof Error ? cause.message : 'Could not update name.');
    }
  }

  async function addMemory(event: FormEvent) {
    event.preventDefault();
    const content = newMemory.trim();
    if (!content) return;
    setMemoryStatus('');
    try {
      await api('/memories', { method: 'POST', body: JSON.stringify({ content, category: newCategory }) });
      setNewMemory('');
      setMemoryStatus('Memory saved.');
      await refreshMemory();
    } catch (cause) {
      setMemoryStatus(cause instanceof Error ? cause.message : 'Could not save memory.');
    }
  }

  async function saveMemoryEdit(id: string) {
    const content = editingMemoryText.trim();
    if (!content) return;
    setMemoryStatus('');
    try {
      await api(`/memories/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ content }) });
      setEditingMemoryId('');
      setEditingMemoryText('');
      await refreshMemory();
    } catch (cause) {
      setMemoryStatus(cause instanceof Error ? cause.message : 'Could not update memory.');
    }
  }

  async function removeMemory(id: string) {
    setMemoryStatus('');
    try {
      await api(`/memories/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refreshMemory();
    } catch (cause) {
      setMemoryStatus(cause instanceof Error ? cause.message : 'Could not delete memory.');
    }
  }

  return <main className="content">
    <div className="pagehead">
      <div><div className="eyebrow">AI workspace</div><h1 className="title">Business assistant</h1>
        <p className="subtitle">Gemini answers general questions, remembers your preferences, and uses your organization’s indexed knowledge when it matches.</p>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="btn secondary" type="button" onClick={() => setMemoryOpen(open => !open)} aria-expanded={memoryOpen}>
          Memory ({memories.length})
        </button>
        <span className="pill">Human supervised</span>
      </div>
    </div>

    {memoryOpen && <section className="panel memory-panel" aria-label="User identity and memory">
      <div className="memory-grid">
        <form onSubmit={saveProfileName} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="micro" htmlFor="preferred-name-input">Preferred name</label>
          <input id="preferred-name-input" className="input" style={{ maxWidth: 260 }} value={preferredName} onChange={event => setPreferredName(event.target.value)} placeholder="Your name" />
          <button className="btn secondary" type="submit">Save name</button>
        </form>
        <form onSubmit={addMemory} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select className="input" style={{ maxWidth: 150 }} value={newCategory} onChange={event => setNewCategory(event.target.value as MemoryItem['category'])} aria-label="Memory category">
            <option value="preference">Preference</option>
            <option value="project">Project</option>
            <option value="identity">Identity</option>
            <option value="general">General</option>
          </select>
          <input className="input" style={{ flex: '1 1 240px' }} value={newMemory} onChange={event => setNewMemory(event.target.value)} placeholder="Add a persistent memory (never store passwords or API keys)…" />
          <button className="btn" type="submit" disabled={!newMemory.trim()}>Add memory</button>
        </form>
        {memoryStatus && <div className="micro" role="status">{memoryStatus}</div>}
        {memories.length === 0 ? <p className="micro">No saved memories yet. Say &ldquo;My name is…&rdquo; or add a preference above.</p> : <div className="memory-list">
          {memories.map(item => <div key={item.id} className="memory-item">
            {editingMemoryId === item.id ? (
              <div style={{ display: 'flex', gap: 6, flex: 1 }}>
                <input className="input" value={editingMemoryText} onChange={event => setEditingMemoryText(event.target.value)} aria-label="Edit memory" />
                <button className="btn secondary" type="button" onClick={() => void saveMemoryEdit(item.id)}>Save</button>
                <button className="btn secondary" type="button" onClick={() => setEditingMemoryId('')}>Cancel</button>
              </div>
            ) : (
              <>
                <div style={{ minWidth: 0 }}>
                  <span className="micro" style={{ textTransform: 'uppercase', marginRight: 8 }}>{item.category}</span>
                  <span>{item.content}</span>
                </div>
                <div className="conversation-actions">
                  <button className="icon-btn" type="button" onClick={() => { setEditingMemoryId(item.id); setEditingMemoryText(item.content); }} aria-label="Edit memory">Edit</button>
                  <button className="icon-btn" type="button" onClick={() => void removeMemory(item.id)} aria-label="Delete memory">Delete</button>
                </div>
              </>
            )}
          </div>)}
        </div>}
      </div>
    </section>}

    <div className="assistant-workspace">
      <aside className="conversation-sidebar panel" aria-label="Conversation history">
        <div className="conversation-sidebar-head"><h2 className="panel-title">History</h2><button className="btn secondary" onClick={newChat} disabled={busy}>New chat</button></div>
        <input className="input" style={{ marginBottom: 10 }} value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Search history…" aria-label="Search conversation history" />
        {historyLoading ? <p className="micro">Loading conversations…</p> : historyError ? <div className="notice error" role="alert">{historyError}<button className="btn secondary" onClick={() => { setHistoryLoading(true); void refreshHistory(searchQuery); }}>Retry</button></div> : conversations.length === 0 ? <p className="micro">Your conversations will appear here.</p> : <div className="conversation-items">
          {conversations.map(item => renamingId === item.id ? (
            <div key={item.id} style={{ display: 'flex', gap: 4 }}>
              <input className="input" value={renameText} onChange={event => setRenameText(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') void saveRename(item.id); if (event.key === 'Escape') setRenamingId(''); }} aria-label="Rename conversation" />
              <button className="icon-btn" type="button" onClick={() => void saveRename(item.id)}>Save</button>
            </div>
          ) : (
            <div key={item.id} className="conversation-row">
              <button className={`conversation-item ${conversation === item.id ? 'active' : ''}`} onClick={() => selectConversation(item)} disabled={busy}>
                <span>{item.title || item.messages.find(message => message.role === 'user')?.content || 'AI Assistant'}</span>
                <small>{new Date(item.updatedAt ?? item.createdAt).toLocaleDateString()}</small>
              </button>
              <div className="conversation-actions">
                <button className="icon-btn" type="button" title="Rename" aria-label={`Rename ${item.title || 'conversation'}`} onClick={() => { setRenamingId(item.id); setRenameText(item.title || ''); }} disabled={busy}>✎</button>
                <button className="icon-btn" type="button" title="Delete" aria-label={`Delete ${item.title || 'conversation'}`} onClick={() => void removeConversation(item.id)} disabled={busy}>×</button>
              </div>
            </div>
          ))}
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
