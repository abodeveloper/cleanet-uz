import type { EntityManager } from 'typeorm';
import { IsNull } from 'typeorm';
import type { OrderPromoRule } from '../../common/utils/order-pricing.util';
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
