import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { OrderType } from '../enums';

/**
 * NAVBAT TARTIBI — bitta manba.
 *
 * Ilgari tartib uch xil joyda uch xil yozilgan edi (SQL CASE, xom enum
 * tartibi `ORDER BY priority DESC`, TS funksiya). Endi hammasi shu fayldan
 * oladi: ro'yxat ham, ish kartalari ham, mobil ham bir xil ko'rsatadi.
 *
 * Qoida: **shoshilinch doim birinchi** — muddatdan ham oldin. «Hamma ishni
 * qo'yib turib shuni qiling» degani shu; xodimga tushuntirish oson:
 * qizil doim tepada.
 */

export type QueueRankInput = {
  isUrgent?: boolean | null;
  orderType?: OrderType | string | null;
};

/** Kichik raqam = yuqori o'rin. */
export function queueRank(order: QueueRankInput): number {
  if (order.isUrgent) return 0;
  if (order.orderType === OrderType.EXPRESS) return 1;
  return 2;
}

/**
 * Xuddi shu tartib SQL da. TypeORM `orderBy` ichidagi CASE ni alias deb
 * o'qiydi, shuning uchun bu ifoda `addSelect(..., 'queue_rank')` ga
 * chiqariladi, `orderBy` esa faqat alias nomini ko'radi.
 */
export function queueRankSql(alias = 'order'): string {
  return `CASE
    WHEN ${alias}.is_urgent THEN 0
    WHEN ${alias}.order_type = 'express' THEN 1
    ELSE 2
  END`;
}

/**
 * Navbat tartibini so'rovga qo'yadi — ro'yxat yozganda SHU chaqirilsin.
 *
 * Nega funksiya: `orderBy` ga CASE ni to'g'ridan-to'g'ri berib bo'lmaydi
 * (TypeORM uni ustun nomi deb o'qiydi), shuning uchun avval alias'ga
 * chiqariladi. Qo'lda yozilganda bu ikki qadam unutilib, tartib
 * `ORDER BY is_urgent DESC, order_type DESC` ga aylanib ketardi — u
 * `order_type` ning enum e'lon tartibiga bog'lanib qolgan, ya'ni enum'ga
 * yangi qiymat qo'shilsa jimgina buziladi.
 *
 * Chaqirgandan keyin qolgan kalitlarni `addOrderBy` bilan qo'shing.
 */
export function applyQueueRankOrder<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  alias = 'order',
): SelectQueryBuilder<T> {
  qb.addSelect(queueRankSql(alias), 'queue_rank');
  return qb.orderBy('queue_rank', 'ASC');
}
