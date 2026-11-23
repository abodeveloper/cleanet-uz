import type { CustomerAppOrderDetail } from '@/modules/customer-app';

type Item = CustomerAppOrderDetail['items'][number];

/** Bir o'lcham va bir narxdagi buyumlar: «2 ta · 3×4 m» — 288 000. */
export type ItemLine = {
  measure: string;
  /** Ro'yxatdagi yozuv: o'lcham maydonsiz («3×4 m»); donali xizmatda — bo'sh. */
  label: string;
  rate: string | null;
  count: number;
  sum: number;
};

/**
 * Bitta BUYUM (gilam, ko'rpa …) bo'yicha guruh. Ichida o'lcham va NARX
 * bo'yicha qatorlar: har gilam boshqa narxda yuvilishi mumkin (foydalanuvchi
 * ko'rsatgan) — ilgari narx guruh kalitida edi va «Gilam» ikki marta
 * sarlavha bo'lib chiqardi. Sarlavhada nom, soni va jami summa; narx
 * hamma qatorda bir xil bo'lsagina sarlavha ostida, aks holda har qatorda.
 */
export type ItemGroup = {
  name: string;
  kind?: string | null;
  terminal: Item['terminal'];
  unit: Item['unit'] | null;
  /** Buyumlar soni (donali xizmatda — dona). */
  count: number;
  sum: number;
  /** Jami m² yoki kg — hammasi o'lchangan bo'lsa, aks holda `null`. */
  amount: number | null;
  /** Hamma qatorda narx bir xil bo'lsa — o'sha narx, aks holda `null`. */
  sharedRate: string | null;
  lines: ItemLine[];
};

export function groupOrderItems(items: Item[]): ItemGroup[] {
  const groups: ItemGroup[] = [];
  for (const it of items) {
    let g = groups.find((x) => x.name === it.name && x.terminal === it.terminal);
    if (!g) {
      g = {
        name: it.name,
        kind: it.kind,
        terminal: it.terminal,
        unit: it.unit ?? null,
        count: 0,
        sum: 0,
        amount: 0,
        sharedRate: it.rate,
        lines: [],
      };
      groups.push(g);
    }
    const pieces = it.unit === 'pc' ? Math.max(1, it.amount ?? 1) : 1;
    g.count += pieces;
    g.sum += it.sum;
    // Jami maydon/vazn faqat hammasi o'lchanganda — aks holda yolg'on son.
    g.amount = g.amount != null && it.amount != null && it.unit !== 'pc' ? g.amount + it.amount : null;
    const line = g.lines.find((l) => l.measure === it.measure && l.rate === it.rate);
    if (line) {
      line.count += pieces;
      line.sum += it.sum;
    } else {
      // O'lcham maydonsiz («3×4 m») — jami maydon sarlavhada; «(8,75 m²)»
      // bilan tor ekranda qator ikkiga bo'linardi.
      g.lines.push({
        measure: it.measure,
        label: it.unit === 'pc' ? '' : (it.size ?? it.measure),
        rate: it.rate,
        count: pieces,
        sum: it.sum,
      });
    }
  }
  for (const g of groups) {
    if (g.unit === 'pc' || !g.amount) g.amount = null;
    g.sharedRate = g.lines.every((l) => l.rate === g.lines[0]?.rate) ? (g.lines[0]?.rate ?? null) : null;
  }
  return groups;
}

/**
 * Ro'yxat kerakmi — faqat ichida farq bo'lsa (o'lcham yoki narx). Bir xil
 * ikki gilamda ro'yxat sarlavhani so'zma-so'z takrorlardi.
 */
export const showLines = (g: ItemGroup) => g.lines.length > 1;

/** «12» / «12,5» — o'nli vergul bilan, ortiqcha nolsiz. */
export const amountText = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
