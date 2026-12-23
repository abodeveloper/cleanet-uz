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
 * Vizual blok (```openui … ```) oqimda KO'RINMAYDI: u server tekshiruvidan
 * o'tgach `ui` bo'lib keladi (to'qilgan raqam ekranda bir lahza ham
 * chaqnamasin). Yopilgan blok olib tashlanadi, yopilmagani — boshidan
 * kesiladi; oxirida yarim kelgan «```» ham yashiriladi.
 */
export function withoutRichUiBlock(text: string): string {
  const start = text.search(/```\s*openui/i);
  if (start < 0) return text.replace(/(^|\n)[ \t]*`{1,3}[a-z]*$/i, '$1');
  const before = text.slice(0, start).trimEnd();
  const close = text.indexOf('```', text.indexOf('\n', start) + 1);
  if (close < 0 || text.indexOf('\n', start) < 0) return before;
  const after = text.slice(close + 3).trimStart();
  return after ? `${before}\n\n${after}` : before;
}

/**
 * Oqimdagi vizual blok: matndagi JOYI (yakuniy `uiAt` bilan bir xil) va shu
 * paytgacha yozilgan qismi. Qismi faqat kutish shakliga (grafikmi, jadvalmi —
 * `rich-ui-outline.ts`) ishlatiladi: raqamlari tekshirilmagan.
 */
export function liveRichUi(raw: string): { at: number; source: string } | null {
  const start = raw.search(/```\s*openui/i);
  if (start < 0) return null;
  const at = raw.slice(0, start).trimEnd().length;
  const nl = raw.indexOf('\n', start);
  if (nl < 0) return { at, source: '' };
  const close = raw.indexOf('```', nl + 1);
  return { at, source: raw.slice(nl + 1, close < 0 ? undefined : close) };
}

/**
 * Matn qayergacha ochilishi mumkin. `hold` — chizib bo'linmagan blokning joyi:
 * undan keyingi matn KUTADI. Aks holda javob tugagandek ko'rinib, keyin
 * o'rtasiga grafik kirar va pastini surib yuborardi (egasi, 2026-12-23).
 * O'tib ketgan matn (blok oxirida kelgan) ortga qaytarilmaydi.
 */
export function revealLimit(shown: number, length: number, hold: number | null): number {
  return hold === null || shown > hold ? length : Math.min(hold, length);
}

/**
 * Oqim paytida taklif savollar belgisi (`[[savollar]]`, server —
 * `assistant-suggestions.ts`) va undan keyingisi ekranga chiqmaydi: ular
 * javob tugagach tugma bo'lib chiqadi. Belgi qator boshida `[[` bilan
 * boshlanadi; oxirida yarim kelgan `[` ham yashiriladi.
 */
export function visibleAnswer(raw: string): string {
  const text = withoutRichUiBlock(raw);
  const marker = text.search(/(^|\n)[ \t]*\[\[/);
  if (marker >= 0) return text.slice(0, marker).trimEnd();
  return text.replace(/(^|\n)[ \t]*\[$/, '$1');
}

/**
 * Model qaytadan yozyapti: ekrandagi qism yangi matnning boshimi — shunday
 * bo'lsa o'sha joydan davom etadi, aks holda boshidan ochiladi.
 */
export function continueFrom(next: string, streamed: string, shown: number): number {
  const visible = streamed.slice(0, shown);
  let i = 0;
  while (i < visible.length && i < next.length && visible[i] === next[i]) i += 1;
  return i >= visible.length * 0.5 ? i : 0;
}

/**
 * Oqimdan YAKUNIY matnga o'tishda ochilgan joy. Server matnni tuzatib beradi
 * («12.5%» → «12,5%», ichki kod → nom), qaytadan yozilgani esa `reset` bilan
 * keladi — shuning uchun bu o'sha javob: qolgani qancha bo'lsa, shuncha
 * qoladi. Umumiy boshidan davom etilsa, bitta vergul uchun butun javob qayta
 * yozilar va chizilgan grafik yo'qolib, yana chiqardi.
 */
export function settledAt(finalLength: number, streamedLength: number, shown: number): number {
  return Math.max(0, Math.min(finalLength, finalLength - (streamedLength - shown)));
}

/**
 * Vizual blok matnning qayerida turadi. Joy faqat QATOR chegarasida bo'ladi:
 * so'z yoki gap o'rtasiga tushsa (eski/buzilgan `uiAt`), o'sha qatorning
 * oxiriga suriladi — «… jami 13 b [blok] uyurtma):» kabi bo'linish
 * hech qachon chiqmasin.
 */
export function richUiBreak(text: string, uiAt: number | undefined): number {
  const at = Math.max(0, Math.min(uiAt ?? text.length, text.length));
  if (at === 0 || at === text.length || text[at - 1] === '\n' || text[at] === '\n') return at;
  const nl = text.indexOf('\n', at);
  return nl < 0 ? text.length : nl;
}
