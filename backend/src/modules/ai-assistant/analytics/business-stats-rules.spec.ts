import {
  emptyDay,
  enumerateDays,
  mergeDays,
  shiftDay,
  summarizePeriod,
} from './business-stats-rules';

describe('kunlik ko‘rsatkichlar → davr xulosasi', () => {
  it('kunlarni sanaydi (ikki chet ham kiradi, oy chegarasidan o‘tadi)', () => {
    expect(enumerateDays('2026-10-30', '2026-11-02')).toEqual([
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
      '2026-11-02',
    ]);
    expect(shiftDay('2026-11-01', -1)).toBe('2026-10-31');
  });

  it('so‘rov natijalarini birlashtiradi, bo‘sh kun — nol', () => {
    const rows = mergeDays(
      ['2026-10-01', '2026-10-02'],
      [
        [{ day: '2026-10-01', revenue: 100 }],
        [{ day: '2026-10-01', ordersCreated: 3 }],
        [{ day: '2099-01-01', revenue: 999 }],
      ],
    );
    expect(rows[0]).toMatchObject({ revenue: 100, ordersCreated: 3 });
    expect(rows[1]).toEqual(emptyDay('2026-10-02'));
  });

  it('nisbat — yig‘indidan, kun nisbatlarining o‘rtachasidan emas', () => {
    const s = summarizePeriod([
      { ...emptyDay('a'), promisedCompleted: 1, onTimeCompleted: 1 },
      { ...emptyDay('b'), promisedCompleted: 9, onTimeCompleted: 0 },
    ]);
    // (1 + 0) / (1 + 9) = 10%, kun foizlari o‘rtachasi 50% bo‘lardi.
    expect(s.onTimePct).toBe(10);
  });

  it('kichik namunada foiz hukm qilinmaydi', () => {
    const s = summarizePeriod([
      {
        ...emptyDay('a'),
        promisedCompleted: 1,
        onTimeCompleted: 1,
        itemsWashed: 3,
        rewashItems: 3,
        leadCount: 2,
        leadHoursSum: 10,
      },
    ]);
    expect(s.onTimePct).toBeNull();
    expect(s.rewashPct).toBeNull();
    expect(s.leadHoursAvg).toBeNull();
  });

  it('o‘rtacha chek va bajarilish vaqti', () => {
    const s = summarizePeriod([
      {
        ...emptyDay('a'),
        ordersCompleted: 4,
        completedAmount: 1_000_000,
        leadCount: 5,
        leadHoursSum: 360,
      },
    ]);
    expect(s.avgCheck).toBe(250_000);
    expect(s.leadHoursAvg).toBe(72);
  });

  it('qaytgan mijozlar ulushi bekor qilinganisiz sanaladi', () => {
    const s = summarizePeriod([
      {
        ...emptyDay('a'),
        ordersCreated: 20,
        ordersCancelled: 4,
        ordersReturning: 12,
      },
    ]);
    expect(s.returningPct).toBe(75);
    expect(s.cancelPct).toBe(20);
  });
});
