import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Drift-guard: yetkazish ochiq navbatidan ATOMAR egallash.
 *
 * Olib kelishda `claim` bor edi, yetkazishda yo‘q — pool’dagi kartada
 * «Sexdan olish» chiqardi, lekin backend faqat tayinlangan haydovchiga
 * ruxsat berardi. Endi claim → assigned → dual topshirish.
 */
describe('yetkazish — ochiq navbatdan egallash', () => {
  const delivery = readFileSync(
    join(__dirname, 'order-delivery.service.ts'),
    'utf8',
  );
  const controller = readFileSync(
    join(__dirname, 'orders.controller.ts'),
    'utf8',
  );
  const workshop = readFileSync(
    join(__dirname, 'order-workshop.service.ts'),
    'utf8',
  );

  const claimFn = delivery.slice(
    delivery.indexOf('async claimDelivery('),
    delivery.indexOf('async releaseDeliveryClaim('),
  );
  const releaseFn = delivery.slice(
    delivery.indexOf('async releaseDeliveryClaim('),
    delivery.indexOf('async startDelivery('),
  );

  it('atomar yangilash — deliveryDriverId IS NULL', () => {
    expect(claimFn).toContain('deliveryDriverId: IsNull()');
    expect(claimFn).toContain('deliveryDriverId: user.userId');
    expect(claimFn).toContain('deliveryDriverAssignedAt');
  });

  it('davomat va ish haqi tayyorligi tekshiriladi', () => {
    expect(claimFn).toContain('this.attendance.assertCanStartWork(');
    expect(claimFn).toContain('this.payReadiness.assertCanWork(');
  });

  it('bekor qilish — sexdan olinmaguncha va dual boshlanmaguncha', () => {
    expect(releaseFn).toContain('workshopReleasedAt');
    expect(releaseFn).toContain('workshopDispatchStaffAt');
    expect(releaseFn).toContain('workshopDispatchDriverAt');
  });

  it('controller endpointlari bor', () => {
    expect(controller).toContain("Post(':id/claim-delivery')");
    expect(controller).toContain("Post(':id/release-delivery-claim')");
  });

  it('sexdan berish faqat tayinlangan haydovchiga', () => {
    // Pool’dan to‘g‘ridan-to‘g‘ri dual bosib bo‘lmasin.
    expect(workshop).toContain(
      'order.deliveryDriverId === user.userId',
    );
  });
});
