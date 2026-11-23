import type { CustomerAppOrderDetail } from '@/modules/customer-app';

type Item = CustomerAppOrderDetail['items'][number];

/** Bir o'lchamdagi buyumlar: «2 ta · 3×4 m (12 m²)» — 288 000. */
export type ItemLine = { measure: string; label: string; count: number; sum: number };

/**
 * Bitta XIZMAT (buyum turi + narx) bo'yicha guruh. Ilgari faqat aynan bir xil
 * o'lchamdagilar birlashardi: har xil o'lchamli 5 ta gilam 5 ta alohida qator
 * bo'lib, har birida rasm va narx takrorlanardi (foydalanuvchi: «qisilib
 * qolyabdi»). Endi sarlavha BITTA — nom, soni, jami summa, narx va jami
 * maydon — ostida o'lchamlar ro'yxati.
 */
export type ItemGroup = {
  name: string;
  kind?: string | null;
  rate: string | null;
  terminal: Item['terminal'];
  unit: Item['unit'] | null;
  /** Buyumlar soni (donali xizmatda — dona). */
  count: number;
  sum: number;
  /** Jami m² yoki kg — hammasi o'lchangan bo'lsa, aks holda `null`. */
  amount: number | null;
  lines: ItemLine[];
};

export function groupOrderItems(items: Item[]): ItemGroup[] {
  const groups: ItemGroup[] = [];
  for (const it of items) {
    let g = groups.find((x) => x.name === it.name && x.rate === it.rate && x.terminal === it.terminal);
    if (!g) {
      g = {
        name: it.name,
        kind: it.kind,
        rate: it.rate,
        terminal: it.terminal,
        unit: it.unit ?? null,
        count: 0,
        sum: 0,
        amount: 0,
        lines: [],
      };
      groups.push(g);
    }
    const pieces = it.unit === 'pc' ? Math.max(1, it.amount ?? 1) : 1;
    g.count += pieces;
    g.sum += it.sum;
    // Jami maydon/vazn faqat hammasi o'lchanganda — aks holda yolg'on son.
    g.amount = g.amount != null && it.amount != null && it.unit !== 'pc' ? g.amount + it.amount : null;
    const line = g.lines.find((l) => l.measure === it.measure);
    if (line) {
      line.count += pieces;
      line.sum += it.sum;
    } else {
      // Ro'yxatda o'lcham maydonsiz («3×4 m») — jami maydon sarlavhada;
      // «(8,75 m²)» bilan tor ekranda qator ikkiga bo'linardi.
      g.lines.push({ measure: it.measure, label: it.size ?? it.measure, count: pieces, sum: it.sum });
    }
  }
  for (const g of groups) {
    if (g.unit === 'pc' || !g.amount) g.amount = null;
  }
  return groups;
}

/** O'lchamlar ro'yxati kerakmi — bitta buyumda hisob sarlavha ostida yetarli. */
export const showLines = (g: ItemGroup) => g.unit !== 'pc' && (g.lines.length > 1 || g.count > 1);

/** «12» / «12,5» — o'nli vergul bilan, ortiqcha nolsiz. */
export const amountText = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
