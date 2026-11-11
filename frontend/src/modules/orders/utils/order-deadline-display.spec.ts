import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { resolveDeadlineDisplayLines } from './order-deadline-display';

describe('resolveDeadlineDisplayLines', () => {
  it('joyida yuvish — faqat tashrif', () => {
    expect(
      resolveDeadlineDisplayLines({
        fulfillmentMode: 'on_site',
        promisedAt: '2026-09-12T10:00:00.000Z',
        deliveryScheduledAt: '2026-09-11T05:00:00.000Z',
      }),
    ).toEqual([{ kind: 'visit', at: '2026-09-12T10:00:00.000Z' }]);
  });

  it('sex — yetkazish va va’dani alohida, yetkazish tepada', () => {
    expect(
      resolveDeadlineDisplayLines({
        fulfillmentMode: 'workshop',
        promisedAt: '2026-09-14T13:00:00.000Z',
        deliveryScheduledAt: '2026-09-12T21:27:00.000Z',
      }),
    ).toEqual([
      { kind: 'delivery', at: '2026-09-12T21:27:00.000Z' },
      { kind: 'promise', at: '2026-09-14T13:00:00.000Z' },
    ]);
  });

  it('sex — faqat va’da bo‘lsa ham yorliqli qator', () => {
    expect(
      resolveDeadlineDisplayLines({
        promisedAt: '2026-09-14T13:00:00.000Z',
      }),
    ).toEqual([{ kind: 'promise', at: '2026-09-14T13:00:00.000Z' }]);
  });

  it('yopilgan — haqiqiy yetkazish vaqti, reja emas', () => {
    expect(
      resolveDeadlineDisplayLines({
        status: 'completed',
        promisedAt: '2026-09-14T13:00:00.000Z',
        deliveryScheduledAt: '2026-09-14T15:50:00.000Z',
        deliveredAt: '2026-09-13T10:20:00.000Z',
      }),
    ).toEqual([
      { kind: 'delivered', at: '2026-09-13T10:20:00.000Z' },
      { kind: 'promise', at: '2026-09-14T13:00:00.000Z' },
    ]);
  });

  it('yopilgan — deliveredAt yo‘q bo‘lsa completedAt', () => {
    expect(
      resolveDeadlineDisplayLines({
        status: 'completed',
        completedAt: '2026-09-13T11:00:00.000Z',
        deliveryScheduledAt: '2026-09-14T15:50:00.000Z',
      }),
    ).toEqual([{ kind: 'delivered', at: '2026-09-13T11:00:00.000Z' }]);
  });

  it('bo‘sh buyurtma — bo‘sh ro‘yxat', () => {
    expect(resolveDeadlineDisplayLines({})).toEqual([]);
  });
});

describe('muddat ko‘rsatish — ro‘yxat chalkashmasin', () => {
  const SRC = join(__dirname, '../../..');

  it('jadval effectiveDeadline ni yolg‘iz sana qilib chizmasin', () => {
    // Bitta sana aralashtirib qo‘yilsa yana «02:27 = va’da» chalkashligi.
    const page = readFileSync(join(SRC, 'pages/OrdersPage.tsx'), 'utf8');
    expect(page).toContain('OrderDeadlineCell');
    expect(page).not.toMatch(
      /effectiveDeadline\(\s*order\.deliveryScheduledAt/,
    );
  });

  it('web va mobil bir xil yechimni ishlatsin', () => {
    const web = readFileSync(
      join(SRC, 'components/orders/OrderDeadlineCell.tsx'),
      'utf8',
    );
    const mobile = readFileSync(
      join(SRC, '../../mobile/src/features/orders/OrderCard.tsx'),
      'utf8',
    );
    expect(web).toContain('resolveDeadlineDisplayLines');
    expect(mobile).toContain('resolveDeadlineDisplayLines');
  });

  it('tayyor ochiq buyurtma — «Tayyor bo‘ldi» qatori, muddat iz bo‘lib keyin', () => {
    const lines = resolveDeadlineDisplayLines({
      fulfillmentMode: 'workshop',
      status: 'in_storage',
      promisedAt: '2026-09-04T13:00:00.000Z',
      readyAt: '2026-09-03T09:00:00.000Z',
    });
    expect(lines.map((l) => l.kind)).toEqual(['ready', 'promise']);
  });
});
