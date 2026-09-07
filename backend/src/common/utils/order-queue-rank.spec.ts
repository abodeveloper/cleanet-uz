import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { OrderType } from '../enums';
import { queueRank, queueRankSql } from './order-queue-rank.util';

/**
 * Drift-guard: navbat tartibi BITTA manbadan olinishi shart.
 *
 * Ilgari tartib bir necha joyda qo'lda yozilgan edi va ular bir-biridan
 * farq qilardi — bir ro'yxatda shoshilinch tepada, boshqasida esa muddat
 * ostida ko'rinardi. Bundan tashqari qo'lda yozilgan
 * `ORDER BY order_type DESC` PostgreSQL enum'ining E'LON TARTIBIGA
 * bog'lanib qolgan: `OrderType` ga uchinchi qiymat qo'shilsa u enum
 * oxiriga tushadi va tartibni jimgina buzadi.
 */
describe('navbat tartibi — yagona manba', () => {
  /**
   * Buyurtma moduli bir necha servisga bo'lingan (o'qish / sex / joyida...),
   * shuning uchun fayl QO'LDA sanalmaydi — butun papka o'qiladi. Aks holda
   * ro'yxat boshqa faylga ko'chganda guard uni ko'rmay qolardi.
   */
  const ORDERS_DIR = join(__dirname, '../../modules/orders');
  const SERVICE = readdirSync(ORDERS_DIR)
    .filter((f) => f.endsWith('.service.ts'))
    .map((f) => readFileSync(join(ORDERS_DIR, f), 'utf8'))
    .join('\n');

  it('ro‘yxatlarda `order.orderType` bo‘yicha qo‘lda saralash yo‘q', () => {
    const hits = [...SERVICE.matchAll(/[oO]rderBy\(\s*'order\.orderType'/g)];
    expect(hits).toHaveLength(0);
  });

  it('`order.isUrgent` bo‘yicha qo‘lda saralash faqat muddat tartibida', () => {
    // Yagona istisno — `applyQueueDeadlineOrder`: u yerda shoshilinch
    // muddat darajasidan ham OLDINDA turishi kerak (kechikkan/bugun),
    // shuning uchun alohida kalit bo‘lib qoladi.
    const hits = [...SERVICE.matchAll(/[oO]rderBy\(\s*'order\.isUrgent'/g)];
    expect(hits).toHaveLength(1);
  });

  it('shoshilinch tezkordan ham, standartdan ham oldinda', () => {
    const urgentStandard = queueRank({
      isUrgent: true,
      orderType: OrderType.STANDARD,
    });
    const express = queueRank({
      isUrgent: false,
      orderType: OrderType.EXPRESS,
    });
    const standard = queueRank({
      isUrgent: false,
      orderType: OrderType.STANDARD,
    });

    expect(urgentStandard).toBeLessThan(express);
    expect(express).toBeLessThan(standard);
  });

  it('SQL va TS bir xil tartibni beradi', () => {
    // SQL CASE ni qo'lda «bajarib» ko'ramiz — ikkala tomon ajralib
    // ketmasligi uchun.
    const sql = queueRankSql('o');
    expect(sql).toContain('o.is_urgent');
    expect(sql).toContain(`o.order_type = '${OrderType.EXPRESS}'`);
    // Enum qiymati SQL matnida aynan shu ko'rinishda bo'lsin.
    expect(OrderType.EXPRESS).toBe('express');
  });
});
