import type { CustomerAppOverview } from '@/modules/customer-app';

/**
 * Namunaviy savollar — MIJOZNING o'z holatidan: faol buyurtmasi bo'lsa uning
 * raqami bilan, qarzi bo'lsa — to'lov. Ilgari hammaga bir xil uchta savol
 * chiqardi, buyurtmasi yo'q mijozga ham «Buyurtmam qachon tayyor?» — g'alati
 * edi (owner 2026-12-07). Narx savoli o'lcham bilan: AI darhol hisoblaydi.
 */
export function suggestionsFor(overview: CustomerAppOverview | undefined): Array<{ key: string; vars?: Record<string, number> }> {
  const out: Array<{ key: string; vars?: Record<string, number> }> = [];
  const active = overview?.active[0];
  if (active) out.push({ key: 'customerApp.chat.suggest.status', vars: { number: active.orderNumber } });
  if ((overview?.account.debt ?? 0) > 0) out.push({ key: 'customerApp.chat.suggest.debt' });
  out.push({ key: 'customerApp.chat.suggest.estimate' });
  if (overview?.ordering !== false && !overview?.request) out.push({ key: 'customerApp.chat.suggest.pickup' });
  out.push({ key: 'customerApp.chat.suggest.services' });
  return out.slice(0, 4);
}

export type AiBlock =
  | { kind: 'text'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'estimate'; service: string; total: string; rest: string[] };

/** «Gilam yuvish — taxminan 90 000 so'm» — server qatori (`kabinetAnswer`). */
const ESTIMATE_HEAD = /^(.+?) — (?:taxminan|тахминан|примерно) (.+)$/;
const BULLET = /^\s*[•·\-*]\s+/;

/** «15 000 so‘m» qatorda bo'linmasin: ilgari «15» bir qatorda, «000 so‘m» keyingisida qolardi. */
export const keepSums = (s: string) =>
  s.replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0').replace(/(\d) (?=(?:so[‘'ʻ’]m|сўм|сум)(?![a-zа-я]))/gi, '$1\u00a0');

export function parseAiText(raw: string): AiBlock[] {
  // Model ba'zan markdown qalin (**…**) yozadi — bu yerda belgisiz ko'rinadi.
  const text = raw.replace(/\*\*(.+?)\*\*/g, '$1').trim();
  const out: AiBlock[] = [];
  for (const para of text.split(/\n\s*\n/)) {
    const lines = para.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim());
    if (!lines.length) continue;
    const head = ESTIMATE_HEAD.exec(lines[0]);
    if (head) {
      out.push({ kind: 'estimate', service: head[1], total: head[2], rest: lines.slice(1) });
      continue;
    }
    // Xatbosh ichida matn va ro'yxat aralash bo'lishi mumkin («Narxlarimiz:\n• …»).
    let buf: string[] = [];
    let items: string[] = [];
    const flushText = () => {
      if (buf.length) out.push({ kind: 'text', text: buf.join('\n') });
      buf = [];
    };
    const flushList = () => {
      if (items.length) out.push({ kind: 'list', items });
      items = [];
    };
    for (const line of lines) {
      if (BULLET.test(line)) {
        flushText();
        items.push(line.replace(BULLET, ''));
      } else {
        flushList();
        buf.push(line);
      }
    }
    flushText();
    flushList();
  }
  return out;
}
