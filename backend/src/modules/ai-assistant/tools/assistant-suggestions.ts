/**
 * Javob ostidagi TAKLIF savollar. Model javob oxiriga belgi (`[[savollar]]`)
 * va ostiga 2–3 qisqa savol yozadi; server ularni matndan ajratadi —
 * xodim ularni javob emas, bosiladigan tugma bo'lib ko'radi. Alohida model
 * chaqiruvi yo'q (pul va vaqt), shuning uchun belgi bilan.
 *
 * Oqim paytida belgi ekranga chiqmasligi uchun frontend ham shu belgidan
 * keyingisini yashiradi (`smooth-text.ts` → `visibleAnswer`).
 */
export const SUGGESTIONS_MARKER = '[[savollar]]';

export const MAX_SUGGESTIONS = 3;
const MAX_SUGGESTION_LENGTH = 90;

export function splitSuggestions(text: string): {
  answer: string;
  suggestions: string[];
} {
  const idx = text.toLowerCase().indexOf(SUGGESTIONS_MARKER);
  if (idx < 0) return { answer: text.trim(), suggestions: [] };
  const answer = text.slice(0, idx).trim();
  const suggestions = text
    .slice(idx + SUGGESTIONS_MARKER.length)
    .split(/\n|\|/)
    .map((line) =>
      line
        .replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '')
        .replace(/\*\*/g, '')
        .replace(/^["«]|["»]$/g, '')
        .trim(),
    )
    .filter((line) => line.length >= 3 && line.length <= MAX_SUGGESTION_LENGTH)
    .filter((line, i, all) => all.indexOf(line) === i)
    .slice(0, MAX_SUGGESTIONS);
  // Belgi javob boshida bo'lsa (javob yo'q) — butun matn javob.
  return answer
    ? { answer, suggestions }
    : { answer: text.trim(), suggestions: [] };
}
