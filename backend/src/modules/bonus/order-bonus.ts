import type { EntityManager } from 'typeorm';
import { normalizeBonusProgram } from '../../common/settings/bonus-program';
import { redeemableBonus, takeFromLots } from './bonus-rules';

/**
 * Buyurtmaga bonus qo'llash — `recalculateOrderTotal` ichida, o'sha
 * tranzaksiyada. Orders moduli import qiladi (modul emas — tsikl bo'lmasin),
 * `order-promo-rule.ts` kabi.
 *
 * Har qayta hisoblashda: avval shu buyurtma olgan bonus lotlarga QAYTADI,
 * keyin yangi summa bo'yicha qaytadan olinadi. Shunda o'lchov o'zgarsa,
 * aksiya qo'shilsa yoki buyurtma bekor bo'lsa bonus o'zi to'g'rilanadi.
 *
 * Istisno — YAKUNLANGAN buyurtma: undagi bonus qotadi. Aks holda yopilgandan
 * keyin lot muddati o'tib, bonus «yo'qolib», mijozda qarz paydo bo'lardi.
 */
export interface OrderBonusInput {
  id: string;
  companyId: string;
  customerId: string | null;
  status: string;
  paidAmount: string | number | null;
  bonusOptOut: boolean;
}

export async function settleOrderBonus(
  m: EntityManager,
  order: OrderBonusInput,
  /** Aksiya va qo'lda chegirmadan keyingi summa (bonussiz). */
  total: number,
  now = new Date(),
): Promise<number> {
  const held: { sum: string | null }[] = await m.query(
    `SELECT SUM(amount) AS sum FROM bonus_redemptions WHERE order_id = $1`,
    [order.id],
  );
  const heldSum = Number(held[0]?.sum ?? 0);
  if (order.status === 'completed') return heldSum;

  if (heldSum > 0) await releaseOrderBonus(m, order.id);
  if (!order.customerId || order.bonusOptOut || order.status === 'cancelled') {
    return 0;
  }
  const [company]: { bonus_program: unknown }[] = await m.query(
    `SELECT bonus_program FROM companies WHERE id = $1`,
    [order.companyId],
  );
  const program = normalizeBonusProgram(company?.bonus_program);
  if (!program.enabled) return 0;

  // Mijoz lotlari QULFLANADI: ikki buyurtma bir vaqtda bitta bonusni olmasin.
  const lots: { id: string; remaining: string; expires_at: Date }[] =
    await m.query(
      `SELECT id, remaining, expires_at FROM bonus_lots
        WHERE company_id = $1 AND customer_id = $2
          AND remaining > 0 AND expires_at > $3
        ORDER BY expires_at
        FOR UPDATE`,
      [order.companyId, order.customerId, now],
    );
  const views = lots.map((l) => ({
    id: l.id,
    remaining: Number(l.remaining),
    expiresAt: new Date(l.expires_at),
  }));
  const available = views.reduce((s, l) => s + l.remaining, 0);
  const want = redeemableBonus({
    available,
    total,
    paid: Number(order.paidAmount) || 0,
    maxPayPercent: program.maxPayPercent,
  });
  if (want <= 0) return 0;
  let used = 0;
  for (const take of takeFromLots(views, want, now)) {
    await m.query(
      `UPDATE bonus_lots SET remaining = remaining - $2, updated_at = now() WHERE id = $1`,
      [take.lotId, take.amount],
    );
    await m.query(
      `INSERT INTO bonus_redemptions (company_id, customer_id, order_id, lot_id, amount)
       VALUES ($1, $2, $3, $4, $5)`,
      [order.companyId, order.customerId, order.id, take.lotId, take.amount],
    );
    used += take.amount;
  }
  return Math.round(used * 100) / 100;
}

/** Buyurtma olgan bonusni o'sha lotlarga qaytaradi (muddati o'zgarmaydi). */
export async function releaseOrderBonus(
  m: EntityManager,
  orderId: string,
): Promise<void> {
  await m.query(
    `UPDATE bonus_lots l SET remaining = l.remaining + r.amount, updated_at = now()
       FROM bonus_redemptions r
      WHERE r.order_id = $1 AND l.id = r.lot_id`,
    [orderId],
  );
  await m.query(`DELETE FROM bonus_redemptions WHERE order_id = $1`, [orderId]);
}
