import './silence-devtools';
import { openuiLibrary } from '@openuidev/react-ui';

/**
 * AI javobidagi VIZUAL BLOK — OpenUI'ning O'Z komponentlari (`@openuidev/react-ui`).
 * Server shu ro'yxatdan prompt yasaydi va blokni tekshiradi
 * (`backend/.../tools/assistant-rich-ui-catalog.generated.ts`, `npm run gen:rich-ui`).
 *
 * ATAYLAB chiqarilganlar — sababi bilan:
 * - rasmli komponentlar: model haqiqiy rasm manzilini bilmaydi, to'qib yozardi;
 * - `Modal`, `EditableTable`: `$state` bog'lanishi va saqlash joyi kerak — bizda yo'q.
 * Brauzerdan ma'lumot so'raydigan `Query`/`Mutation` va `@Filter` kabi
 * funksiyalar ham yo'q: ma'lumot serverda tool'lardan olinadi va tekshiriladi.
 */
export const RICH_UI_EXCLUDED = [
  'Image',
  'ImageBlock',
  'ImageGallery',
  'ImageText',
  'ImageTextLarge',
  'VisualCardBlock',
  'VisualCardItem',
  'Modal',
  'EditableTable',
] as const;

export const richUiLibrary = openuiLibrary;

/** Ruxsat berilgan komponentlar — kutubxonadagilarning hammasi, istisnolardan tashqari. */
export function richUiAllowed(): string[] {
  const names = Object.keys(
    (openuiLibrary as unknown as { components: Record<string, unknown> }).components,
  );
  return names.filter((n) => !(RICH_UI_EXCLUDED as readonly string[]).includes(n)).sort();
}

/**
 * Prompt uchun komponent imzolari — kutubxonaning o'z promptidan, faqat
 * ruxsat berilganlar va bizda ishlamaydigan ($state, Query, @Filter …)
 * maslahatlarsiz.
 */
/**
 * Bitta imzoni ixchamlaydi — prompt har model qadamida qayta yuboriladi
 * (savolga ~44 ming token edi). Komponent va parametrlar SAQLANADI, olib
 * tashlanadi: `$binding` parametrlari (bizda holat yo'q), joylashuv
 * nozikliklari (align/justify/wrap — standarti yetadi), `data.categories`
 * kabi noto'g'ri maslahat, enum ichidagi bo'shliqlar va tavsifning
 * birinchi gapdan keyingi qismi.
 */
export function compactSignature(line: string): string {
  const dash = line.indexOf(') — ');
  let head = dash >= 0 ? line.slice(0, dash + 1) : line;
  let desc = dash >= 0 ? line.slice(dash + 4) : '';
  head = head
    .replace(/,\s*\w+\?: \$binding<[^>]*>/g, '')
    .replace(/,\s*(align|justify|wrap)\?: (?:"[^"]*"(?: \| "[^"]*")*|boolean)/g, '')
    .replace(/" \| "/g, '"|"');
  desc = desc
    .replace(/;?\s*use plucked arrays:.*$/i, '')
    .split(/(?<=[.;])\s/)[0]
    .replace(/[.;]$/, '')
    .slice(0, 90);
  return desc ? `${head} — ${desc}` : head;
}

export function richUiSignatures(): string {
  const allowed = new Set(richUiAllowed());
  const full = (openuiLibrary as unknown as { prompt: (o: object) => string }).prompt({});
  const start = full.indexOf('## Component Signatures');
  const end = full.indexOf('## Action');
  const lines = full.slice(start, end).split('\n');
  const out: string[] = [];
  for (const line of lines) {
    if (line.startsWith('### ')) {
      out.push(line);
      continue;
    }
    const sig = /^([A-Z]\w*)\(/.exec(line);
    if (sig) {
      if (allowed.has(sig[1])) out.push(compactSignature(line));
      continue;
    }
    // Umumiy maslahatlar («- Use Cards …») tashlanadi: qoidalar bizning
    // promptda (`assistant-rich-ui-prompt.ts`) — ikki marta yuborilmasin.
  }
  // Forma tekshiruv qoidalari 9 ta komponentda bir xil uzun obyekt — bir marta
  // `Rules` deb ta'riflanadi.
  const rules = /rules\?: (\{[^}]*\})/.exec(out.join('\n'))?.[1];
  if (rules) {
    for (let i = 0; i < out.length; i += 1) out[i] = out[i].split(rules).join('Rules');
    out.push(`Rules = ${rules}`);
  }
  // Bo'sh qolgan bo'limlar sarlavhasi chiqmasin.
  return out
    .filter((l, i) => !(l.startsWith('### ') && (out[i + 1] ?? '### ').startsWith('### ')))
    .join('\n')
    .replace(/\(TextContent \| MarkDownRenderer[^)]*\)\[\]/g, 'Component[]');
}
