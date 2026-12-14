import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { aiAssistantApi } from './api';

const VOICE_KEY = 'cleanet.assistant.ttsVoice';

export type AssistantSpeakVoice =
  | 'uz-UZ-MadinaNeural'
  | 'uz-UZ-SardorNeural';

function readSavedVoice(fallback: string): string {
  try {
    return localStorage.getItem(VOICE_KEY) || fallback;
  } catch {
    return fallback;
  }
}

/**
 * AI javobini tugma bilan o‘qish (Azure TTS). Avtomatik o‘qilmaydi.
 */
export function useAssistantSpeak(locale: string, enabled: boolean) {
  const options = useQuery({
    queryKey: ['ai-assistant', 'voice-options'],
    queryFn: () => aiAssistantApi.voiceOptions(),
    enabled,
    staleTime: 60_000,
  });

  const defaultVoice =
    options.data?.defaultVoice || 'uz-UZ-MadinaNeural';
  const [voice, setVoiceState] = useState(() => readSavedVoice(defaultVoice));
  const [phase, setPhase] = useState<'idle' | 'loading' | 'playing' | 'error'>(
    'idle',
  );
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    if (options.data?.defaultVoice && !localStorage.getItem(VOICE_KEY)) {
      setVoiceState(options.data.defaultVoice);
    }
  }, [options.data?.defaultVoice]);

  const stop = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setPhase('idle');
  }, []);

  useEffect(() => () => stop(), [stop]);

  const setVoice = useCallback((next: string) => {
    setVoiceState(next);
    try {
      localStorage.setItem(VOICE_KEY, next);
    } catch {
      /* private mode */
    }
  }, []);

  const speak = useCallback(
    async (text: string) => {
      const plain = text.replace(/\*\*/g, '').trim();
      if (!plain) return;
      stop();
      setPhase('loading');
      try {
        const blob = await aiAssistantApi.speak(plain, locale, voice);
        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => stop();
        audio.onerror = () => {
          stop();
          setPhase('error');
        };
        await audio.play();
        setPhase('playing');
      } catch {
        stop();
        setPhase('error');
      }
    },
    [locale, voice, stop],
  );

  const toggle = useCallback(
    (text: string) => {
      if (phase === 'playing' || phase === 'loading') {
        stop();
        return;
      }
      void speak(text);
    },
    [phase, speak, stop],
  );

  return {
    ttsReady: options.data?.ttsReady === true,
    voices: options.data?.voices ?? [
      'uz-UZ-MadinaNeural',
      'uz-UZ-SardorNeural',
    ],
    voice,
    setVoice,
    phase,
    clearError: () => setPhase('idle'),
    toggle,
    stop,
  };
}
