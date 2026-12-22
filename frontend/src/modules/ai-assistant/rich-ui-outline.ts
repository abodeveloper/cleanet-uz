/**
 * Vizual blok nimalardan iborat — kutish shakli shundan chiziladi: grafik
 * o'rnida ustunlar, jadval o'rnida qatorlar. Faqat komponent NOMLARI va soni
 * o'qiladi; raqam va matn olinmaydi, chunki oqimdagi blok hali tekshirilmagan.
 * Yarim yozilgan blokda ham ishlaydi. Sof.
 */
export type RichUiPart =
  | { kind: 'chart' }
  | { kind: 'table'; rows: number }
  | { kind: 'cards'; count: number }
  | { kind: 'text' };

const PART_RE =
  /\b(?:(\w*Chart)|(Table|EntityList|ListBlock|SnippetCardBlock)|((?:Overview|Context|Composite)CardBlock)|(Steps|Accordion|Callout|Form))\(/g;

const MAX_PARTS = 5;
const MAX_ROWS = 8;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Birinchi ustundagi qiymatlar soni: `Col("Mijoz", ["a", "b"` → 2. */
function tableRows(source: string): number {
  const first = /Col\("(?:[^"\\]|\\.)*",\s*\[((?:"(?:[^"\\]|\\.)*"|[^\]"])*)/.exec(source)?.[1];
  return first?.match(/"(?:[^"\\]|\\.)*"|-?\d[\d.]*/g)?.length ?? 0;
}

export function richUiOutline(source: string): RichUiPart[] {
  const found = [...source.matchAll(PART_RE)];
  return found.slice(0, MAX_PARTS).map((m, i): RichUiPart => {
    const body = source.slice(m.index, found[i + 1]?.index);
    if (m[1]) return { kind: 'chart' };
    if (m[2]) {
      // Ro'yxat qatorlari ko'pincha blokdan keyin alohida qatorlarda yoziladi.
      const items = body.match(/\b(?:SnippetCardItem\(|ListItem\(|left:)/g)?.length ?? 0;
      return { kind: 'table', rows: clamp(items || tableRows(body), 1, MAX_ROWS) };
    }
    if (m[3]) {
      return { kind: 'cards', count: clamp(body.match(/CardItem\(/g)?.length ?? 0, 2, 4) };
    }
    return { kind: 'text' };
  });
}
