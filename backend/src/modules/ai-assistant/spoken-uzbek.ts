/**
 * Yozuvda «Tsex» (egasi, 2026-12-21), OVOZDA esa «sex» (egasi, 2026-12-29):
 * ovoz modeli «ts» ni harflab o'qib, «teks» deb yuborardi. Faqat ovozga
 * ketadigan matn o'zgaradi — ekrandagi yozuv «tsex» bo'lib qoladi.
 *
 * Kirillcha «цех» faqat O'ZBEK matnida (ў, қ, ғ, ҳ bor) almashtiriladi: ruscha
 * gapda u «цех» deb o'qilishi to'g'ri. Shu qoidaning veb nusxasi —
 * `frontend/src/modules/ai-assistant/talk/spoken-uzbek.ts`. Sof.
 */
export function spokenUzbek(text: string): string {
  const latin = text.replace(/(?<!\p{L})(t)(s)(?=ex)/giu, (_m, t: string, s) =>
    t === 'T' ? 'S' : (s as string),
  );
  return /[ўқғҳ]/i.test(latin)
    ? latin.replace(/(?<!\p{L})ц(?=ех)/giu, (c) => (c === 'Ц' ? 'С' : 'с'))
    : latin;
}
