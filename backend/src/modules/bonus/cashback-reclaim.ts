import type { EntityManager } from 'typeorm';

/** Bitta keshbek loti — hisob uchun. */
export interface CashbackLot {
  id: string;
  /** Hali mijozniki: yozilgani − avval qaytarib olingani. */
  kept: number;
  /** Shundan ishlatilmagani. */
  remaining: number;
  /** Qaysi to'langan summadan yozilgan. */
  base: number;
}

export interface CashbackTake {
  id: string;
  amount: number;
  /** Lotning yangi asosi. */
  base: number;
}

/**
 * To'langan summa `paid` ga tushganda keshbekdan qancha qaytadi (sof hisob).
 *
 * Faqat ISHLATILMAGAN qismi olinadi: sarflangani boshqa buyurtma narxiga
 * kirib bo'lgan, mijozga aytilgan narx oshmaydi. Olinmagan qismning asosi
 * lotda QOLADI — shuning uchun mijoz qayta to'lasa ikkinchi marta keshbek
 * yozilmaydi, bonus bo'shab qolsa esa keyingi tekshiruv uni olib qo'yadi.
 * Yangi lotdan boshlanadi (qarz to'langanda qo'shilgani birinchi ketadi).
 */
export function cashbackToReclaim(
  /** Yangisi birinchi. */
  lots: CashbackLot[],
  paid: number,
): CashbackTake[] {
  let excess = lots.reduce((s, l) => s + l.base, 0) - Math.max(0, paid);
  const out: CashbackTake[] = [];
  for (const l of lots) {
    if (excess <= 0.009) break;
    if (l.base <= 0 || l.kept <= 0) continue;
    const off = Math.min(excess, l.base);
    const want = l.kept - Math.floor((l.kept * (l.base - off)) / l.base);
    const amount = Math.min(Math.floor(l.remaining), want);
    if (amount <= 0) continue;
    const freed = amount >= want ? off : (off * amount) / want;
    out.push({ id: l.id, amount, base: round(l.base - freed) });
    excess -= freed;
  }
  return out;
}

/** Keshbek asosi — haqiqatan to'langan pul (`BonusSweepService` bilan bir formula). */
const PAID_SQL = `LEAST(o.paid_amount, GREATEST(o.total_amount - o.waived_amount, 0))`;

/**
 * Buyurtma puli qaytarildi — keshbek ham qaytadi (egasi 2026-12-24).
 * Kassir qaytarganda darhol (`PaymentsService.refundPayment`), pul boshqa
 * yo'l bilan kamaysa — `BonusSweepService`. Qaytgan summani beradi.
 */
export async function reclaimCashback(
  m: EntityManager,
  orderId: string,
  options: {
    now?: Date;
    /**
     * Eski lot (`base_amount` bo'sh) to'liq summadan yozilgan. Kassir pul
     * qaytarganda u ham hisobga olinadi; davriy tekshiruvda TEGILMAYDI —
     * qarzga yopilgan eski buyurtma keshbeki kuyib ketardi.
     */
    includeOld?: boolean;
  } = {},
): Promise<number> {
  const now = options.now ?? new Date();
  const [order] = await m.query<{ paid: string; payable: string }[]>(
    `SELECT ${PAID_SQL} AS paid,
            GREATEST(o.total_amount - o.waived_amount, 0) AS payable
       FROM orders o WHERE o.id = $1 AND o.status = 'completed'`,
    [orderId],
  );
  if (!order) return 0;
  const rows = await m.query<
    {
      id: string;
      amount: string;
      reclaimed: string;
      remaining: string;
      base_amount: string | null;
      expires_at: Date;
    }[]
  >(
    `SELECT id, amount, reclaimed, remaining, base_amount, expires_at
       FROM bonus_lots WHERE order_id = $1 AND kind = 'cashback'
      ORDER BY created_at DESC, id
      FOR UPDATE`,
    [orderId],
  );
  if (!options.includeOld && rows.some((r) => r.base_amount == null)) return 0;
  const takes = cashbackToReclaim(
    rows.map((r) => ({
      id: r.id,
      kept: Number(r.amount) - Number(r.reclaimed),
      // Yongan qoldiq balansda yo'q — qaytarib oladigan narsa qolmagan.
      remaining: new Date(r.expires_at) > now ? Number(r.remaining) : 0,
      base: Number(r.base_amount ?? order.payable),
    })),
    Number(order.paid),
  );
  for (const t of takes) {
    await m.query(
      // Kalit almashadi: mijoz qayta to'lasa shu summadan yana yozilishi kerak.
      `UPDATE bonus_lots
          SET remaining = remaining - $2, reclaimed = reclaimed + $2,
              reclaimed_at = $4, base_amount = $3,
              dedupe_key = 'cashback-back:' || id, updated_at = now()
        WHERE id = $1`,
      [t.id, t.amount, t.base, now],
    );
  }
  return takes.reduce((s, t) => s + t.amount, 0);
}

/** Puli kamaygan, lekin keshbeki turgan buyurtmalar (davriy tekshiruv). */
export async function ordersToReclaim(
  m: EntityManager,
  now: Date,
): Promise<string[]> {
  const rows = await m.query<{ id: string }[]>(
    `SELECT o.id FROM bonus_lots l JOIN orders o ON o.id = l.order_id
      WHERE l.kind = 'cashback' AND o.status = 'completed'
      GROUP BY o.id
     HAVING BOOL_AND(l.base_amount IS NOT NULL)
        AND SUM(l.base_amount) > ${PAID_SQL} + 0.009
        AND BOOL_OR(l.remaining >= 1 AND l.expires_at > $1)`,
    [now],
  );
  return rows.map((r) => r.id);
}

const round = (n: number) => Math.round(n * 100) / 100;
