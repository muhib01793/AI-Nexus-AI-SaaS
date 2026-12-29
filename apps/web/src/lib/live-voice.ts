'use client';

import { GoogleGenAI, InteractionWebRTCTransport, type InteractionWebRTCConnection } from '@google/genai';
import { api } from './api';

export type VoiceStatus = 'connecting' | 'listening' | 'thinking' | 'speaking' | 'paused' | 'reconnecting' | 'ended';
export type VoiceLine = { role: 'user' | 'assistant'; text: string; at: number };
export type VoiceCallbacks = {
  onStatus: (status: VoiceStatus) => void;
  onLine: (line: VoiceLine) => void;
  onError: (message: string) => void;
};

type LiveSessionInfo = { conversationId: string; interactionId: string; authToken: string; expiresAt?: string };
type LiveEvent = { event_type?: string; transcript_id?: string; source?: string; transcription_type?: string; text?: string; status?: string; call_id?: string; name?: string; arguments?: Record<string, unknown>; error?: { message?: string } };

export type LiveVoiceControls = {
  conversationId: string;
  mute: (muted: boolean) => void;
  pause: () => void;
  resume: () => void;
  stop: () => Promise<void>;
};

export async function startLiveVoice(audioElement: HTMLAudioElement, callbacks: VoiceCallbacks, conversationId?: string, deviceId?: string): Promise<LiveVoiceControls> {
  callbacks.onStatus('connecting');
  let mediaStream: MediaStream;
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: { ...(deviceId ? { deviceId: { exact: deviceId } } : {}), echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotAllowedError') throw new Error('Microphone permission was denied. Allow access in browser settings and retry.');
    if (error instanceof DOMException && error.name === 'NotFoundError') throw new Error('No microphone is available. Connect or enable a microphone and retry.');
    throw new Error('Could not access the microphone. Use HTTPS or localhost and check browser permissions.');
  }

  let live: LiveSessionInfo;
  try {
    live = await api<LiveSessionInfo>('/assistant/voice/session', {
      method: 'POST', body: JSON.stringify(conversationId ? { conversationId } : {}),
    });
  } catch (error) {
    mediaStream.getTracks().forEach(track => track.stop());
    throw error;
  }
  const client = new GoogleGenAI({ apiKey: live.authToken, apiVersion: 'v1beta' });
  const transport = new InteractionWebRTCTransport({ mediaStream, audioElement });
  let session: InteractionWebRTCConnection;
  try {
    session = await client.interactions.connect(live.interactionId, { transport, api_version: 'v1beta' }, { timeout_ms: 30_000 });
  } catch {
    mediaStream.getTracks().forEach(track => track.stop());
    throw new Error('Gemini could not establish the WebRTC voice connection. Check network access and retry.');
  }
  let stopped = false;
  let paused = false;
  let muted = false;
  const transcripts = new Map<string, { role: 'user' | 'assistant'; parts: string[] }>();
  callbacks.onStatus('listening');

  const receive = async () => {
    while (!stopped) {
      let reconnect = false;
      try {
        for await (const rawEvent of session.receive()) {
          if (stopped) break;
          const event = rawEvent as LiveEvent;
          if (event.event_type === 'interaction.requires_reconnection') {
            callbacks.onStatus('reconnecting');
            session.detach();
            reconnect = true;
            break;
          }
          if (event.event_type === 'output.transcript.start' && event.transcript_id) {
            transcripts.set(event.transcript_id, { role: event.source === 'user' ? 'user' : 'assistant', parts: [] });
            if (event.source === 'model') callbacks.onStatus('speaking');
          } else if (event.event_type === 'output.transcript.delta' && event.transcript_id && event.text && event.transcription_type !== 'interim') {
            transcripts.get(event.transcript_id)?.parts.push(event.text);
          } else if (event.event_type === 'output.transcript.stop' && event.transcript_id) {
            const transcript = transcripts.get(event.transcript_id);
            transcripts.delete(event.transcript_id);
            const text = transcript?.parts.join('').trim();
            if (transcript && text) {
              const line = { role: transcript.role, text, at: Date.now() } as const;
              callbacks.onLine(line);
              void api(`/assistant/voice/${encodeURIComponent(live.conversationId)}/transcript`, {
                method: 'POST', body: JSON.stringify({ role: transcript.role, content: text }),
              }).catch(() => callbacks.onError('The live transcript could not be saved. The voice session is still active.'));
            }
          } else if (event.event_type === 'interaction.status_update') {
            if (event.status === 'idle' && !paused) callbacks.onStatus('listening');
            else if (event.status === 'requires_action') callbacks.onStatus('thinking');
          } else if (event.event_type === 'output.interrupted') {
            callbacks.onStatus(paused ? 'paused' : 'listening');
          } else if (event.event_type === 'function_call' && event.name === 'search_company_knowledge' && event.call_id) {
            callbacks.onStatus('thinking');
            try {
              const query = String(event.arguments?.query ?? '').slice(0, 2000);
              const result = await api(`/assistant/voice/${encodeURIComponent(live.conversationId)}/knowledge`, { method: 'POST', body: JSON.stringify({ query }) });
              await session.send({ event_type: 'function_result', call_id: event.call_id, name: event.name, is_error: false, result });
            } catch {
              await session.send({ event_type: 'function_result', call_id: event.call_id, name: event.name, is_error: true, result: { message: 'Company knowledge search is unavailable.' } });
            }
          } else if (event.event_type === 'error') {
            callbacks.onError(event.error?.message ? 'Gemini voice reported a session error. End this session and try again.' : 'The Gemini voice session encountered an error.');
          }
        }
      } catch {
        if (stopped) break;
        callbacks.onError('The voice connection was interrupted. Reconnecting…');
        reconnect = true;
      }
      if (!reconnect || stopped) break;
      try {
        await new Promise(resolve => setTimeout(resolve, 600));
        session = await client.interactions.connect(live.interactionId, { transport, api_version: 'v1beta' }, { timeout_ms: 30_000 });
        callbacks.onStatus(paused ? 'paused' : 'listening');
      } catch {
        callbacks.onError('Could not reconnect to Gemini voice. End the session and start a new one.');
        break;
      }
    }
  };
  void receive();

  const controls: LiveVoiceControls = {
    conversationId: live.conversationId,
    mute: next => { muted = next; transport.setAudioEnabled(!muted && !paused); },
    pause: () => { paused = true; transport.setAudioEnabled(false); audioElement.pause(); callbacks.onStatus('paused'); },
    resume: () => { paused = false; transport.setAudioEnabled(!muted); void audioElement.play().catch(() => undefined); callbacks.onStatus('listening'); },
    stop: async () => {
      if (stopped) return;
      stopped = true;
      try { await session.complete(); } catch { session.detach(); }
      mediaStream.getTracks().forEach(track => track.stop());
      audioElement.pause();
      audioElement.srcObject = null;
      await api(`/assistant/voice/${encodeURIComponent(live.conversationId)}/end`, {
        method: 'POST', body: JSON.stringify({ interactionId: live.interactionId, authToken: live.authToken }),
      }).catch(() => callbacks.onError('The session ended, but the temporary credential could not be revoked immediately.'));
      callbacks.onStatus('ended');
    },
  };
  return controls;
}
