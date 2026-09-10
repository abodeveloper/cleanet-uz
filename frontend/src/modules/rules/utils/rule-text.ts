/**
 * Tartib-qoidalar matnining CHEKLANGAN markdown parseri.
 *
 * Nega WYSIWYG emas: `mobile/` shu papkani AYNAN shu fayllar bilan
 * ishlatadi (Metro aliaslari). `contentEditable` ga asoslangan muharrir
 * React Native'da umuman ishlamaydi — mobil xodim qoidalarni o'qiy
 * olmasdi. Foydalanuvchi kiritgan HTML esa XSS yuzasini ochadi.
 *
 * Shuning uchun matn oddiy matn bo'lib saqlanadi va shu yerda bloklarga
 * ajratiladi. Web va mobil bir xil bloklarni oladi, uslubni har biri
 * o'zicha qo'yadi.
 *
 * BU FAYL UI IMPORT QILMAYDI (ulashilgan qatlam qoidasi).
 */

export interface RuleInlineToken {
  text: string;
  bold: boolean;
}

export type RuleBlock =
  | { type: 'heading'; tokens: RuleInlineToken[] }
  | { type: 'paragraph'; tokens: RuleInlineToken[] }
  | { type: 'bullets'; items: RuleInlineToken[][] }
  | { type: 'steps'; items: RuleInlineToken[][] };

const HEADING = /^##\s+(.*)$/;
const BULLET = /^[-*]\s+(.*)$/;
const STEP = /^\d+[.)]\s+(.*)$/;

/** `**qalin**` bo'laklarga ajratadi. Yopilmagan `**` oddiy matn bo'lib qoladi. */
export function parseInline(raw: string): RuleInlineToken[] {
  const tokens: RuleInlineToken[] = [];
  const pattern = /\*\*([^*]+)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(raw))) {
    if (match.index > last) {
      tokens.push({ text: raw.slice(last, match.index), bold: false });
    }
    tokens.push({ text: match[1], bold: true });
    last = match.index + match[0].length;
  }
  if (last < raw.length) tokens.push({ text: raw.slice(last), bold: false });
  return tokens.filter((t) => t.text.length > 0);
}

export function parseRuleText(body: string): RuleBlock[] {
  const blocks: RuleBlock[] = [];
  const lines = (body || '').replace(/\r\n?/g, '\n').split('\n');

  // Ketma-ket kelgan ro'yxat qatorlari BITTA blokka yig'iladi — aks holda
  // har bandi alohida <ul> bo'lib, oralari ochilib ketardi.
  let list: { type: 'bullets' | 'steps'; items: RuleInlineToken[][] } | null =
    null;
  let paragraph: string[] = [];

  const flushList = () => {
    if (list && list.items.length) blocks.push({ ...list });
    list = null;
  };
  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: 'paragraph', tokens: parseInline(paragraph.join(' ')) });
    }
    paragraph = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flushList();
      flushParagraph();
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      flushList();
      flushParagraph();
      blocks.push({ type: 'heading', tokens: parseInline(heading[1].trim()) });
      continue;
    }

    const step = STEP.exec(line);
    if (step) {
      flushParagraph();
      if (list?.type !== 'steps') {
        flushList();
        list = { type: 'steps', items: [] };
      }
      list.items.push(parseInline(step[1].trim()));
      continue;
    }

    const bullet = BULLET.exec(line);
    if (bullet) {
      flushParagraph();
      if (list?.type !== 'bullets') {
        flushList();
        list = { type: 'bullets', items: [] };
      }
      list.items.push(parseInline(bullet[1].trim()));
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flushList();
  flushParagraph();
  return blocks;
}

/** Qidiruv va qisqa ko'rinish uchun — belgilarsiz sof matn. */
export function ruleTextToPlain(body: string): string {
  return parseRuleText(body)
    .flatMap((block) =>
      block.type === 'bullets' || block.type === 'steps'
        ? block.items.map(joinTokens)
        : [joinTokens(block.tokens)],
    )
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function joinTokens(tokens: RuleInlineToken[]): string {
  return tokens.map((t) => t.text).join('');
}
