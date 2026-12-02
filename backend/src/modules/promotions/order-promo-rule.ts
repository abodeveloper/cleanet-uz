import type { EntityManager } from 'typeorm';
import { IsNull } from 'typeorm';
import {
  computePromoDeduction,
  type OrderPromoRule,
} from '../../common/utils/order-pricing.util';
import { OrderPromotion } from '../../entities/order-promotion.entity';

/**
 * Buyurtmaning amaldagi aksiyasi narx hisobi uchun. DI'siz (faqat
 * `EntityManager`): buyurtma summasi chaqiruvchining tranzaksiyasida
 * hisoblanadi — `recalculateOrderTotal` shuni talab qiladi.
 *
 * Aksiya keyin o'chirilsa yoki muddati o'tsa ham bog'langan buyurtmada qoladi:
 * mijozga va'da berilgan, buyurtma o'sha shartda yopiladi.
 */
export async function loadOrderPromoRule(
  manager: EntityManager,
  orderId: string,
): Promise<OrderPromoRule | null> {
  const row = await manager.getRepository(OrderPromotion).findOne({
    where: { orderId, removedAt: IsNull() },
    relations: ['promotion'],
  });
  if (!row?.promotion) return null;
  return toPromoRule(row);
}

export function toPromoRule(
  row: Pick<OrderPromotion, 'fixedAmount' | 'promotion'>,
): OrderPromoRule {
  const p = row.promotion;
  const num = (v: string | null) => (v == null || v === '' ? null : Number(v));
  return {
    rewardType: p.rewardType,
    rewardValue: Number(p.rewardValue) || 0,
    maxDiscount: num(p.maxDiscount),
    minOrderAmount: num(p.minOrderAmount),
    fixedAmount: num(row.fixedAmount),
  };
}

/**
 * Buyurtma bo'linganda aksiya ulushini QOTIRADI (`frozenRules` bilan bir xil
 * g'oya): ota-buyurtmadagi amaldagi chegirma ulushga mutanosib ikkiga
 * bo'linadi. Qoida qayta qo'llansa «ko'pi bilan» ikki marta berilar, «eng
 * kam summa» esa har yarmida alohida yiqilardi. Bola qatori limitga va
 * «birinchi buyurtma»ga kirmaydi (`splitFromOrderId`).
 */
export async function freezePromoForSplit(
  manager: EntityManager,
  parent: { id: string; companyId: string; promoDiscountAmount: string },
  childOrderId: string,
  ratio: number,
): Promise<void> {
  const repo = manager.getRepository(OrderPromotion);
  const row = await repo.findOne({
    where: { orderId: parent.id, removedAt: IsNull() },
  });
  if (!row) return;
  const applied = Number(parent.promoDiscountAmount) || 0;
  const childShare = Number((applied * ratio).toFixed(2));
  const parentShare = Math.max(applied - childShare, 0);
  await repo.update({ id: row.id }, { fixedAmount: parentShare.toFixed(2) });
  await repo.save(
    repo.create({
      companyId: parent.companyId,
      orderId: childOrderId,
      promotionId: row.promotionId,
      customerId: row.customerId,
      source: row.source,
      codeEntered: row.codeEntered,
      appliedById: row.appliedById,
      fixedAmount: childShare.toFixed(2),
      splitFromOrderId: parent.id,
    }),
  );
}

/** Buyurtma sahifasi uchun aksiya ko'rinishi («Hisob» kartasi). */
export interface OrderPromoView {
  promotionId: string;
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
  /** Amalda qo'llangan summa (`orders.promo_discount_amount`). */
  appliedAmount: number;
  /** Qoida bo'yicha berardi — qo'lda chegirma bilan solishtirish uchun. */
  potentialAmount: number;
  /**
   * Nega 0: `manual_bigger` — qo'lda chegirma katta (qo'shilmaydi);
   * `min_not_met` — yakuniy summa shartdan kam; `not_measured` — hali
   * o'lchanmagan. Qo'llangan bo'lsa — null.
   */
  notAppliedReason: 'manual_bigger' | 'min_not_met' | 'not_measured' | null;
}

export async function loadOrderPromoView(
  manager: EntityManager,
  order: { id: string; subtotalAmount: string; promoDiscountAmount: string },
): Promise<OrderPromoView | null> {
  const row = await manager.getRepository(OrderPromotion).findOne({
    where: { orderId: order.id, removedAt: IsNull() },
    relations: ['promotion'],
  });
  if (!row?.promotion) return null;
  const p = row.promotion;
  const subtotal = Number(order.subtotalAmount) || 0;
  const applied = Number(order.promoDiscountAmount) || 0;
  const potential = computePromoDeduction(subtotal, toPromoRule(row));
  let appliedByName: string | null = null;
  if (row.appliedById) {
    const [u] = await manager.query<{ full_name: string }[]>(
      'SELECT full_name FROM users WHERE id = $1',
      [row.appliedById],
    );
    appliedByName = u?.full_name ?? null;
  }
  return {
    promotionId: p.id,
    name: p.name,
    code: row.codeEntered ?? p.code,
    kind: p.kind,
    rewardType: p.rewardType,
    rewardValue: p.rewardValue,
    maxDiscount: p.maxDiscount,
    minOrderAmount: p.minOrderAmount,
    source: row.source,
    appliedById: row.appliedById,
    appliedByName,
    appliedAmount: applied,
    potentialAmount: Number(potential.toFixed(2)),
    notAppliedReason:
      applied > 0.009
        ? null
        : subtotal < 0.5
          ? 'not_measured'
          : potential < 0.009
            ? 'min_not_met'
            : 'manual_bigger',
  };
}
