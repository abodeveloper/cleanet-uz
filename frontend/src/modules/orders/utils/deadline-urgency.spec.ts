import { describe, expect, it } from 'vitest';
import { resolveOrderDeadline } from './deadline-urgency';

describe('resolveOrderDeadline closed outcome', () => {
  const promisedAt = '2026-09-04T13:00:00.000Z'; // 18:00 Tashkent-ish

  it('open overdue still shows urgency, not closed outcome', () => {
    const result = resolveOrderDeadline(
      { promisedAt, status: 'ready_for_delivery' },
      new Date('2026-09-06T10:00:00.000Z'),
    );
    expect(result.urgency).toBe('overdue');
    expect(result.closedOutcome).toBeNull();
    expect(result.source).toBe('promise');
  });

  it('completed on time vs promise', () => {
    const result = resolveOrderDeadline({
      promisedAt,
      status: 'completed',
      deliveredAt: '2026-09-04T12:00:00.000Z',
    });
    expect(result.closedOutcome).toBe('on_time');
    expect(result.urgency).toBeNull();
    expect(result.source).toBe('promise');
  });

  it('completed late vs promise', () => {
    const result = resolveOrderDeadline({
      promisedAt,
      status: 'completed',
      deliveredAt: '2026-09-05T10:00:00.000Z',
    });
    expect(result.closedOutcome).toBe('late');
    expect(result.source).toBe('promise');
  });

  /*
   * JOYIDA YUVISH: `promisedAt` — mijozga berilgan topshirish muddati emas,
   * TASHRIF vaqti. Ekranda 7 kun davom etayotgan ishda «Topshirish muddati
   * o'tgan» chiqib qolgan edi: tashrif vaqti tabiiy ravishda o'tmishda,
   * chunki yuvuvchi allaqachon kelgan.
   */
  describe('joyida yuvish — tashrif vaqti', () => {
    const visit = '2026-09-04T13:00:00.000Z';
    const onSite = { fulfillmentMode: 'on_site' as const, promisedAt: visit };

    it('yuvuvchi hali kelmagan — «tashrif vaqti o‘tgan»', () => {
      const r = resolveOrderDeadline(
        { ...onSite, status: 'pending' },
        new Date('2026-09-06T10:00:00.000Z'),
      );
      expect(r.urgency).toBe('overdue');
      expect(r.source).toBe('visit');
    });

    it('yuvuvchi YETIB KELGAN — muddat belgisi umuman yo‘q', () => {
      const r = resolveOrderDeadline(
        {
          ...onSite,
          status: 'washing',
          pickedUpAt: '2026-09-04T13:30:00.000Z',
        },
        new Date('2026-09-11T10:00:00.000Z'),
      );
      expect(r.urgency).toBeNull();
      expect(r.source).toBeNull();
      expect(r.closedOutcome).toBeNull();
    });

    it('yakunlangan ishda «kechikib topshirildi» chiqmaydi', () => {
      // Tashrif BOSHLANISHI bilan ish TUGASHINI solishtirish har doim
      // «kechikdi» berardi — yuvish soatlab davom etadi.
      const r = resolveOrderDeadline({
        ...onSite,
        status: 'completed',
        pickedUpAt: '2026-09-04T13:30:00.000Z',
        completedAt: '2026-09-04T17:00:00.000Z',
      });
      expect(r.closedOutcome).toBeNull();
      expect(r.urgency).toBeNull();
    });

    it('bekor qilingan tashrif eslatib turmaydi', () => {
      const r = resolveOrderDeadline(
        { ...onSite, status: 'cancelled' },
        new Date('2026-09-06T10:00:00.000Z'),
      );
      expect(r.urgency).toBeNull();
    });

    it('tashrif belgilanmagan bo‘lsa signal yo‘q', () => {
      const r = resolveOrderDeadline(
        { fulfillmentMode: 'on_site', status: 'pending' },
        new Date('2026-09-06T10:00:00.000Z'),
      );
      expect(r.urgency).toBeNull();
      expect(r.source).toBeNull();
    });
  });

  it('prefers earlier delivery schedule for source', () => {
    const result = resolveOrderDeadline({
      promisedAt: '2026-09-10T13:00:00.000Z',
      deliveryScheduledAt: '2026-09-03T12:22:00.000Z',
      status: 'completed',
      deliveredAt: '2026-09-04T10:00:00.000Z',
    });
    expect(result.source).toBe('delivery');
    expect(result.closedOutcome).toBe('late');
  });
});
