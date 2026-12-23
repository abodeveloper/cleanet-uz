/**
 * «Natijalar» sahifasidagi hukmlar. Kichik farq — hukm emas: 40% va 39% dan
 * «tez javob 1 baravar ko'p buyurtma beradi», 40% va 37% dan «eng yaxshi
 * operator» chiqarilardi (2026-12-23). Chat ham shu chegaralarni aytadi
 * (`assistant-lead-results.ts`).
 */
export const VERDICT_MIN_SAMPLE = 5;
/** Punktda: shundan kichik farq tasodif bo'lishi mumkin. */
export const VERDICT_CLEAR_GAP = 10;

type Rate = { total: number; converted: number };
const rateOf = (r: Rate) => (r.converted / r.total) * 100;

export type SpeedVerdict =
  | { type: 'little' | 'none' }
  | { type: 'faster'; fast: number; slow: number };

/** Tez javob berilganlar kech javob berilganlardan ko'proq buyurtma berganmi. */
export function speedVerdict(rows: (Rate & { bucket: string })[]): SpeedVerdict {
  const fast = rows.find((r) => r.bucket === 'fast');
  const slow = rows.find((r) => r.bucket === 'slow');
  if (!fast || !slow || Math.min(fast.total, slow.total) < VERDICT_MIN_SAMPLE) {
    return { type: 'little' };
  }
  return rateOf(fast) - rateOf(slow) >= VERDICT_CLEAR_GAP
    ? { type: 'faster', fast: Math.round(rateOf(fast)), slow: Math.round(rateOf(slow)) }
    : { type: 'none' };
}

export type OperatorsVerdict<T> = { type: 'best'; operator: T; rate: number } | { type: 'similar' };

/** `null` — solishtiradigan ikkinchi odam yo'q yoki namuna kichik. */
export function operatorsVerdict<T extends { contacted: number; converted: number }>(
  operators: T[],
): OperatorsVerdict<T> | null {
  const ranked = operators
    .filter((o) => o.contacted >= VERDICT_MIN_SAMPLE)
    .map((operator) => ({
      operator,
      rate: rateOf({ total: operator.contacted, converted: operator.converted }),
    }))
    .sort((a, b) => b.rate - a.rate);
  const [best] = ranked;
  const last = ranked.at(-1);
  if (!best || !last || best === last) return null;
  return best.rate - last.rate >= VERDICT_CLEAR_GAP
    ? { type: 'best', operator: best.operator, rate: Math.round(best.rate) }
    : { type: 'similar' };
}
