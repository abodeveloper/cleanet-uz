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

/**
 * AI QILA OLMAYDIGAN amal taklifi — tugma bosilsa «qila olmayman» chiqardi
 * («Eslatmani 30 daqiqaga sur», «Buyurtmani yop»). Prompt aytadi, lekin
 * model ba'zan baribir yozadi — shuning uchun serverda ham tashlanadi.
 */
const UNSUPPORTED_SUGGESTION =
  /(eslatma|kuzatuv)\S*.{0,25}(sur\b|kechiktir|uzaytir|ko[‘'`’]?chir)|\bsur\b|buyurtma\S*\s+(yop|bekor qil|o[‘'`’]?chir)|pul\S*\s+(ber|qaytar|o[‘'`’]?tkaz)|to[‘'`’]?lov\S*\s+(qabul|qaytar|kirit)|chegirma\S*\s+(ber|qil)|narx\S*\s+o[‘'`’]?zgartir|отлож|перенес\S* напомин|закр\S* заказ/i;

export function isSupportedSuggestion(q: string): boolean {
  return !UNSUPPORTED_SUGGESTION.test(q);
}

export function splitSuggestions(text: string): {
  answer: string;
  suggestions: string[];
} {
  const idx = text.toLowerCase().indexOf(SUGGESTIONS_MARKER);
  if (idx < 0) return splitBracketLines(text);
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
    .filter(isSupportedSuggestion)
    .filter((line, i, all) => all.indexOf(line) === i)
    .slice(0, MAX_SUGGESTIONS);
  // Belgi javob boshida bo'lsa (javob yo'q) — butun matn javob.
  return answer
    ? { answer, suggestions }
    : { answer: text.trim(), suggestions: [] };
}

/**
 * Belgisiz shakl: model (DeepSeek) har savolni oxirida alohida qatorda
 * `[[…]]` ichida yozadi. Ilgari ular javob matnida xom qolardi (2026-11-15:
 * 101 javobdan 36 tasida). Faqat matn OXIRIDAGI ketma-ket shunday qatorlar.
 */
function splitBracketLines(text: string): {
  answer: string;
  suggestions: string[];
} {
  const lines = text.trimEnd().split('\n');
  const picked: string[] = [];
  let i = lines.length - 1;
  for (; i >= 0; i -= 1) {
    const line = lines[i].trim();
    if (!line && picked.length === 0) continue;
    const m = /^(?:[-*•]\s*)?\[\[(.+?)\]\]$/.exec(line);
    if (!m) break;
    picked.unshift(m[1].trim());
  }
  if (picked.length === 0) return { answer: text.trim(), suggestions: [] };
  const answer = lines
    .slice(0, i + 1)
    .join('\n')
    .trim();
  if (!answer) return { answer: text.trim(), suggestions: [] };
  const suggestions = picked
    .map((q) => q.replace(/\*\*/g, '').trim())
    .filter((q) => q.length >= 3 && q.length <= MAX_SUGGESTION_LENGTH)
    .filter(isSupportedSuggestion)
    .filter((q, j, all) => all.indexOf(q) === j)
    .slice(0, MAX_SUGGESTIONS);
  return { answer, suggestions };
}
