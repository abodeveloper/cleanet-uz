import { useCallback, useEffect, useRef, useState } from 'react';

export type VoicePhase =
  | 'idle'
  | 'recording'
  | 'transcribing'
  | 'unsupported';

const MAX_MS = 60_000;
/** Composer to‘lqini uchun — kam bo‘lsa chapda “bir necha chiziq” bo‘lib qoladi. */
const LEVEL_BARS = 28;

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
 * Dictation: mic → yozish → STT → matn maydonga.
 * Avtomatik yubormaydi — tahrir uchun. Matnga aylantirish chaqiruvchidan:
 * xodim chati va mijoz Kabineti har xil tokenda ishlaydi.
 */
export function useVoiceRecorder(
  transcribe: (blob: Blob) => Promise<string>,
  onTranscript?: (text: string) => void,
) {
  const [phase, setPhase] = useState<VoicePhase>(() =>
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator?.mediaDevices?.getUserMedia === 'function'
      ? 'idle'
      : 'unsupported',
  );
  const [elapsedMs, setElapsedMs] = useState(0);
  const [levels, setLevels] = useState<number[]>(() =>
    Array.from({ length: LEVEL_BARS }, () => 0.15),
  );
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);
  const maxRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const stopResolveRef = useRef<((blob: Blob | null) => void) | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;
  const transcribeRef = useRef(transcribe);
  transcribeRef.current = transcribe;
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
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const stopMeter = () => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    analyserRef.current = null;
    void audioCtxRef.current?.close().catch(() => undefined);
    audioCtxRef.current = null;
    setLevels(Array.from({ length: LEVEL_BARS }, () => 0.15));
  };

  const releaseStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    return () => {
      clearTimers();
      stopMeter();
      releaseStream();
      try {
        recorderRef.current?.stop();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const startMeter = (stream: MediaStream) => {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new Ctx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.7;
      source.connect(analyser);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      const data = new Uint8Array(analyser.frequencyBinCount);

      const pump = () => {
        const a = analyserRef.current;
        if (!a) return;
        a.getByteFrequencyData(data);
        const step = Math.floor(data.length / LEVEL_BARS);
        const next: number[] = [];
        for (let i = 0; i < LEVEL_BARS; i += 1) {
          let sum = 0;
          for (let j = 0; j < step; j += 1) sum += data[i * step + j] ?? 0;
          next.push(Math.min(1, Math.max(0.12, sum / step / 180)));
        }
        setLevels(next);
        rafRef.current = requestAnimationFrame(pump);
      };
      rafRef.current = requestAnimationFrame(pump);
    } catch {
      /* meter ixtiyoriy */
    }
  };

  const finishRecording = useCallback((): Promise<Blob | null> => {
    const rec = recorderRef.current;
    clearTimers();
    stopMeter();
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
        const text = (await transcribeRef.current(blob)).trim();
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
    [],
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
      startMeter(stream);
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
        stopMeter();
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
      stopMeter();
      releaseStream();
      setPhase('idle');
      setError('micDenied');
    }
  }, []);

  const cancel = useCallback(async () => {
    clearTimers();
    stopMeter();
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
    if (
      phaseRef.current === 'unsupported' ||
      phaseRef.current === 'transcribing'
    ) {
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
    levels,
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
