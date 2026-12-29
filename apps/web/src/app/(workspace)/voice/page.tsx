'use client';

import { useEffect, useRef, useState } from 'react';
import { startLiveVoice, type LiveVoiceControls, type VoiceLine, type VoiceStatus } from '@/lib/live-voice';

const labels: Record<VoiceStatus | 'ready', string> = {
  ready: 'Ready when you are', connecting: 'Connecting securely…', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking',
  paused: 'Paused', reconnecting: 'Reconnecting…', ended: 'Session ended',
};

export default function Voice() {
  const [status, setStatus] = useState<VoiceStatus | 'ready'>('ready');
  const [lines, setLines] = useState<VoiceLine[]>([]);
  const [muted, setMuted] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState('');
  const [error, setError] = useState('');
  const controlsRef = useRef<LiveVoiceControls | null>(null);
  const conversationRef = useRef<string | undefined>(undefined);
  const audioRef = useRef<HTMLAudioElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const active = status !== 'ready' && status !== 'ended';

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [lines]);
  useEffect(() => {
    const refreshDevices = () => { void navigator.mediaDevices?.enumerateDevices().then(items => setDevices(items.filter(item => item.kind === 'audioinput'))).catch(() => undefined); };
    refreshDevices();
    navigator.mediaDevices?.addEventListener('devicechange', refreshDevices);
    return () => navigator.mediaDevices?.removeEventListener('devicechange', refreshDevices);
  }, []);
  useEffect(() => () => { void controlsRef.current?.stop(); }, []);

  async function start() {
    setError('');
    setLines([]);
    if (!audioRef.current) return;
    try {
      controlsRef.current = await startLiveVoice(audioRef.current, {
        onStatus: setStatus,
        onLine: line => setLines(current => [...current, line]),
        onError: setError,
      }, conversationRef.current, deviceId || undefined);
      conversationRef.current = controlsRef.current.conversationId;
      void navigator.mediaDevices?.enumerateDevices().then(items => setDevices(items.filter(item => item.kind === 'audioinput'))).catch(() => undefined);
    } catch (cause) {
      setStatus('ended');
      setError(cause instanceof Error ? cause.message : 'Could not start the Gemini voice session. Please retry.');
    }
  }

  async function stop() {
    await controlsRef.current?.stop();
    controlsRef.current = null;
  }

  function togglePause() {
    if (status === 'paused') controlsRef.current?.resume();
    else controlsRef.current?.pause();
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    controlsRef.current?.mute(next);
  }

  return <main className="content">
    <div className="pagehead"><div><div className="eyebrow">Gemini Live · WebRTC</div><h1 className="title">Voice assistant</h1>
      <p className="subtitle">Speak naturally, interrupt while the assistant is talking, and ask questions about your organization’s indexed knowledge.</p>
    </div></div>
    <section className="panel" style={{ maxWidth: 820 }}>
      <div className={`avatar ${active ? 'voice-active' : ''}`} style={{ height: 58, width: 58, fontSize: 22, marginBottom: 18 }} aria-hidden="true">◖</div>
      <h2 className="panel-title" aria-live="polite">{labels[status]}</h2>
      <p className="panel-subtitle">Audio connects directly to Google using a short-lived credential. Your permanent Gemini API key stays on the server.</p>
      <div className="voice-visualizer" aria-hidden="true">
        {Array.from({ length: 29 }, (_, index) => <span key={index} className="voice-bar" style={{ height: `${8 + ((index * 17) % 28)}px`, animationPlayState: active && !muted && status !== 'paused' ? 'running' : 'paused' }} />)}
      </div>
      {!active && devices.length > 1 && <label className="field" style={{ display: 'block', maxWidth: 360, marginBottom: 14 }}>
        <span className="micro">Microphone</span>
        <select className="input" value={deviceId} onChange={event => setDeviceId(event.target.value)} aria-label="Choose microphone">
          <option value="">System default</option>
          {devices.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Microphone ${index + 1}`}</option>)}
        </select>
      </label>}
      <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
        {!active ? <button className="btn" onClick={() => void start()}>Start voice session</button> : <>
          <button className="btn secondary" onClick={toggleMute} aria-pressed={muted}>{muted ? 'Unmute microphone' : 'Mute microphone'}</button>
          <button className="btn secondary" onClick={togglePause}>{status === 'paused' ? 'Resume session' : 'Pause session'}</button>
          <button className="btn secondary" onClick={() => void stop()}>End session</button>
        </>}
      </div>
      {lines.length > 0 && <div className="voice-transcript sectionspace" ref={scrollRef} aria-label="Live conversation transcript" aria-live="polite" style={{ maxHeight: 380, overflowY: 'auto' }}>
        {lines.map((line, index) => <article className="listitem" key={`${line.at}-${index}`} style={{ marginBottom: 9 }}>
          <span className="micro">{line.role === 'user' ? 'You' : 'AI Nexus'}</span><p style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>{line.text}</p>
        </article>)}
      </div>}
      {error && <div className="notice error sectionspace" role="alert">{error}</div>}
      <audio ref={audioRef} autoPlay playsInline aria-label="Gemini voice response audio" />
    </section>
  </main>;
}
