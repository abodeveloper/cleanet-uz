import {
  orderDiscountBase,
  type DiscountBaseFields,
} from '../../common/utils/addon-pricing.util';
import type { EntityManager } from 'typeorm';
import { In, IsNull } from 'typeorm';
import {
  computePromoDeduction,
  type OrderPromoRule,
} from '../../common/utils/order-pricing.util';
import { OrderPromotion } from '../../entities/order-promotion.entity';

/**
 * Buyurtmaning aksiya NOMZODLARI narx hisobi uchun. DI'siz (faqat
 * `EntityManager`): buyurtma summasi chaqiruvchining tranzaksiyasida
 * hisoblanadi — `recalculateOrderTotal` shuni talab qiladi.
 *
 * Aksiya keyin o'chirilsa yoki muddati o'tsa ham bog'langan buyurtmada qoladi:
 * mijozga va'da berilgan, buyurtma o'sha shartda yopiladi.
 */
export async function loadOrderPromoRows(
  manager: EntityManager,
  orderId: string,
): Promise<OrderPromotion[]> {
  const rows = await manager.getRepository(OrderPromotion).find({
    where: { orderId, removedAt: IsNull() },
    relations: ['promotion', 'gift'],
    order: { createdAt: 'ASC' },
  });
  return rows.filter((r) => r.promotion || r.gift);
}

export function toPromoRule(
  row: Pick<OrderPromotion, 'fixedAmount' | 'promotion' | 'gift'>,
): OrderPromoRule {
  const num = (v: string | null) => (v == null || v === '' ? null : Number(v));
  // Xodim sovg'asi: shartsiz (eng kam summa va «ko'pi bilan» yo'q).
  if (row.gift) {
    return {
      rewardType: row.gift.rewardType,
      rewardValue: Number(row.gift.rewardValue) || 0,
      maxDiscount: null,
      minOrderAmount: null,
      fixedAmount: num(row.fixedAmount),
    };
  }
  const p = row.promotion!;
  return {
    rewardType: p.rewardType,
    rewardValue: Number(p.rewardValue) || 0,
    maxDiscount: num(p.maxDiscount),
    minOrderAmount: num(p.minOrderAmount),
    fixedAmount: num(row.fixedAmount),
  };
}

/**
 * Nomzodlardan eng katta chegirma beradigani (qarori 5: qo'shilmaydi, kattasi).
 * Tenglikda — birinchi qo'shilgani. Hech biri bermasa — `null`.
 */
export function pickPromoCandidate(
  subtotal: number,
  rows: OrderPromotion[],
  /** Foizli aksiya bazasi (`discountBaseOf`). */
  percentBase = subtotal,
): { row: OrderPromotion; deduction: number } | null {
  let best: { row: OrderPromotion; deduction: number } | null = null;
  for (const row of rows) {
    const deduction = computePromoDeduction(
      subtotal,
      toPromoRule(row),
      percentBase,
    );
    if (deduction > (best?.deduction ?? 0) + 0.009) best = { row, deduction };
  }
  return best;
}

/**
 * Qo'llangan nomzod belgisi (`wins`). O'lchanmagan buyurtmada (summa 0)
 * hammasi band qoladi — kim yutishi hali noma'lum. O'lchangandan keyin
 * faqat amalda chegirma bergani `true`: yopilgan buyurtmada qo'llanmagan
 * nomzod (boshqasi yoki qo'lda chegirma kattaroq) limitni yemaydi.
 */
export async function markPromoWinner(
  manager: EntityManager,
  subtotal: number,
  rows: OrderPromotion[],
  appliedId: string | null,
): Promise<void> {
  if (!rows.length) return;
  const repo = manager.getRepository(OrderPromotion);
  const measured = subtotal > 0.5;
  const winning = rows
    .filter((r) => !measured || r.id === appliedId)
    .map((r) => r.id);
  const losing = rows.map((r) => r.id).filter((id) => !winning.includes(id));
  if (winning.length) await repo.update({ id: In(winning) }, { wins: true });
  if (losing.length) await repo.update({ id: In(losing) }, { wins: false });
}

