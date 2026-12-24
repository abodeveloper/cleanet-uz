import { useCallback } from 'react';
import { useVoiceRecorder } from '@/lib/use-voice-recorder';
import { aiAssistantApi } from './api';

export { formatVoiceElapsed } from '@/lib/use-voice-recorder';
export type { VoicePhase as AssistantVoicePhase } from '@/lib/use-voice-recorder';

/** Xodim chatidagi mikrofon — umumiy yozuvchi, AI yordamchi API'si bilan. */
export function useAssistantVoice(
  locale: string,
  onTranscript?: (text: string) => void,
) {
  const transcribe = useCallback(
    (blob: Blob) => aiAssistantApi.transcribe(blob, locale).then((r) => r.text),
    [locale],
  );
  return useVoiceRecorder(transcribe, onTranscript);
}
