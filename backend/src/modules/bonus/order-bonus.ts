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
 *
 * Mijozga aytilgan summa O'SMAYDI (2026-12-24):
 * - dastur o'chirilsa, buyurtma olib bo'lgan bonusini saqlaydi (yangi olmaydi);
 * - lot muddati buyurtma OCHILGAN kunga qaraladi: eslatma «yonishidan oldin
 *   buyurtma bersangiz, o'zi ishlatiladi» deydi, gilam esa keyin o'lchanadi.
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
  if (!program.enabled && heldSum <= 0) return 0;

  // Mijoz lotlari QULFLANADI: ikki buyurtma bir vaqtda bitta bonusni olmasin.
  const lots: { id: string; remaining: string; expires_at: Date }[] =
    await m.query(
      `SELECT id, remaining, expires_at FROM bonus_lots
        WHERE company_id = $1 AND customer_id = $2
          AND remaining > 0
          AND expires_at > LEAST($3::timestamptz,
                (SELECT created_at::timestamptz FROM orders WHERE id = $4))
        ORDER BY expires_at
        FOR UPDATE`,
      [order.companyId, order.customerId, now, order.id],
    );
  const views = lots.map((l) => ({
    id: l.id,
    remaining: Number(l.remaining),
    expiresAt: new Date(l.expires_at),
  }));
  const balance = views.reduce((s, l) => s + l.remaining, 0);
  const available = program.enabled ? balance : Math.min(balance, heldSum);
  const want = redeemableBonus({
    available,
    total,
    paid: Number(order.paidAmount) || 0,
    maxPayPercent: program.maxPayPercent,
  });
  if (want <= 0) return 0;
  let used = 0;
  // Muddat yuqoridagi so'rovda tekshirilgan (buyurtma ochilgan kunga).
  for (const take of takeFromLots(views, want, new Date(0))) {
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

/**
 * Yangi bonus tushganda — mijozning hali yopilmagan buyurtmalariga darhol
 * qo'llanadi (egasi 2026-12-04). Aks holda bonus faqat keyingi qayta
 * hisoblashda (o'lchov, buyum o'zgarishi) tushardi: telefonda buyurtma
 * bergan, gilami o'lchangandan keyin Kabinetga kirgan mijoz sovg'ani
 * olardi-yu, haydovchiga baribir to'liq summani to'lardi.
 *
 * Formula `BonusService.setOrderBonusUse` bilan bir: bonussiz summa =
 * `total_amount + bonus_amount`, buyurtma qayta hisoblanmaydi. Mijoz
 * Kabinetda o'chirgan buyurtma (`bonus_opt_out`) tegilmaydi. Eng eski
 * buyurtmadan boshlab — u birinchi topshiriladi. Rad etilgan: bonusni
 * haydovchi QR bilan topshirishda «to'lash» — bonus kassaga kirib ketardi
 * (`docs/agents/orders/bonus.md`).
 */
export async function applyBonusToOpenOrders(
  m: EntityManager,
  companyId: string,
  customerId: string,
  now = new Date(),
): Promise<void> {
  const open: {
    id: string;
    status: string;
    total_amount: string;
    bonus_amount: string;
    paid_amount: string;
  }[] = await m.query(
    `SELECT id, status, total_amount, bonus_amount, paid_amount FROM orders
      WHERE company_id = $1 AND customer_id = $2
        AND status NOT IN ('completed', 'cancelled')
        AND bonus_opt_out IS NOT TRUE
      ORDER BY created_at
      FOR UPDATE`,
    [companyId, customerId],
  );
  for (const o of open) {
    const base = (Number(o.total_amount) || 0) + (Number(o.bonus_amount) || 0);
    const amount = await settleOrderBonus(
      m,
      {
        id: o.id,
        companyId,
        customerId,
        status: o.status,
        paidAmount: o.paid_amount,
        bonusOptOut: false,
      },
      base,
      now,
    );
    if (Math.abs(amount - (Number(o.bonus_amount) || 0)) < 0.005) continue;
    await m.query(
      `UPDATE orders SET bonus_amount = $2, total_amount = $3, updated_at = now()
        WHERE id = $1`,
      [o.id, amount.toFixed(2), Math.max(0, base - amount).toFixed(2)],
    );
  }
}

/** Bitta lotdan buyurtmalarga ketgani — «bonus tushdi» xabari shuni aytadi. */
export interface LotUse {
  orderNumber: number;
  amount: number;
}

export async function lotUses(
  m: EntityManager,
  lotId: string,
): Promise<LotUse[]> {
  const rows: { order_number: number; amount: string }[] = await m.query(
    `SELECT o.order_number, SUM(r.amount) AS amount
       FROM bonus_redemptions r JOIN orders o ON o.id = r.order_id
      WHERE r.lot_id = $1
      GROUP BY o.id, o.order_number, o.created_at
      ORDER BY o.created_at`,
    [lotId],
  );
  return rows.map((r) => ({
    orderNumber: Number(r.order_number),
    amount: Number(r.amount),
  }));
}

/**
 * Ochiq buyurtmalar yana qancha bonus ola oladi: yangi bonus DARHOL shularga
 * tushadi (`applyBonusToOpenOrders` bilan bir tartib va formula). Xodim
 * sovg'a berishdan OLDIN buni ko'rib tursin — ilgari oyna «balansga tushadi»
 * derdi, pul esa ochiq buyurtmaga ketib qolardi.
 */
export async function openOrderBonusRoom(
  m: EntityManager,
  companyId: string,
  customerId: string,
  maxPayPercent: number,
): Promise<LotUse[]> {
  const rows: {
    order_number: number;
    total_amount: string;
    bonus_amount: string;
    paid_amount: string;
  }[] = await m.query(
    `SELECT order_number, total_amount, bonus_amount, paid_amount FROM orders
      WHERE company_id = $1 AND customer_id = $2
        AND status NOT IN ('completed', 'cancelled')
        AND bonus_opt_out IS NOT TRUE
      ORDER BY created_at`,
    [companyId, customerId],
  );
  return rows
    .map((o) => {
      const held = Number(o.bonus_amount) || 0;
      const most = redeemableBonus({
        available: Infinity,
        total: (Number(o.total_amount) || 0) + held,
        paid: Number(o.paid_amount) || 0,
        maxPayPercent,
      });
      return {
        orderNumber: Number(o.order_number),
        amount: Math.max(0, Math.floor(most - held)),
      };
    })
    .filter((o) => o.amount > 0);
}
