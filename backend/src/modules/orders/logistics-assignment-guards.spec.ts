import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Drift-guard: logistika tahlilida topilgan to'rt teshik qaytib ochilmasin.
 *
 * 1. Haydovchi tayinlashda id tekshirilmasdi — buyurtma yuvuvchiga,
 *    bloklangan xodimga yoki boshqa korxona odamiga yozilib qolardi.
 * 2. Navbatdagi buyurtmada «Yo'ldaman» egallashni chetlab o'tardi (atomar,
 *    davomat, ish haqi rejasi, «mijoz o'zi olib keladi»).
 * 3. Yopilishda qarz `jami − to'langan` bilan hisoblanardi — kechish bilan
 *    to'liq yopilgan buyurtma mijozga «qarz qoldi» bo'lib ketardi.
 * 4. Istalgan haydovchi istalgan buyurtma/mijoz nuqtasini ko'chira olardi —
 *    tashrif tekshiruvi esa aynan shu nuqta bilan solishtiriladi.
 */
const read = (...p: string[]) => readFileSync(join(__dirname, ...p), 'utf8');

const between = (src: string, from: string, to: string) => {
  const a = src.indexOf(from);
  const b = src.indexOf(to, a + from.length);
  if (a < 0 || b < 0) throw new Error(`${from} … ${to} topilmadi`);
  return src.slice(a, b);
};

describe('logistika — tayinlash va dalil himoyasi', () => {
  const support = read('order-support.service.ts');
  const intake = read('order-intake.service.ts');
  const delivery = read('order-delivery.service.ts');

  it('tayinlanayotgan odam — shu korxonaning faol haydovchisi', () => {
    const fn = between(
      support,
      'async assertAssignableDriver(',
      'async findUserSummary(',
    );
    expect(fn).toContain('companyId');
    expect(fn).toContain('role: UserRole.DRIVER');
    expect(fn).toContain('isActive: true');

    expect(
      between(intake, 'async assignDriver(', 'async updateIntakeLocation('),
    ).toContain('this.support.assertAssignableDriver(dto.driverId)');
    expect(
      between(delivery, 'async assignDeliveryDriver(', 'async requestStorage('),
    ).toContain('this.support.assertAssignableDriver(dto.deliveryDriverId)');
  });

  it('«Yo‘ldaman» navbatdagi buyurtmani egallash qoidalaridan o‘tkazadi', () => {
    const fn = between(intake, 'async confirmEnRoute(', 'async releaseClaim(');
    expect(fn).toContain('this.claimPickup(orderId, user)');
    // Atomar o'tish: faqat kutilayotgan va AYNAN shu haydovchiniki.
    expect(fn).toContain('driverId: user.userId');
    expect(fn).toContain('status: OrderLifecycleStatus.PENDING');
    expect(fn).not.toMatch(/order\.driverId\s*=\s*user\.userId/);
  });

  it('«mijoz o‘zi olib keladi/oladi» buyurtmada haydovchi amali yo‘q', () => {
    const fn = between(
      support,
      'async getOrderForDriverAction(',
      'async assertCustomerMapPin(',
    );
    expect(fn).toContain('OrderLogisticsMode.CUSTOMER');
  });

  it('yopilishdagi qarz to‘lov moduli qoidasi bilan (kechish ayiriladi)', () => {
    expect(delivery).toContain('orderRemainingBalance(');
    expect(delivery).toContain('sumPendingForOrder(');
    expect(delivery).not.toMatch(
      /Number\(order\.totalAmount\)\s*-\s*Number\(order\.paidAmount\)/,
    );
  });

  it('maydon xodimi faqat o‘ziga tayinlangan buyurtma nuqtasini qo‘yadi', () => {
    const fn = between(
      support,
      'async updateServiceLocation(',
      'async recalculateOrderTotal(',
    );
    expect(fn).toContain('order.deliveryDriverId === user.userId');
    expect(fn).toContain('order.onSiteWasherId === user.userId');
    expect(fn).toContain('ForbiddenException');
    // Eski nuqta jurnalda qoladi.
    expect(fn).toContain('previousLat');
  });

  it('haydovchi mijoz kartasi nuqtasini faqat o‘z ochiq buyurtmasida', () => {
    const controller = read('..', 'customers', 'customers.controller.ts');
    const service = read('..', 'customers', 'customers.service.ts');
    expect(
      between(controller, "@Patch(':id/location')", "@Patch(':id/active')"),
    ).toContain('assertDriverCanPin(id, user.userId)');
    const fn = between(
      service,
      'async assertDriverCanPin(',
      'async updateLocation(',
    );
    expect(fn).toContain('o.deliveryDriverId = :driverId');
    expect(fn).toContain('OrderLifecycleStatus.COMPLETED');
  });

  it('mashinadagi gilamni boshqa haydovchiga berib bo‘lmaydi', () => {
    const fn = between(
      delivery,
      'async assignDeliveryDriver(',
      'async requestStorage(',
    );
    expect(fn).toMatch(
      /driverChanges &&\s*\(order\.workshopReleasedAt \|\| order\.workshopDispatchDriverAt\)/,
    );
    // Oldingi haydovchining reys o'rni yangisiga o'tmaydi.
    expect(fn).toContain('order.deliveryStopRank = null');
  });

  it('qaytgan buyumning reys o‘rni tozalanadi', () => {
    const util = read('..', '..', 'common', 'utils', 'order-storage.util.ts');
    expect(
      between(util, 'export function clearedOutboundDispatchFields(', '\n}'),
    ).toContain('deliveryStopRank: null');
  });

  it('dual topshirish va uni bekor qilish qator qulfi ostida', () => {
    const workshop = read('order-workshop.service.ts');
    for (const [from, to] of [
      ['async releaseWorkshop(', 'private async releaseWorkshopLocked('],
      [
        'async undoWorkshopDispatch(',
        'private async undoWorkshopDispatchLocked(',
      ],
    ]) {
      expect(between(workshop, from, to)).toContain('FOR UPDATE');
    }
  });

  it('aniq joyni haydovchi belgilaydi: taxminiy nuqtani tuzata oladi, kimligi yoziladi', () => {
    const fn = between(
      support,
      'async updateServiceLocation(',
      'async recalculateOrderTotal(',
    );
    // Faqat o'ziga tayinlangan ochiq buyurtma.
    expect(fn).toContain("throw new ForbiddenException('Bu buyurtma sizga tayinlanmagan')");
    expect(fn).not.toContain('Xaritada nuqta allaqachon bor');
    expect(fn).toContain('if (isField) order.servicePinUnverifiedById = user.userId');
    const customers = read('..', 'customers', 'customers.service.ts');
    expect(
      between(customers, 'async assertDriverCanPin(', 'async updateLocation('),
    ).toContain('Bu mijozda sizga tayinlangan ochiq buyurtma yo‘q');
    expect(customers).toContain(
      'if (opts.unverified) customer.locationUnverifiedById = actorUserId ?? null',
    );
  });

  it('haydovchi SHU buyurtmada qo‘ygan nuqta va ofis taxmini tashrif dalili emas', () => {
    const visit = read('..', 'driver-tracking', 'order-visit.service.ts');
    expect(visit).toContain("proofPinSql('o.service_pin_source', ORDER_PIN_SELF)");
    expect(visit).toContain("proofPinSql('c.location_source', CARD_PIN_SELF)");
    expect(visit).toContain('AND lu.created_at >= o.created_at');
    expect(visit).not.toContain('COALESCE(o.service_location_lat');
    const rule = read('..', '..', 'common', 'utils', 'pin-source.util.ts');
    expect(rule).toContain("NOT IN ('search', 'map')");
  });

  it('«Yo‘lda» buyurtma boshqa haydovchiga berilsa — u o‘zi «Yo‘ldaman» bosadi', () => {
    const fn = between(intake, 'async assignDriver(', 'async updateIntakeLocation(');
    expect(fn).toMatch(/IN_TRANSIT &&\s*order\.driverId !== previousDriverId/);
    expect(fn).toContain('order.pickupEnRouteAt = null');
  });
});