/**
 * Buyurtma bo'linganda aksiya ulushini QOTIRADI (`frozenRules` bilan bir xil
 * g'oya): ota-buyurtmadagi amaldagi chegirma ulushga mutanosib ikkiga
 * bo'linadi. Qoida qayta qo'llansa «ko'pi bilan» ikki marta berilar, «eng
 * kam summa» esa har yarmida alohida yiqilardi. Bola qatori limitga va
 * «birinchi buyurtma»ga kirmaydi (`splitFromOrderId`). Bo'lishda buyumlar
 * o'lchangan — g'olib aniq, yutqazgan nomzod olib tashlanadi.
 */
export async function freezePromoForSplit(
  manager: EntityManager,
  parent: {
    id: string;
    companyId: string;
    subtotalAmount: string;
    promoDiscountAmount: string;
  } & DiscountBaseFields,
  childOrderId: string,
  ratio: number,
): Promise<void> {
  const repo = manager.getRepository(OrderPromotion);
  const rows = await loadOrderPromoRows(manager, parent.id);
  if (!rows.length) return;
  const winner =
    pickPromoCandidate(
      Number(parent.subtotalAmount) || 0,
      rows,
      orderDiscountBase(parent),
    )?.row ?? rows[0];
  const losers = rows.filter((r) => r.id !== winner.id).map((r) => r.id);
  if (losers.length) {
    await repo.update({ id: In(losers) }, { removedAt: new Date() });
  }
  const applied = Number(parent.promoDiscountAmount) || 0;
  const childShare = Number((applied * ratio).toFixed(2));
  const parentShare = Math.max(applied - childShare, 0);
  await repo.update(
    { id: winner.id },
    { fixedAmount: parentShare.toFixed(2), wins: true },
  );
  await repo.save(
    repo.create({
      companyId: parent.companyId,
      orderId: childOrderId,
      promotionId: winner.promotionId,
      giftId: winner.giftId,
      customerId: winner.customerId,
      source: winner.source,
      codeEntered: winner.codeEntered,
      appliedById: winner.appliedById,
      fixedAmount: childShare.toFixed(2),
      splitFromOrderId: parent.id,
    }),
  );
}

/** Buyurtma sahifasi uchun aksiya ko'rinishi («Hisob» kartasi). */
export interface OrderPromoView {
  /** Xodim sovg'asida bo'sh — `gift` to'la. */
  promotionId: string | null;
  name: string;
  code: string | null;
  kind: string;
  rewardType: string;
  rewardValue: string;
  maxDiscount: string | null;
  minOrderAmount: string | null;
  source: string;
  appliedById: string | null;
  appliedByName: string | null;
  /** Amalda qo'llangan summa (g'olibda `orders.promo_discount_amount`). */
  appliedAmount: number;
  /** Qoida bo'yicha berardi — qo'lda chegirma bilan solishtirish uchun. */
  potentialAmount: number;
  /**
   * Nega 0: `manual_bigger` — qo'lda chegirma katta (qo'shilmaydi);
   * `other_bigger` — boshqa aksiya kattaroq; `min_not_met` — yakuniy summa
   * shartdan kam; `not_measured` — hali o'lchanmagan. Qo'llangan — null.
   */
  notAppliedReason:
    'manual_bigger' | 'other_bigger' | 'min_not_met' | 'not_measured' | null;
  /**
   * «Do'st tavsiyasi»: `friend` — kim taklif qilgan; `referrer` — qaysi
   * do'st uchun mukofot. Ism to'liq (xodim ekrani).
   */
  referral: { role: 'friend' | 'referrer'; personName: string | null } | null;
  /** Xodim bergan sovg'a: kim, nima uchun, qaysi buyurtma sabab bo'lgan. */
  gift: {
    id: string;
    reason: string;
    givenByName: string | null;
    forOrderNumber: number | null;
  } | null;
}

/**
 * Nomzodlar ko'rinishi: birinchisi — asosiy (qo'llangani, bo'lmasa eng
 * kattasi), qolgani sababi bilan.
 */
