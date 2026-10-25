import { useCallback, useEffect, useRef, useState } from 'react';
import { aiAssistantApi } from './api';

export type AssistantVoicePhase =
  | 'idle'
  | 'recording'
  | 'transcribing'
  | 'unsupported';

const MAX_MS = 60_000;

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t));
}

/**
 * AI composer mikrofoni: bosib yozish → to‘xtatish → server STT → matn.
 * Avtomatik yubormaydi — odam matnni ko‘rib tuzatishi mumkin.
 */
export function useAssistantVoice(
  locale: string,
  onTranscript?: (text: string) => void,
) {
  const [phase, setPhase] = useState<AssistantVoicePhase>(() =>
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator?.mediaDevices?.getUserMedia === 'function'
      ? 'idle'
      : 'unsupported',
  );
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const tickRef = useRef<number | null>(null);
  const maxRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const stopResolveRef = useRef<((blob: Blob | null) => void) | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const clearTimers = () => {
    if (tickRef.current != null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (maxRef.current != null) {
      window.clearTimeout(maxRef.current);
      maxRef.current = null;
    }
  };

  const releaseStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    return () => {
      clearTimers();
      releaseStream();
      try {
        recorderRef.current?.stop();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const finishRecording = useCallback((): Promise<Blob | null> => {
    const rec = recorderRef.current;
    clearTimers();
    if (!rec || rec.state === 'inactive') {
      releaseStream();
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      stopResolveRef.current = resolve;
      try {
        rec.stop();
      } catch {
        stopResolveRef.current = null;
        releaseStream();
        resolve(null);
      }
    });
  }, []);

  const transcribeBlob = useCallback(
    async (blob: Blob | null): Promise<string | null> => {
      if (!blob || blob.size < 200) {
        setPhase('idle');
        setElapsedMs(0);
        setError('tooShort');
        return null;
      }
      setPhase('transcribing');
      try {
        const res = await aiAssistantApi.transcribe(blob, locale);
        const text = res.text.trim();
        setPhase('idle');
        setElapsedMs(0);
        if (!text) {
          setError('empty');
          return null;
        }
        setError(null);
        onTranscriptRef.current?.(text);
        return text;
      } catch {
        setPhase('idle');
        setElapsedMs(0);
        setError('failed');
        return null;
      }
    },
    [locale],
  );

  const stopAndTranscribe = useCallback(async (): Promise<string | null> => {
    if (phaseRef.current !== 'recording') return null;
    const blob = await finishRecording();
    return transcribeBlob(blob);
  }, [finishRecording, transcribeBlob]);

  const stopRef = useRef(stopAndTranscribe);
  stopRef.current = stopAndTranscribe;

  const start = useCallback(async () => {
    if (phaseRef.current !== 'idle') return;
    setError(null);
    setElapsedMs(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      streamRef.current = stream;
      const mime = pickMimeType();
      const rec = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      recorderRef.current = rec;

      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        clearTimers();
        const type = rec.mimeType || mime || 'audio/webm';
        const blob =
          chunksRef.current.length > 0
            ? new Blob(chunksRef.current, { type })
            : null;
        chunksRef.current = [];
        recorderRef.current = null;
        releaseStream();
        const resolve = stopResolveRef.current;
        stopResolveRef.current = null;
        resolve?.(blob);
      };

      rec.start(250);
      startedAtRef.current = Date.now();
      setPhase('recording');
      tickRef.current = window.setInterval(() => {
        setElapsedMs(Date.now() - startedAtRef.current);
      }, 200);
      maxRef.current = window.setTimeout(() => {
        void stopRef.current();
      }, MAX_MS);
    } catch {
      releaseStream();
      setPhase('idle');
      setError('micDenied');
    }
  }, []);

  const cancel = useCallback(async () => {
    clearTimers();
    chunksRef.current = [];
    if (recorderRef.current?.state === 'recording') {
      stopResolveRef.current = () => undefined;
      try {
        recorderRef.current.stop();
      } catch {
        /* ignore */
      }
    }
    releaseStream();
    recorderRef.current = null;
    setPhase('idle');
    setElapsedMs(0);
    setError(null);
  }, []);

  const toggle = useCallback(async () => {
    if (phaseRef.current === 'unsupported' || phaseRef.current === 'transcribing') {
      return;
    }
    if (phaseRef.current === 'recording') {
      await stopAndTranscribe();
      return;
    }
    await start();
  }, [start, stopAndTranscribe]);

  const clearError = useCallback(() => setError(null), []);

  return {
    phase,
    elapsedMs,
    error,
    clearError,
    start,
    stopAndTranscribe,
    cancel,
    toggle,
    supported: phase !== 'unsupported',
  };
}

export function formatVoiceElapsed(ms: number): string {
  const s = Math.min(60, Math.floor(ms / 1000));
  return `0:${String(s).padStart(2, '0')}`;
}
