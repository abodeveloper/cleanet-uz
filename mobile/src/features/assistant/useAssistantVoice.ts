import { Audio } from 'expo-av';
import { useCallback, useEffect, useRef, useState } from 'react';
import { postMultipart } from '~/lib/upload-form-data';

export type VoicePhase = 'idle' | 'recording' | 'transcribing';

const MAX_MS = 60_000;

type TranscribeResponse = { text: string; model: string };

/**
 * Mobil AI mikrofoni — expo-av yozuv + server STT.
 * Matn inputga tushadi; avtomatik yuborilmaydi.
 */
export function useAssistantVoice(
  locale: string,
  onTranscript: (text: string) => void,
) {
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const maxRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAtRef = useRef(0);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const clearTimers = () => {
    if (tickRef.current) clearInterval(tickRef.current);
    if (maxRef.current) clearTimeout(maxRef.current);
    tickRef.current = null;
    maxRef.current = null;
  };

  useEffect(() => {
    return () => {
      clearTimers();
      void recordingRef.current?.stopAndUnloadAsync().catch(() => undefined);
      recordingRef.current = null;
    };
  }, []);

  const transcribeUri = useCallback(
    async (uri: string) => {
      setPhase('transcribing');
      try {
        const form = new FormData();
        // HIGH_QUALITY preset odatda m4a/mp4 beradi.
        form.append('audio', {
          uri,
          name: 'voice.m4a',
          type: 'audio/mp4',
        } as unknown as Blob);
        if (locale) form.append('locale', locale);

        const data = await postMultipart<TranscribeResponse>(
          '/ai/assistant/transcribe',
          form,
        );
        const text = data.text.trim();
        setPhase('idle');
        setElapsedMs(0);
        if (!text) return { ok: false as const, error: 'empty' as const };
        onTranscriptRef.current(text);
        return { ok: true as const };
      } catch {
        setPhase('idle');
        setElapsedMs(0);
        return { ok: false as const, error: 'failed' as const };
      }
    },
    [locale],
  );

  const stopAndTranscribe = useCallback(async () => {
    if (phaseRef.current !== 'recording') return null;
    clearTimers();
    const rec = recordingRef.current;
    recordingRef.current = null;
    if (!rec) {
      setPhase('idle');
      return null;
    }
    try {
      await rec.stopAndUnloadAsync();
      const uri = rec.getURI();
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      });
      if (!uri) {
        setPhase('idle');
        return { error: 'failed' as const };
      }
      return transcribeUri(uri);
    } catch {
      setPhase('idle');
      setElapsedMs(0);
      return { error: 'failed' as const };
    }
  }, [transcribeUri]);

  const stopRef = useRef(stopAndTranscribe);
  stopRef.current = stopAndTranscribe;

  const start = useCallback(async () => {
    if (phaseRef.current !== 'idle') return { error: null };
    const perm = await Audio.requestPermissionsAsync();
    if (!perm.granted) {
      return { error: 'micDenied' as const };
    }
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY,
      );
      recordingRef.current = recording;
      startedAtRef.current = Date.now();
      setElapsedMs(0);
      setPhase('recording');
      tickRef.current = setInterval(() => {
        setElapsedMs(Date.now() - startedAtRef.current);
      }, 200);
      maxRef.current = setTimeout(() => {
        void stopRef.current();
      }, MAX_MS);
      return { error: null };
    } catch {
      setPhase('idle');
      return { error: 'failed' as const };
    }
  }, []);

  const cancel = useCallback(async () => {
    clearTimers();
    const rec = recordingRef.current;
    recordingRef.current = null;
    if (rec) {
      try {
        await rec.stopAndUnloadAsync();
      } catch {
        /* ignore */
      }
    }
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
    }).catch(() => undefined);
    setPhase('idle');
    setElapsedMs(0);
  }, []);

  const toggle = useCallback(async () => {
    if (phaseRef.current === 'transcribing') return null;
    if (phaseRef.current === 'recording') {
      return stopAndTranscribe();
    }
    return start();
  }, [start, stopAndTranscribe]);

  return {
    phase,
    elapsedMs,
    toggle,
    cancel,
  };
}

export function formatVoiceElapsed(ms: number): string {
  const s = Math.min(60, Math.floor(ms / 1000));
  return `0:${String(s).padStart(2, '0')}`;
}
