import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

/**
 * Drift-guard: SEXGA TOPSHIRGAN HAYDOVCHIDAN VAZIFA YO'QOLMASIN.
 *
 * «Sexga topshirdim» — dualning BIRINCHI tomoni: gilam hali mashinada
 * yoki sex eshigida bo'lishi mumkin. Ilgari tugma bosilishi bilan karta
 * faqat o'qiladigan «Topshirildi» tarixiga tushar, bekor qilish tugmasi
 * esa yo'q edi — xato bosilsa gilam tizimda hech kimda qolmasdi.
 */
describe('sexga topshirish — haydovchi kartasi', () => {
  const codeOf = (path: string) =>
    readFileSync(path, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');

  const web = codeOf(join(__dirname, 'DriverTaskCard.tsx'));
  const mobile = codeOf(
    join(__dirname, '../../../../mobile/src/features/tasks/DriverTaskCard.tsx'),
  );
  const statusUtil = codeOf(
    join(__dirname, '../../modules/orders/utils/driver-task-status.ts'),
  );

  // Kutish haqida BITTA ogohlantirish: web'da mavjud `pendingIntakeTitle`
  // bloki, mobilda esa o'z izohi. Ikkitasi bo'lsa karta takrorlanardi.
  const noticeKey = {
    web: 'tasks.driver.pendingIntakeTitle',
    mobil: 'tasks.driver.pickupAwaitingIntakeConfirm',
  } as const;

  for (const [name, src] of [
    ['web', web],
    ['mobil', mobile],
  ] as const) {
    it(`${name}: tasdiqlanmagan topshirish haydovchida turadi`, () => {
      expect(src).toContain('const awaitingIntakeConfirm =');
      expect(src).toContain(noticeKey[name]);
    });

    it(`${name}: kutish ogohlantirishi bir marta chiqadi`, () => {
      const hits = src.match(
        /tasks\.driver\.(pendingIntakeTitle|pickupAwaitingIntakeConfirm)/g,
      );
      expect(hits).toHaveLength(1);
    });

    it(`${name}: topshirishni bekor qilish tugmasi bor`, () => {
      expect(src).toContain('tasks.actions.undoCompletePickup');
      expect(src).toContain('undoCompletePickup');
    });

    it(`${name}: kutayotgan kartada «Sexga topshirish» qayta chiqmaydi`, () => {
      const marks = src.match(/awaitingIntakeConfirm/g) ?? [];
      // E'lon + kamida bitta «tugmani yashirish» sharti.
      expect(marks.length).toBeGreaterThan(2);
    });
  }

  it('yetkazishda ham «Mashinada» bo‘limi bor', () => {
    /*
     * Haydovchi bir reysda bir nechta buyurtmani sexdan olib, ketma-ket
     * yetkazadi. «Menda» (sexdan olinmagan) va «Mashinada» (olingan)
     * bitta ro'yxatda tursa, qaysi biri hali javonda ekani ko'rinmasdi.
     */
    const tabs = codeOf(
      join(__dirname, '../../hooks/useUrlTabs.ts'),
    );
    expect(tabs).toContain(
      "['pool', 'assigned', 'in_van', 'en_route', 'delivered']",
    );
    expect(statusUtil).toContain('driver_delivery_in_van');
    // Yetkazishni boshlash tugmasi aynan shu bo'limda.
    expect(mobile).toMatch(/canStartDelivery =[\s\S]*?stage === "in_van"/);
  });

  it('badge «tasdiq kutilmoqda» deb yozadi', () => {
    const fn = statusUtil.slice(statusUtil.indexOf("if (stage === 'in_van')"));
    expect(fn).toContain('driver_pickup_pending_intake');
  });
});
