/**
 * TTS ovozi tanlovi — qurilmaga mahsus (localStorage), «Sozlamalar → AI
 * yordamchi» da BIR marta tanlanadi. Avval har bir javob ostida Select
 * turardi — UI ni buzyotgan edi, shuning uchun sozlamaga ko'chirildi.
 */

const VOICE_KEY = 'cleanet.assistant.ttsVoice';

export const DEFAULT_TTS_VOICE = 'uz-UZ-MadinaNeural';
export const FALLBACK_TTS_VOICES: readonly string[] = [
  DEFAULT_TTS_VOICE,
  'uz-UZ-SardorNeural',
];

/** Saqlangan ovoz; yo'q bo'lsa `null` (defaultni ko'rsatish uchun). */
export function savedTtsVoice(): string | null {
  try {
    return localStorage.getItem(VOICE_KEY);
  } catch {
    return null;
  }
}

export function readSavedTtsVoice(fallback: string): string {
  return savedTtsVoice() ?? fallback;
}

export function writeSavedTtsVoice(voice: string): void {
  try {
    localStorage.setItem(VOICE_KEY, voice);
  } catch {
    /* private mode */
  }
}