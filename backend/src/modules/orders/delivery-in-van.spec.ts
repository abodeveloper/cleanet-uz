import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Drift-guard: YETKAZISHDA «MENDA» va «MASHINADA» ARALASHMASIN.
 *
 * Haydovchi bir reysda bir nechta buyurtmani yuklab, ketma-ket
 * yetkazadi. Shuning uchun «menga biriktirilgan» ro'yxatida ikki xil ish
 * yonma-yon turardi:
 *   • sexdan hali OLINMAGAN — javonga borib olish kerak;
 *   • mashinaga OLINGAN — mijozga haydash kerak.
 * Qaysi biri qaysiligini bilish uchun har kartani ochib o'qish kerak
 * edi. Chegara — `workshop_released_at`: dual topshirish yopilganda
 * buyum jismonan haydovchiga o'tadi.
 */
describe('yetkazish — «Mashinada» alohida bo‘lim', () => {
  const query = readFileSync(
    join(__dirname, 'order-query.service.ts'),
    'utf8',
  );
  const filter = query.slice(
    query.indexOf('applyDriverTasksPhaseFilter(\n    qb:'),
    query.indexOf('  countDriverTasks('),
  );

  it('bosqich lug‘atida in_van bor', () => {
    const start = query.indexOf('normalizeDeliveryStage(\n    stage?: string,');
    expect(start).toBeGreaterThan(-1);
    const fn = query.slice(
      start,
      query.indexOf('applyDriverTasksPhaseFilter(\n    qb:'),
    );
    expect(fn).toContain("stage === 'in_van'");
  });

  it('chegara — workshopReleasedAt (ikki tomonlama topshirish)', () => {
    expect(filter).toContain("deliveryStage === 'in_van'");
    expect(filter).toContain('order.workshopReleasedAt IS NOT NULL');
    // «Menda» — aynan olinmaganlar; aks holda buyurtma ikkala
    // bo'limda ham ko'rinardi.
    expect(filter).toContain('order.workshopReleasedAt IS NULL');
  });

  it('bo‘lim soni dashboardda ham hisoblanadi', () => {
    expect(query).toContain("this.countDriverTasks(user.userId, 'delivery', 'in_van')");
    expect(query).toContain('in_van: deliveryInVan,');
  });

  it('Mashinada / yo‘lda — deliveryStopRank bo‘yicha tartib', () => {
    expect(query).toContain("deliveryStage === 'in_van' || deliveryStage === 'en_route'");
    expect(query).toContain("orderBy('order.deliveryStopRank'");
  });
});
