/**
 * «Yopilgan kunlar» ro'yxatidagi bir kunning HUKMI — web va mobil ulashadi
 * (sof fayl, UI import qilmaydi).
 *
 * Ilgari har qator uch pul ustuni edi (bo'lishi kerak / sanalgan / farq) va
 * rahbar «bu kunda muammo bormi, menga nima qilish kerak?» degan savolga
 * javobni o'zi hisoblab topardi; yaxshi kun ham, kamomadli kun ham bir xil
 * ko'rinardi. Endi har kun bitta gap bilan aytiladi va ro'yxat «diqqat
 * kerak» bo'lganlarini ajratadi.
 */
export type CloseDayKind = 'ok' | 'shortage' | 'surplus' | 'unclosed';

/**
 * Farqning taqdiri: `open` — hali hech narsa qilinmagan (yoki qisman);
 * `explained` — «Yopilgan kunni tuzatish» bilan to'liq izohlangan;
 * `penalized` — xodimdan undirilgan. `none` — farq yo'q.
 */
export type CloseDayState = 'none' | 'open' | 'explained' | 'penalized';

export interface CloseDayVerdict {
  kind: CloseDayKind;
  state: CloseDayState;
  /** Yopishdagi farq (musbat son). */
  amount: number;
  /** Hali hal qilinmagan qismi (musbat son). */
  unresolved: number;
  /** Rahbar qarashi kerak: yopilmagan kun yoki hal qilinmagan farq. */
  attention: boolean;
}

export interface CloseDayInput {
  status: 'closed' | 'unclosed';
  difference: string | null;
  /** Tuzatishlardan keyin izohlanmay qolgan farq (yo'q bo'lsa — farqning o'zi). */
  remaining?: string | null;
  penaltyTotal: string;
}

const CENT = 0.01;

export function closeDayVerdict(row: CloseDayInput): CloseDayVerdict {
  if (row.status === 'unclosed') {
    return { kind: 'unclosed', state: 'open', amount: 0, unresolved: 0, attention: true };
  }
  const diff = Number(row.difference ?? 0);
  if (Math.abs(diff) < CENT) {
    return { kind: 'ok', state: 'none', amount: 0, unresolved: 0, attention: false };
  }
  const remaining = row.remaining != null ? Number(row.remaining) : diff;
  const penalty = Number(row.penaltyTotal ?? 0);
  if (diff < 0) {
    // Kamomad: izohlanmagan qismidan xodimdan undirilgani ayiriladi.
    const unresolved = Math.max(0, -remaining - penalty);
    return {
      kind: 'shortage',
      state: unresolved >= CENT ? 'open' : penalty >= CENT ? 'penalized' : 'explained',
      amount: -diff,
      unresolved,
      attention: unresolved >= CENT,
    };
  }
  const unresolved = Math.max(0, remaining);
  return {
    kind: 'surplus',
    state: unresolved >= CENT ? 'open' : 'explained',
    amount: diff,
    unresolved,
    attention: unresolved >= CENT,
  };
}

/** Davr xulosasi — sahifa tepasidagi bitta jumla uchun. */
export function closeDaysSummary(rows: CloseDayInput[]) {
  const verdicts = rows.map(closeDayVerdict);
  const pick = (k: CloseDayKind) => verdicts.filter((v) => v.kind === k && v.attention);
  const sum = (list: CloseDayVerdict[]) => list.reduce((s, v) => s + v.unresolved, 0);
  return {
    total: verdicts.length,
    attention: verdicts.filter((v) => v.attention).length,
    okDays: verdicts.filter((v) => v.kind === 'ok').length,
    unclosedDays: pick('unclosed').length,
    openShortage: sum(pick('shortage')),
    openShortageDays: pick('shortage').length,
    openSurplus: sum(pick('surplus')),
    openSurplusDays: pick('surplus').length,
  };
}
