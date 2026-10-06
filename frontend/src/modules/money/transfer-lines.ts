import type { MoneyPlaceKind } from './types';

type PlaceRef = { id: string; kind: MoneyPlaceKind; name?: string | null; userName: string | null };

export interface TransferLine {
  direction: 'in' | 'out';
  /**
   * Pul kimdan keldi (`in`) yoki kimga ketdi (`out`). `null` — qarshi tomoni
   * yo'q eski yozuv (inkassatsiya): yig'indi jamiga mos kelsin deb alohida qator.
   */
  counterpart: PlaceRef | null;
  amount: number;
}

/**
 * Kun hisobidagi o'tkazmalar — QARSHI TOMON bo'yicha qatorlar.
 *
 * Ilgari ikki umumiy qator bor edi: «Kelgan o'tkazma» va «Topshirilgan
 * o'tkazma». Foydalanuvchi: «balo-battar deyilgan, tushunmayapman» — «o'tkazma»
 * so'zi pul KIMGA berilgani va KIMDAN olinganini aytmasdi. Endi har tomon
 * alohida: «Berildi: Rahbar kassasi — Abbos», «Olindi: Rahbar kassasi».
 * Tartib: avval kelgan, keyin berilgan; har birida eng katta summa tepada.
 * Web va mobil shu bitta funksiyani ishlatadi. Sof fayl (UI yo'q).
 */
export function transferLines(
  transfers: { direction: 'in' | 'out'; amount: string; from: PlaceRef; to: PlaceRef }[],
  totals?: { in: number | string; out: number | string },
): TransferLine[] {
  const map = new Map<string, TransferLine>();
  for (const tr of transfers) {
    const counterpart = tr.direction === 'in' ? tr.from : tr.to;
    const key = `${tr.direction}:${counterpart.id}`;
    const cur = map.get(key) ?? { direction: tr.direction, counterpart, amount: 0 };
    cur.amount += Number(tr.amount);
    map.set(key, cur);
  }
  // Qatorlar yig'indisi kun hisobidagi jamiga TENG bo'lsin: qarshi tomoni
  // yo'q eski yozuv qolsa — u alohida qator.
  if (totals) {
    for (const direction of ['in', 'out'] as const) {
      const listed = [...map.values()]
        .filter((l) => l.direction === direction)
        .reduce((s, l) => s + l.amount, 0);
      const rest = Number(totals[direction]) - listed;
      if (rest >= 0.01) map.set(`${direction}:other`, { direction, counterpart: null, amount: rest });
    }
  }
  return [...map.values()]
    .filter((l) => l.amount >= 0.01)
    .sort((a, b) =>
      a.direction !== b.direction ? (a.direction === 'in' ? -1 : 1) : b.amount - a.amount,
    );
}
