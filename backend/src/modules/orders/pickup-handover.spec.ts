import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Drift-guard: SEXGA TOPSHIRISH — IKKI TOMONLAMA.
 *
 * Haydovchi «sexga topshirdim» bosgani bilan mas'uliyat o'tmaydi: gilam
 * hali mashinada yoki sex eshigida turibdi. Ilgari buyurtma o'sha zahoti
 * haydovchining ochiq vazifalaridan chiqib, faqat o'qiladigan
 * «Topshirildi» tarixiga tushardi — xato bosilgan tugmani qaytarib
 * bo'lmasdi va gilam tizimda hech kimda bo'lmay qolardi.
 *
 * Endi topshirilgan-u tasdiqlanmagan buyurtma «Mashinada» bo'limida
 * qoladi va uzilish faqat `confirmIntake` da bo'ladi.
 */
describe('sexga topshirish — ikki tomonlama tasdiq', () => {
  const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');
  const intake = read('order-intake.service.ts');
  const query = read('order-query.service.ts');
  const controller = read('orders.controller.ts');

  it('haydovchi tasdiqlanmagan topshirishni bekor qila oladi', () => {
    expect(intake).toContain('async undoCompletePickup(');
    const fn = intake.slice(intake.indexOf('async undoCompletePickup('));
    // Sex allaqachon qabul qilgan bo'lsa bekor qilinmaydi.
    expect(fn).toMatch(/status !== OrderLifecycleStatus\.PENDING_INTAKE/);
    // Buyum yana mashinada — «Mashinaga oldim» kuchida qoladi.
    expect(fn).toContain('OrderLifecycleStatus.IN_TRANSIT');
    expect(fn).toContain('pickedUpAt: null');
  });

  it('endpoint faqat haydovchida', () => {
    expect(controller).toContain(":id/complete-pickup/undo'");
    expect(controller).toContain('this.intake.undoCompletePickup(id, user)');
  });

  it('tasdiqlanmagan topshirish «Mashinada» ro‘yxatida qoladi', () => {
    const start = query.indexOf('applyDriverTasksPhaseFilter(\n    qb:');
    expect(start).toBeGreaterThan(-1);
    const fn = query.slice(start, query.indexOf('  countDriverTasks('));
    // «Mashinada» bo'limi topshirilgan-u tasdiqlanmaganni ham oladi.
    expect(fn).toContain('awaitingIntakeStatus');
    // «Topshirildi» bo'limi esa uni CHIQARIB tashlaydi — aks holda
    // buyurtma ikkala bo'limda ham ko'rinardi.
    expect(fn).toContain(
      'NOT (order.status = :awaitingIntakeStatus AND order.intakeReason = :pickupReason)',
    );
  });
});
