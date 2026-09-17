import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { resolveRetrievalDate } from './warehouse-retrieval';

/**
 * Drift-guard: OMBOR KARTASIDA IKKI ZID SANA TURMASIN.
 *
 * `expected_retrieval_at` — omborga qo'yishda kiritilgan taxmin,
 * `delivery_scheduled_at` — mijoz bilan kelishilgan aniq vaqt. Reja
 * paydo bo'lganda taxmin o'chirilmaydi, shuning uchun kartada
 * «12-sentabrda olinadi» yozuvi 10-sentabrga rejalashtirilgan
 * buyurtmada ham turib qolgan edi: xodim qaysi sanaga ishonishini
 * bilmasdi, muddat chiplari va ro'yxat tartibi esa eskirgan taxminga
 * qarardi.
 *
 * Qoida bitta: AMALDAGI sana — reja, u bo'lmasa taxmin. Ekranda ham,
 * filtrda ham, tartibda ham.
 */
describe('ombordan olib berish — amaldagi sana', () => {
  const backend = (file: string) =>
    readFileSync(
      join(__dirname, '../../../../../backend/src/modules/orders', file),
      'utf8',
    );
  const frontend = (file: string) =>
    readFileSync(join(__dirname, '../../..', file), 'utf8');
  const between = (source: string, from: string, to: string) =>
    source.slice(source.indexOf(from), source.indexOf(to));

  it('reja yo‘q bo‘lsa taxmin ko‘rsatiladi', () => {
    expect(
      resolveRetrievalDate({ expectedRetrievalAt: '2026-09-12T13:00:00.000Z' }),
    ).toEqual({
      at: '2026-09-12T13:00:00.000Z',
      source: 'expected',
      supersededEstimate: null,
    });
  });

  it('reja taxminni ALMASHTIRADI, taxmin iz bo‘lib qoladi', () => {
    // Iz kerak: sana surilganini xodim ko'rishi kerak, lekin u amaldagi
    // sana bilan teng huquqda turmasin.
    expect(
      resolveRetrievalDate({
        deliveryScheduledAt: '2026-09-10T10:05:00.000Z',
        expectedRetrievalAt: '2026-09-12T13:00:00.000Z',
      }),
    ).toEqual({
      at: '2026-09-10T10:05:00.000Z',
      source: 'scheduled',
      supersededEstimate: '2026-09-12T13:00:00.000Z',
    });
  });

  it('bir xil vaqt ikki marta ko‘rsatilmaydi', () => {
    const resolved = resolveRetrievalDate({
      deliveryScheduledAt: '2026-09-10T10:00:00.000Z',
      expectedRetrievalAt: '2026-09-10T10:00:00.000Z',
    });
    expect(resolved?.supersededEstimate).toBeNull();
  });

  it('ikkalasi ham bo‘sh bo‘lsa sana YO‘Q', () => {
    expect(resolveRetrievalDate({})).toBeNull();
    expect(
      resolveRetrievalDate({
        deliveryScheduledAt: null,
        expectedRetrievalAt: null,
      }),
    ).toBeNull();
  });

  it('web kartasi xom taxminga sanoq qo‘ymaydi', () => {
    const card = frontend('pages/tasks/WarehouseCards.tsx');
    expect(card).toContain('resolveRetrievalDate(order)');
    expect(card).toContain('targetAt={retrieval.at}');
    // Eskirgan taxminga qarab sanaydigan badge «3 kun qoldi» deb turardi,
    // holbuki haydovchi ertaga kelardi.
    expect(card).not.toContain('targetAt={order.expectedRetrievalAt}');
  });

  it('mobil kartasi ham AYNAN shu qarorni ishlatadi', () => {
    const screen = readFileSync(
      join(__dirname, '../../../../../mobile/app/warehouse.tsx'),
      'utf8',
    );
    expect(screen).toContain('resolveRetrievalDate(order)');
    expect(screen).not.toContain('date: formatDate(order.expectedRetrievalAt)');
  });

  it('kelishilgan vaqt kartaga YETIB BORADI', () => {
    // Maydon javobga qo'shilmasa frontend qarori o'lik shox bo'lib qolardi:
    // `deliveryScheduledAt` har doim bo'sh kelib, taxmin ko'rinardi.
    const queue = between(
      backend('order-query.service.ts'),
      'async findWarehouseQueue',
      'async getIntakeCount',
    );
    expect(queue).toContain('deliveryScheduledAt: order.deliveryScheduledAt');
    expect(queue).toContain('deliveryDriverId: order.deliveryDriverId');
    expect(queue).toContain('deliveryDriverName');
  });

  it('ombordan rejalashtirish yaratishdagi haydovchini oldindan to‘ldiradi', () => {
    // setDriverId('') — yaratishdagi «yetkazuvchi ham shu» yo‘qolardi.
    const card = frontend('pages/tasks/WarehouseCards.tsx');
    const openSchedule = between(card, 'const openSchedule', 'const handleConfirm');
    expect(openSchedule).toContain('order.deliveryDriverId');
    expect(openSchedule).not.toMatch(/setDriverId\(\s*""\s*\)/);

    const mobile = readFileSync(
      join(__dirname, '../../../../../mobile/app/warehouse.tsx'),
      'utf8',
    );
    expect(mobile).toContain('order.deliveryDriverId ?? ""');
  });

  it('omborga qo‘yish oldindan tanlangan yetkazish haydovchisini o‘chirmaydi', () => {
    // Faqat reja vaqti tozalanadi — «shu haydovchi» taklifi qolishi kerak.
    const delivery = backend('order-delivery.service.ts');
    const requestStorage = between(
      delivery,
      'async requestStorage(',
      'async confirmStorage(',
    );
    expect(requestStorage).toContain('order.deliveryScheduledAt = null');
    expect(requestStorage).not.toMatch(/order\.deliveryDriverId\s*=\s*null/);
  });

  it('filtr, sonlar va tartib bitta SQL ifodadan oziqlanadi', () => {
    const service = backend('order-query.service.ts');
    expect(service).toContain(
      'COALESCE(${alias}.delivery_scheduled_at, ${alias}.expected_retrieval_at)',
    );

    const urgency = between(
      service,
      'applyWarehouseUrgency(',
      'async getOpsQueueCounts',
    );
    expect(urgency).toContain('effectiveRetrievalSql');
    expect(urgency).not.toContain("'order.expectedRetrievalAt'");

    const counts = between(
      service,
      'async getWarehouseCounts',
      'async findWarehouseQueue',
    );
    expect(counts).toContain('effectiveRetrievalSql');
    expect(counts).not.toContain("'order.expectedRetrievalAt'");

    const queue = between(
      service,
      'async findWarehouseQueue',
      'async getIntakeCount',
    );
    // Tartib ham amaldagi sana bo'yicha: aks holda ertaga yetkaziladigan
    // buyurtma ro'yxat oxirida qolib ketardi.
    expect(queue).toContain('effectiveRetrievalSql');
    expect(queue).not.toContain("orderBy('order.expectedRetrievalAt'");
  });
});
