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
      if (allowed.has(sig[1])) out.push(line);
      continue;
    }
    if (line.startsWith('- ')) {
      // Brauzer funksiyalari, holat va bizda yo'q komponentlar haqidagi maslahatlar tashlanadi.
      if (/@(?!ToAssistant|OpenUrl)\w|\$\w|Query|data\.rows|Modal|EditableTable|Image|toast|Edited data|Save Changes/i.test(line)) continue;
      out.push(line);
    }
  }
  // Bo'sh qolgan bo'limlar sarlavhasi chiqmasin.
  return out
    .filter((l, i) => !(l.startsWith('### ') && (out[i + 1] ?? '### ').startsWith('### ')))
    .join('\n')
    .replace(/\(TextContent \| MarkDownRenderer[^)]*\)\[\]/g, 'Component[]');
}
