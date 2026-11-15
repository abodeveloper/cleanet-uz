/**
 * Javob matnini ekranda TEKIS ochib borish qoidasi. Provayder bo'laklarni
 * notekis yuboradi (Gemini — bir necha jumla birdan, Claude — so'zma-so'z);
 * ekran esa har kadrda ozgina harf qo'shadi. Ortda qolgan matn ko'p bo'lsa
 * tezlashadi — javob tugagach odam uzoq kutib qolmasin. Sof — UI yo'q.
 */

/** Bir kadrda qo'shiladigan harflar: kamida 2, orqada qolganning ~1/10 qismi. */
export function revealStep(shown: number, text: string): number {
  const backlog = text.length - shown;
  if (backlog <= 0) return text.length;
  let next = shown + Math.min(backlog, Math.max(2, Math.ceil(backlog / 10)));
  // Emoji kabi ikki birlikli belgini yarmidan kesmaslik.
  const code = text.charCodeAt(next - 1);
  if (code >= 0xd800 && code <= 0xdbff && next < text.length) next += 1;
  return next;
}

/**
 * Yarim yozilgan markdown'ni vaqtincha yopadi: `**Qarzdor` → `**Qarzdor**`
 * (aks holda ekranda yulduzchalar ko'rinib, so'z tugagach qalinga sakrardi).
 * Oxiridagi yolg'iz `*` — keyingi `**` ning boshi, u tashlanadi.
 */
export function closeOpenMarkdown(text: string): string {
  let out = text.replace(/\*+$/, (stars) =>
    stars.length % 2 === 0 ? stars : stars.slice(0, -1),
  );
  const pairs = out.match(/\*\*/g)?.length ?? 0;
  if (pairs % 2 === 1) {
    // Ochilgan qalin matn bo'sh bo'lsa (`… **`) — belgini olib tashlaymiz.
    out = /\*\*\s*$/.test(out) ? out.replace(/\*\*\s*$/, '') : `${out}**`;
  }
  return out;
}

/**
 * Oqim paytida taklif savollar belgisi (`[[savollar]]`, server —
 * `assistant-suggestions.ts`) va undan keyingisi ekranga chiqmaydi: ular
 * javob tugagach tugma bo'lib chiqadi. Belgi qator boshida `[[` bilan
 * boshlanadi; oxirida yarim kelgan `[` ham yashiriladi.
 */
export function visibleAnswer(text: string): string {
  const marker = text.search(/(^|\n)[ \t]*\[\[/);
  if (marker >= 0) return text.slice(0, marker).trimEnd();
  return text.replace(/(^|\n)[ \t]*\[$/, '$1');
}

/**
 * Oqimda ko'rsatilgan qism yakuniy javobning boshimi — shunday bo'lsa
 * yakuniy javob o'sha joydan davom etadi, aks holda (model qaytadan yozgan)
 * boshidan ochiladi.
 */
export function continueFrom(final: string, streamed: string, shown: number): number {
  const visible = streamed.slice(0, shown);
  if (!visible) return 0;
  if (final.startsWith(visible)) return visible.length;
  // Server yakuniy matnni biroz tuzatgan (ichki kod o'zbekcha nomga) —
  // umumiy boshidan davom etiladi, javob boshidan qayta yozilmaydi.
  let i = 0;
  while (i < visible.length && i < final.length && visible[i] === final[i]) i += 1;
  // Model butunlay qaytadan yozgan bo'lsa (umumiy qism kichik) — boshidan.
  return i >= visible.length * 0.5 ? i : 0;
}
