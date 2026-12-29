import { api } from './api';
import { startLiveVoice } from './live-voice';

jest.mock('./api', () => ({ api: jest.fn() }));
jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    interactions: { connect: jest.fn().mockResolvedValue({ receive: async function* () {}, complete: jest.fn(), detach: jest.fn(), send: jest.fn() }) },
  })),
  InteractionWebRTCTransport: jest.fn().mockImplementation(() => ({ setAudioEnabled: jest.fn() })),
}));

const mockedApi = jest.mocked(api);
const setMicrophone = (getUserMedia: jest.Mock) => Object.defineProperty(navigator, 'mediaDevices', {
  configurable: true,
  value: { getUserMedia },
});
const makeAudio = () => ({ pause: jest.fn(), play: jest.fn().mockResolvedValue(undefined), srcObject: null } as unknown as HTMLAudioElement);

describe('Gemini Live voice session lifecycle', () => {
  beforeEach(() => {
    mockedApi.mockReset();
    mockedApi.mockResolvedValue({ conversationId: 'conversation-1', interactionId: 'interaction-1', authToken: 'auth_tokens/scoped' } as never);
  });

  it('creates a live connection with an authenticated short-lived credential and cleans up tracks on stop', async () => {
    const stopTrack = jest.fn();
    setMicrophone(jest.fn().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] }));
    const callbacks = { onStatus: jest.fn(), onLine: jest.fn(), onError: jest.fn() };
    const audio = makeAudio();
    const controls = await startLiveVoice(audio, callbacks);
    expect(mockedApi).toHaveBeenCalledWith('/assistant/voice/session', { method: 'POST', body: '{}' });
    expect(callbacks.onStatus).toHaveBeenCalledWith('listening');
    controls.mute(true);
    controls.pause();
    controls.resume();
    await controls.stop();
    expect(stopTrack).toHaveBeenCalledTimes(1);
    expect(callbacks.onStatus).toHaveBeenLastCalledWith('ended');
  });

  it('reports microphone permission denial and does not request a live credential', async () => {
    const denied = new DOMException('denied', 'NotAllowedError');
    setMicrophone(jest.fn().mockRejectedValue(denied));
    await expect(startLiveVoice(makeAudio(), { onStatus: jest.fn(), onLine: jest.fn(), onError: jest.fn() }))
      .rejects.toThrow('Microphone permission was denied');
    expect(mockedApi).not.toHaveBeenCalled();
  });

  it('releases the microphone if WebRTC negotiation fails', async () => {
    const stopTrack = jest.fn();
    setMicrophone(jest.fn().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] }));
    const { GoogleGenAI } = jest.requireMock('@google/genai') as { GoogleGenAI: jest.Mock };
    GoogleGenAI.mockImplementationOnce(() => ({ interactions: { connect: jest.fn().mockRejectedValue(new Error('sdp details')) } }));
    await expect(startLiveVoice(makeAudio(), { onStatus: jest.fn(), onLine: jest.fn(), onError: jest.fn() }))
      .rejects.toThrow('Gemini could not establish the WebRTC voice connection');
    expect(stopTrack).toHaveBeenCalledTimes(1);
  });
});
