'use client';

import { useRef, useState } from 'react';
import { streamAssistant } from '@/lib/voice';
import { AssistantMarkdown } from '@/components/assistant-markdown';

type SpeechRecognitionResult = { 0: { transcript: string } };
type SpeechRecognitionEvent = { results: ArrayLike<SpeechRecognitionResult> };
type SpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechConstructor = new () => SpeechRec;

declare global {
  interface Window {
    SpeechRecognition?: SpeechConstructor;
    webkitSpeechRecognition?: SpeechConstructor;
  }
}

const speechErrors: Record<string, string> = {
  'not-allowed': 'Microphone permission was denied. Allow microphone access in your browser settings and try again.',
  'service-not-allowed': 'The browser speech service is not allowed. Check browser privacy settings.',
  'audio-capture': 'No microphone is available. Connect or enable a microphone and retry.',
  'no-speech': 'No speech was detected. Try again and speak after listening starts.',
  network: 'The browser speech recognition service could not be reached. Check your connection and retry.',
};

export default function Voice() {
  const [status, setStatus] = useState<'idle' | 'listening' | 'processing' | 'streaming' | 'speaking'>('idle');
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState('');
  const [conversation, setConversation] = useState('');
  const [error, setError] = useState('');
  const recognition = useRef<SpeechRec | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  function start() {
    setError('');
    const Speech = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Speech) {
      setError('Speech recognition is unavailable in this browser. Try a supported Chromium browser or use the AI Assistant text chat.');
      return;
    }
    try {
      const current = new Speech();
      recognition.current = current;
      current.lang = navigator.language || 'en-US';
      current.continuous = false;
      current.interimResults = false;
      current.onresult = event => {
        const transcript = event.results[0]?.[0]?.transcript?.trim() ?? '';
        if (!transcript) {
          setError('No speech was transcribed. Try again and speak after listening starts.');
          setStatus('idle');
          return;
        }
        setText(transcript);
        setAnswer('');
        void ask(transcript);
      };
      current.onerror = event => {
        setError(speechErrors[event.error] ?? `Speech recognition failed (${event.error}). Check microphone permission and retry.`);
        setStatus('idle');
      };
      current.onend = () => setStatus(value => value === 'listening' ? 'idle' : value);
      current.start();
      setStatus('listening');
    } catch {
      setError('Could not start microphone capture. Check browser microphone permission and use localhost or HTTPS.');
      setStatus('idle');
    }
  }

  async function ask(transcript: string) {
    if (!transcript.trim()) return;
    setStatus('processing');
    setError('');
    const controller = new AbortController();
    abortRef.current = controller;
    let streamedText = '';
    try {
      const result = await streamAssistant(transcript, conversation || undefined, controller.signal, delta => {
        streamedText += delta;
        setAnswer(streamedText);
        setStatus('streaming');
      }, setConversation);
      setConversation(result.conversationId);
      setAnswer(result.answer);
      if ('speechSynthesis' in window) {
        setStatus('speaking');
        const utterance = new SpeechSynthesisUtterance(result.answer);
        utterance.onend = () => setStatus('idle');
        utterance.onerror = () => {
          setError('The answer is ready, but browser speech playback failed.');
          setStatus('idle');
        };
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
      } else {
        setError('The answer is ready, but text-to-speech is unavailable in this browser.');
        setStatus('idle');
      }
    } catch (cause) {
      if (controller.signal.aborted) { setStatus('idle'); return; }
      setError(cause instanceof Error ? cause.message : 'Assistant unavailable. Retry the recognized question.');
      setStatus('idle');
    } finally {
      abortRef.current = null;
    }
  }

  function stop() {
    recognition.current?.stop();
    abortRef.current?.abort();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setStatus('idle');
  }

  return <main className="content">
    <div className="pagehead"><div><div className="eyebrow">Browser voice interface</div><h1 className="title">Voice assistant</h1>
      <p className="subtitle">Your spoken question is transcribed in the browser, answered by the same Gemini assistant, and read aloud.</p>
    </div></div>
    <section className="panel" style={{ maxWidth: 760 }}>
      <div className="avatar" style={{ height: 58, width: 58, fontSize: 22, marginBottom: 18 }}>◖</div>
      <h2 className="panel-title">{status === 'listening' ? 'Listening…' : status === 'processing' ? 'Connecting…' : status === 'streaming' ? 'Answering…' : status === 'speaking' ? 'Speaking…' : 'Ready when you are'}</h2>
      <p className="panel-subtitle">Choose Start listening and allow microphone access when your browser asks. Voice turns use your authenticated organization session.</p>
      <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
        <button className="btn" onClick={start} disabled={status !== 'idle'}>Start listening</button>
        <button className="btn secondary" onClick={stop}>Stop / end</button>
        {text && status === 'idle' && error && <button className="btn secondary" onClick={() => void ask(text)}>Retry answer</button>}
      </div>
      {text && <div className="listitem sectionspace"><span className="micro">Recognized speech</span><p>{text}</p></div>}
      {answer && <div className="listitem sectionspace"><span className="micro">Gemini response</span><AssistantMarkdown content={answer} /></div>}
      {error && <div className="notice error sectionspace" role="alert">{error}</div>}
    </section>
  </main>;
}
