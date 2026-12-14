import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { aiAssistantApi } from './api';
import { appToast } from '@/lib/app-toast';
import {
  DEFAULT_TTS_VOICE,
  FALLBACK_TTS_VOICES,
  savedTtsVoice,
  writeSavedTtsVoice,
} from './tts-voice';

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

  // Tanlov localStorage da saqlanadi; saqlanmagan bo'lsa — server defaulti.
  const [pickedVoice, setPickedVoice] = useState<string | null>(() =>
    savedTtsVoice(),
  );
  const wanted = pickedVoice ?? options.data?.defaultVoice ?? DEFAULT_TTS_VOICE;
  const voices = options.data?.voices ?? FALLBACK_TTS_VOICES;
  // Provayder almashganda saqlangan ovoz yangisiga tegishli bo'lmasligi
  // mumkin (Madina ↔ Kore) — ro'yxatda yo'q bo'lsa, provayder defaulti.
  const voice = voices.includes(wanted)
    ? wanted
    : (options.data?.defaultVoice ?? voices[0]);
  const [phase, setPhase] = useState<'idle' | 'loading' | 'playing' | 'error'>(
    'idle',
  );
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);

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
    setPickedVoice(next);
    writeSavedTtsVoice(next);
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
      } catch (err) {
        // Xato jim yutilmaydi — foydalanuvchi sababni ko'radi (masalan kvota).
        stop();
        setPhase('error');
        appToast.fromError(err);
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
    voices,
    voice,
    setVoice,
    phase,
    clearError: () => setPhase('idle'),
    toggle,
    stop,
  };
}
