import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

/**
 * Drift-guard: QAYTGAN BUYUMNING TAQDIRI VA JOYI.
 *
 * Uch narsa birga ishlaydi:
 *  1. haydovchi «qaytardim» bosgach vazifa undan yo'qolmaydi — sex
 *     tasdiqlashini kutadi va u bekor qila oladi;
 *  2. qabulda odatiy taqdir buyum QAYERDAN chiqqaniga qarab taklif
 *     qilinadi (ombordan → omborga, qadoqlashdan → qayta yetkazishga);
 *  3. qayta yetkazishda javon QAYTA so'raladi — eski javon band bo'lishi
 *     mumkin va buyum u yerdan allaqachon olingan.
 */
describe('qaytgan buyum — oqim to‘liq', () => {
  const codeOf = (path: string) =>
    readFileSync(path, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');

  const driverWeb = codeOf(join(__dirname, 'DriverTaskCard.tsx'));
  const driverMobile = codeOf(
    join(__dirname, '../../../../mobile/src/features/tasks/DriverTaskCard.tsx'),
  );
  const intakeWeb = codeOf(join(__dirname, 'IntakeCards.tsx'));
  const intakeMobile = codeOf(
    join(__dirname, '../../../../mobile/app/intake.tsx'),
  );

  for (const [name, src] of [
    ['web', driverWeb],
    ['mobil', driverMobile],
  ] as const) {
    it(`${name}: tasdiqlanmagan qaytarish haydovchida turadi`, () => {
      expect(src).toContain('task.returnHandedAt');
      expect(src).toContain('awaitingReturnConfirm');
      expect(src).toContain('returnAwaitingConfirm');
    });

    it(`${name}: bekor qilish mumkin`, () => {
      expect(src).toContain('useUndoReturnHandover');
      expect(src).toContain('returnUndoAction');
    });
  }

  it('kutish holati XOM KALIT bilan chiqmaydi', () => {
    /*
     * Qaytarilgan buyurtmaning statusi `pending_intake` bo'ladi. Badge
     * kaliti aniq bo'lmasa `getDriverTaskStatusKey` xom statusni
     * qaytarar, kartada esa tarjimasiz «pending_intake» ko'rinardi.
     */
    const statusUtil = codeOf(
      join(__dirname, '../../modules/orders/utils/driver-task-status.ts'),
    );
    expect(statusUtil).toContain('isDriverReturnPendingIntake');
    expect(statusUtil).toContain('driver_delivery_pending_intake');
    expect(driverWeb).toContain('driver_delivery_pending_intake');
  });

  it('qabulda odatiy taqdir kelib chiqishga qarab', () => {
    expect(intakeWeb).toContain('hasWarehouseOrigin');
    expect(intakeWeb).toMatch(
      /cameFromWarehouse \? "storage" : "reschedule"/,
    );
    // Mobil ham web bilan bir xil default — aks holda operator har safar
    // qo'lda tanlashga majbur bo'lardi.
    expect(intakeMobile).toContain('hasWarehouseOrigin');
    expect(intakeMobile).toMatch(/setDisposition\(/);
    expect(intakeMobile).toContain('"storage"');
    expect(intakeMobile).toContain('"reschedule"');
  });

  for (const [name, src] of [
    ['web', intakeWeb],
    ['mobil', intakeMobile],
  ] as const) {
    it(`${name}: qayta yetkazishda javon so‘raladi`, () => {
      expect(src).toContain('previousRack');
      expect(src).toMatch(/rackNumber/);
      expect(src).toMatch(/PACKAGING_RACK|packaging_rack/);
    });
  }

  for (const [name, src] of [
    ['web', intakeWeb],
    ['mobil', intakeMobile],
  ] as const) {
    it(`${name}: omborga qo‘yishda OMBOR joyi so‘raladi`, () => {
      // Ilgari «Sexdagi joy» chiqardi — tanlov «Omborga qo'yish» bo'lsa-yu,
      // savol sex haqida bo'lardi.
      expect(src).toContain('previousWarehouse');
      expect(src).toMatch(/warehouseLocation/);
      expect(src).toMatch(
        /physicalLocationLabels\.warehouse_location/,
      );
    });
  }

  it('oldingi joy TAKLIF, majburiy tanlov emas', () => {
    // Ikkita katta tugma matn maydoniga o'xshab ketardi: uchta bir xil
    // quti turib, qaysinisi kiritish maydoni ekani bilinmasdi. Endi
    // oldingi joy tanlov oynasiga TAKLIF bo'lib beriladi
    // (`SlotPicker` uni belgilaydi, lekin majburlamaydi).
    expect(intakeWeb).toContain('suggestion={previousRack}');
    expect(intakeWeb).toContain('suggestion={previousWarehouse');
    expect(intakeWeb).not.toContain('rackChoice');
    expect(intakeWeb).not.toContain('whChoice');
  });

  it('qabul ro‘yxati oldingi javonni YUBORADI', () => {
    // Yuborilmasa taklif hech qachon ko'rinmaydi — ekranda aynan shu edi.
    const query = readFileSync(
      join(
        __dirname,
        '../../../../backend/src/modules/orders/order-query.service.ts',
      ),
      'utf8',
    );
    const intakeMap = query.slice(
      query.indexOf('intakeDisposition: order.intakeDisposition'),
    );
    // Keyingi metodgacha — belgi soni emas: yangi maydon qo'shilsa test yiqilardi.
    const end = intakeMap.search(/\n  \}\n/);
    expect(end).toBeGreaterThan(0);
    expect(intakeMap.slice(0, end)).toContain('rackNumber: item.rackNumber');
  });

  it('«Sexdagi joy» faqat qayta yuvishga qaytganda', () => {
    // Boshqa taqdirlarda buyum sexda qolmaydi.
    expect(intakeWeb).toContain(
      'const dispositionLocationVisible = locationVisible && disposition === "rewash";',
    );
  });

  it('omborga qo‘yishda oldingi joy taklif qilinadi', () => {
    const warehouse = codeOf(join(__dirname, 'WarehouseCards.tsx'));
    expect(warehouse).toContain('order.previousWarehouseLocation');
  });
});