export async function loadOrderPromoViews(
  manager: EntityManager,
  order: {
    id: string;
    subtotalAmount: string;
    promoDiscountAmount: string;
  } & DiscountBaseFields,
): Promise<OrderPromoView[]> {
  const rows = await loadOrderPromoRows(manager, order.id);
  if (!rows.length) return [];
  const subtotal = Number(order.subtotalAmount) || 0;
  const applied = Number(order.promoDiscountAmount) || 0;
  const base = orderDiscountBase(order);
  const best = pickPromoCandidate(subtotal, rows, base);
  const ordered = best
    ? [best.row, ...rows.filter((r) => r.id !== best.row.id)]
    : rows;
  const actorIds = [
    ...new Set(
      rows
        .flatMap((r) => [r.appliedById, r.gift?.givenById ?? null])
        .filter((x): x is string => !!x),
    ),
  ];
  const giftOrderIds = rows
    .map((r) => r.gift?.orderId)
    .filter((x): x is string => !!x);
  const giftOrders = new Map<string, number>();
  if (giftOrderIds.length) {
    const found = await manager.query<{ id: string; order_number: number }[]>(
      'SELECT id, order_number FROM orders WHERE id = ANY($1)',
      [giftOrderIds],
    );
    for (const f of found) giftOrders.set(f.id, Number(f.order_number));
  }
  const names = new Map<string, string>();
  if (actorIds.length) {
    const users = await manager.query<{ id: string; full_name: string }[]>(
      'SELECT id, full_name FROM users WHERE id = ANY($1)',
      [actorIds],
    );
    for (const u of users) names.set(u.id, u.full_name);
  }
  const referralIds = rows
    .map((r) => r.referralId)
    .filter((x): x is string => !!x);
  const people = new Map<
    string,
    { referrer: string | null; friend: string | null }
  >();
  if (referralIds.length) {
    const found = await manager.query<
      { id: string; referrer: string | null; friend: string | null }[]
    >(
      `SELECT r.id, rc.full_name AS referrer, fc.full_name AS friend
         FROM referrals r
         LEFT JOIN customers rc ON rc.id = r.referrer_id
         LEFT JOIN customers fc ON fc.id = r.friend_customer_id
        WHERE r.id = ANY($1)`,
      [referralIds],
    );
    for (const f of found) people.set(f.id, f);
  }
  return ordered.map((row, i): OrderPromoView => {
    const potential = computePromoDeduction(subtotal, toPromoRule(row), base);
    const isPrimary = i === 0;
    const mine = isPrimary ? applied : 0;
    const shared = {
      source: row.source,
      appliedById: row.appliedById,
      appliedByName: row.appliedById
        ? (names.get(row.appliedById) ?? null)
        : null,
      appliedAmount: mine,
      potentialAmount: Number(potential.toFixed(2)),
      notAppliedReason:
        mine > 0.009
          ? null
          : subtotal < 0.5
            ? ('not_measured' as const)
            : potential < 0.009
              ? ('min_not_met' as const)
              : !isPrimary
                ? ('other_bigger' as const)
                : ('manual_bigger' as const),
    };
    const g = row.gift;
    if (g) {
      return {
        promotionId: null,
        name: '',
        /** Shaxsiy promokod; o'zi qo'llanadigan sovg'ada bo'sh. */
        code: g.code,
        kind: 'gift',
        // Bo'lingan buyurtmada ulush qotirilgan — summa bo'lib ko'rinadi.
        rewardType: row.fixedAmount ? 'amount' : g.rewardType,
        rewardValue: row.fixedAmount ?? g.rewardValue,
        maxDiscount: null,
        minOrderAmount: null,
        referral: null,
        gift: {
          id: g.id,
          reason: g.reason,
          givenByName: g.givenById ? (names.get(g.givenById) ?? null) : null,
          forOrderNumber: g.orderId
            ? (giftOrders.get(g.orderId) ?? null)
            : null,
        },
        ...shared,
      };
    }
    const p = row.promotion!;
    const ref = row.referralId ? people.get(row.referralId) : undefined;
    // Taklif qilgan mukofoti — qat'iy summa (`fixedAmount`), aksiya
    // shartidagi do'st chegirmasi emas.
    const reward =
      row.referralRole === 'referrer' && row.fixedAmount
        ? {
            rewardType: 'amount',
            rewardValue: row.fixedAmount,
            maxDiscount: null,
          }
        : {
            rewardType: p.rewardType,
            rewardValue: p.rewardValue,
            maxDiscount: p.maxDiscount,
          };
    return {
      promotionId: p.id,
      name: p.name,
      code: row.codeEntered ?? p.code,
      kind: p.kind,
      ...reward,
      minOrderAmount: row.referralRole === 'referrer' ? null : p.minOrderAmount,
      referral: row.referralRole
        ? {
            role: row.referralRole,
            personName:
              (row.referralRole === 'friend' ? ref?.referrer : ref?.friend) ??
              null,
          }
        : null,
      gift: null,
      ...shared,
    };
  });
}
