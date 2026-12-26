import type { EntityManager } from 'typeorm';
import { normalizeBonusProgram } from '../../common/settings/bonus-program';
import { bonusBalance } from './bonus-rules';
import { availableGifts } from './order-gift';

/**
 * Xodim mijoz bilan GAPLASHAYOTGANDA bilishi kerak bo'lgan pul: bonusi va
 * qachon yonishi, kutayotgan sovg'asi, qarzi (egasi, 2026-12-25: «bonus yoki
 * sovg'alar bo'lsa buyurtmani olayotganda ko'rish yo'q»). Buyurtma formasi,
 * murojaat va «Qo'ng'iroq keldi» BITTA funksiyadan oladi — summa farq qilmaydi.
 *
 * Bonus dasturi o'chiq bo'lsa balans aytilmaydi: yangi buyurtmaga u
 * qo'llanmaydi (`settleOrderBonus`), mijozga bo'lmagan narsa va'da qilinardi.
 */
export type CustomerPerks = {
  /** Bonus dasturi yoqilgan (o'chiq bo'lsa «bonusingiz yo'q» ham deyilmaydi). */
  bonusOn: boolean;
  bonus: number;
  bonusExpiry: { amount: number; at: string } | null;
  /** Buyurtmaga eng ko'pi shuncha foizi bonusdan to'lanadi. */
  bonusMaxPercent: number;
  /** Yakunlangan buyurtmadan bonusga qaytadigan foiz. */
  cashbackPercent: number;
  gifts: {
    id: string;
    rewardType: string;
    rewardValue: number;
    /** Shaxsiy promokod: mijoz o'zi aytadi; `null` — o'zi qo'llanadi. */
    code: string | null;
    expiresAt: string | null;
  }[];
  debt: number;
  debtDueAt: string | null;
};

export async function customerPerks(
  m: EntityManager,
  companyId: string,
  customerId: string,
  now = new Date(),
): Promise<CustomerPerks> {
  const [rows, lots, gifts] = await Promise.all([
    m.query<
      {
        bonus_program: unknown;
        debt_balance: string | null;
        debt_due_at: Date | null;
      }[]
    >(
      `SELECT co.bonus_program, c.debt_balance, c.debt_due_at
         FROM customers c JOIN companies co ON co.id = c.company_id
        WHERE c.id = $1 AND c.company_id = $2`,
      [customerId, companyId],
    ),
    m.query<{ id: string; remaining: string; expires_at: Date }[]>(
      `SELECT id, remaining, expires_at FROM bonus_lots
        WHERE company_id = $1 AND customer_id = $2 AND remaining > 0 AND expires_at > $3`,
      [companyId, customerId, now],
    ),
    availableGifts(m, companyId, customerId, 'all', now),
  ]);
  const program = normalizeBonusProgram(rows[0]?.bonus_program);
  const balance = program.enabled
    ? bonusBalance(
        lots.map((l) => ({
          id: l.id,
          remaining: Number(l.remaining),
          expiresAt: new Date(l.expires_at),
        })),
        now,
      )
    : { available: 0, nextExpiry: null };
  const debt = Math.max(0, Number(rows[0]?.debt_balance) || 0);
  return {
    bonusOn: program.enabled,
    bonus: balance.available,
    bonusExpiry: balance.nextExpiry,
    bonusMaxPercent: program.maxPayPercent,
    cashbackPercent: program.cashbackPercent,
    gifts: gifts.map((g) => ({
      id: g.id,
      rewardType: g.rewardType,
      rewardValue: Number(g.rewardValue),
      code: g.code,
      expiresAt: g.expiresAt?.toISOString() ?? null,
    })),
    debt,
    debtDueAt: debt > 0 ? (rows[0]?.debt_due_at?.toISOString() ?? null) : null,
  };
}
