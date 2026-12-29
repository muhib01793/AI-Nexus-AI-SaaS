# Voice AI documentation

The browser page uses Web Speech `SpeechRecognition` / `webkitSpeechRecognition` for one utterance and `speechSynthesis` for spoken output. It sends recognized text to the same authenticated, tenant-scoped assistant endpoint as text chat. The endpoint streams Gemini deltas through NestJS; voice displays them as they arrive, then speaks the completed answer. Users can stop recognition, generation and synthesis.

Browser speech support and language availability vary. Recognition may use browser-vendor services and may send audio outside the application; review browser/provider privacy policies before enabling this with sensitive content. The implementation is turn-based and not real-time duplex voice. No server-side audio recording is stored. Completed text history is stored by the assistant API; cancelling a response does not store a partial assistant turn.
