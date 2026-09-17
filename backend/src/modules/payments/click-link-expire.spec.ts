import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Qaysi PENDING Click yopiladi — sof qaror (scheduler shu qoidalarni takrorlaydi).
 */
function shouldExpireClickLink(input: {
  ageMs: number;
  ttlMinutes: number;
  externalPrepareId: string | null;
}): 'expire' | 'unresolved' | 'skip' {
  if (input.ttlMinutes <= 0) return 'skip';
  if (input.ageMs < input.ttlMinutes * 60_000) return 'skip';
  if (input.externalPrepareId != null) return 'unresolved';
  return 'expire';
}

describe('Click havola avto-yopish', () => {
  it('TTL o‘tgan Prepare-siz — yopiladi', () => {
    expect(
      shouldExpireClickLink({
        ageMs: 90 * 60_000,
        ttlMinutes: 60,
        externalPrepareId: null,
      }),
    ).toBe('expire');
  });

  it('Prepare bor — unresolved (pul olingan bo‘lishi mumkin)', () => {
    expect(
      shouldExpireClickLink({
        ageMs: 90 * 60_000,
        ttlMinutes: 60,
        externalPrepareId: '210000001',
      }),
    ).toBe('unresolved');
  });

  it('TTL 0 — o‘chirilgan', () => {
    expect(
      shouldExpireClickLink({
        ageMs: 90 * 60_000,
        ttlMinutes: 0,
        externalPrepareId: null,
      }),
    ).toBe('skip');
  });

  it('TTL hali o‘tmagan', () => {
    expect(
      shouldExpireClickLink({
        ageMs: 10 * 60_000,
        ttlMinutes: 60,
        externalPrepareId: null,
      }),
    ).toBe('skip');
  });

  it('servis va scheduler bog‘langan', () => {
    const root = join(__dirname);
    const service = readFileSync(join(root, 'payments.service.ts'), 'utf8');
    const scheduler = readFileSync(
      join(root, 'payment-scheduler.service.ts'),
      'utf8',
    );
    const mod = readFileSync(join(root, 'payments.module.ts'), 'utf8');

    expect(service).toContain('expireStaleClickPayments');
    expect(service).toContain('CLICK_LINK_MINUTES');
    expect(service).toContain('expired: true');
    expect(service).toContain('reconcileStalePreparedClickPayments');
    expect(scheduler).toContain('EVERY_10_MINUTES');
    expect(scheduler).toContain('expireStaleClickPayments');
    expect(scheduler).toContain('reconcilePreparedClick');
    expect(mod).toContain('PaymentSchedulerService');
  });

  it('yakuniy Click (ORDER) havolasini ham bekor qilish mumkin', () => {
    // Ilgari cancelAdvance faqat ADVANCE ni qabul qilardi — yetkazishda
    // ochilgan havolani o‘chirish «Bu to‘lov avans emas» deb yiqilardi.
    const service = readFileSync(
      join(__dirname, 'payments.service.ts'),
      'utf8',
    );
    const loadFn = service.slice(
      service.indexOf('private async loadEditableAdvance'),
      service.indexOf('async updateAdvance('),
    );
    expect(loadFn).toContain('PaymentType.ORDER');
    expect(loadFn).toContain('allowOnlineCancel');
    expect(loadFn).toMatch(/cancelOnlineOrder|isOnlineOrder/);

    const cancelFn = service.slice(
      service.indexOf('async cancelAdvance('),
      service.indexOf('private async sumCollectedPaymentAmounts'),
    );
    expect(cancelFn).toContain('payment.type === PaymentType.ADVANCE');
    expect(cancelFn).not.toMatch(/advance:\s*true/);
  });

  it('qarzga yopishda Prepare-siz yakuniy Click havolasi yopiladi', () => {
    // Aks holda: qarz + ishlaydigan havola — mijoz to‘lasa chalkashlik.
    const service = readFileSync(
      join(__dirname, 'payments.service.ts'),
      'utf8',
    );
    expect(service).toContain('cancelUnpreparedOnlineOrderClicks');
    expect(service).toContain('closedAsDebt: true');
    // Prepare bor — tegilmasin (mijoz Click’da to‘layotgan bo‘lishi mumkin).
    const helper = service.slice(
      service.indexOf('cancelUnpreparedOnlineOrderClicks'),
      service.indexOf('async confirmClickPayment'),
    );
    expect(helper).toContain('externalPrepareId != null');
    expect(helper).toContain('PaymentType.ORDER');
  });
});
