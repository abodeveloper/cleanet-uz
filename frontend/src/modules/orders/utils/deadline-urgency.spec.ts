import { describe, expect, it } from 'vitest';
import { resolveOrderDeadline } from './deadline-urgency';

describe('resolveOrderDeadline closed outcome', () => {
  const promisedAt = '2026-09-04T13:00:00.000Z'; // 18:00 Tashkent-ish

  it('hali tayyor emas — tayyor bo‘lish muddati o‘tgan', () => {
    const result = resolveOrderDeadline(
      { promisedAt, status: 'washing' },
      new Date('2026-09-06T10:00:00.000Z'),
    );
    expect(result.urgency).toBe('overdue');
    expect(result.closedOutcome).toBeNull();
    expect(result.source).toBe('promise');
  });

  /*
   * TAYYOR buyurtmada muddat bajarilgan: gilam omborda yoki javonda
   * mijozni kutmoqda. Ilgari bunday buyurtma har kuni «muddati o'tgan»
   * bo'lib chiqardi.
   */
  it('tayyor (omborda) — muddat yo‘q, kechikkan emas', () => {
    for (const order of [
      { promisedAt, status: 'in_storage' },
      { promisedAt, status: 'washing', readyAt: '2026-09-04T09:00:00.000Z' },
    ]) {
      const r = resolveOrderDeadline(order, new Date('2026-09-10T10:00:00.000Z'));
      expect(r.urgency).toBeNull();
      expect(r.source).toBeNull();
    }
  });

  it('tayyor + yetkazish rejasi — kechikish oraliq OXIRIDAN', () => {
    const order = {
      promisedAt,
      status: 'ready_for_delivery',
      readyAt: '2026-09-04T09:00:00.000Z',
      // «Kun davomida»: boshi yarim tun, oxiri 23:59 (Toshkent).
      deliveryScheduledAt: '2026-09-07T19:00:00.000Z',
      deliveryWindowEnd: '2026-09-08T18:59:00.000Z',
      deliveryWindowKind: 'day' as const,
    };
    const r = resolveOrderDeadline(order, new Date('2026-09-08T10:00:00.000Z'));
    expect(r.source).toBe('delivery');
    expect(r.urgency).toBe('today');
  });

  it('readyAt null — qayta yuvishga qaytgan, muddat yana sanaladi', () => {
    const r = resolveOrderDeadline(
      { promisedAt, status: 'packaged', readyAt: null },
      new Date('2026-09-06T10:00:00.000Z'),
    );
    expect(r.urgency).toBe('overdue');
    expect(r.source).toBe('promise');
  });

  it('yopilgan: TAYYOR bo‘lgan payt bilan, topshirish bilan emas', () => {
    const r = resolveOrderDeadline({
      promisedAt,
      status: 'completed',
      readyAt: '2026-09-04T09:00:00.000Z',
      // Mijoz shanba kuni olishni xohlagan — bu sexning kechikishi emas.
      deliveredAt: '2026-09-09T10:00:00.000Z',
    });
    expect(r.closedOutcome).toBe('on_time');
    expect(r.source).toBe('promise');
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

  it('muddat keyinga ko‘chirilgan — natija birinchisi bilan, ochiq buyurtmada yangisi bilan', () => {
    const moved = { promisedAt: '2026-09-07T13:00:00.000Z', originalPromisedAt: promisedAt };
    const closed = resolveOrderDeadline({ ...moved, status: 'completed', readyAt: '2026-09-06T09:00:00.000Z' });
    expect(closed.closedOutcome).toBe('late');
    const open = resolveOrderDeadline({ ...moved, status: 'washing', readyAt: null }, new Date('2026-09-06T09:00:00.000Z'));
    expect(open.urgency).toBe('upcoming');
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

  it('muddatsiz, faqat yetkazish rejasi bilan — yetkazilgan vaqt oraliq oxiri bilan', () => {
    const base = {
      deliveryScheduledAt: '2026-09-04T09:00:00.000Z',
      deliveryWindowEnd: '2026-09-04T12:00:00.000Z',
      deliveryWindowKind: 'range' as const,
      status: 'completed',
    };
    expect(
      resolveOrderDeadline({ ...base, deliveredAt: '2026-09-04T11:00:00.000Z' }).closedOutcome,
    ).toBe('on_time');
    const late = resolveOrderDeadline({ ...base, deliveredAt: '2026-09-04T12:30:00.000Z' });
    expect(late.closedOutcome).toBe('late');
    expect(late.source).toBe('delivery');
  });
});
