import {
  lapsedForStage,
  agoText,
  judgeLapsedCustomers,
  judgeServiceTrends,
  lapsedByRhythm,
  rhythmText,
} from './customer-health-rules';

const now = new Date('2026-10-27T09:00:00Z');
const ago = (days: number) =>
  new Date(now.getTime() - days * 86_400_000).toISOString();

describe('mijoz ritmi', () => {
  it('yilda ikki marta keladigan mijoz 90 kun kelmasa — normal', () => {
    const r = lapsedByRhythm(
      [
        {
          id: '1',
          name: 'A',
          orderDates: [ago(450), ago(270), ago(90)],
          spent: 900000,
        },
      ],
      now,
    );
    expect(r).toEqual([]);
  });

  it('har 2 oyda keladigan mijoz 5 oy kelmasa — kechikkan', () => {
    const r = lapsedByRhythm(
      [
        {
          id: '1',
          name: 'Sardor Rahimov',
          orderDates: [ago(270), ago(210), ago(150)],
          spent: 2_400_000,
        },
      ],
      now,
    );
    expect(r).toEqual([
      expect.objectContaining({
        name: 'Sardor Rahimov',
        typicalGapDays: 60,
        silentDays: 150,
      }),
    ]);
  });

  it('2 ta buyurtma — ritm yo‘q, hukm yo‘q', () => {
    expect(
      lapsedByRhythm(
        [{ id: '1', name: 'A', orderDates: [ago(400), ago(300)], spent: 1 }],
        now,
      ),
    ).toEqual([]);
  });

  it('juda uzoq (1,5 yildan ortiq) kelmagan — ro‘yxatga kirmaydi', () => {
    expect(
      lapsedByRhythm(
        [
          {
            id: '1',
            name: 'A',
            orderDates: [ago(900), ago(800), ago(700)],
            spent: 1,
          },
        ],
        now,
      ),
    ).toEqual([]);
  });

  it('matn — odam tilida', () => {
    expect(rhythmText(60)).toBe('har 2 oyda');
    expect(rhythmText(21)).toBe('har 3 haftada');
    expect(agoText(150)).toBe('5 oy');
  });

  it('topilma — kim, odatda qachon, qachondan beri, qancha', () => {
    const f = judgeLapsedCustomers(
      [
        {
          id: '1',
          name: 'Sardor Rahimov',
          orders: 3,
          spent: 2_400_000,
          typicalGapDays: 60,
          silentDays: 150,
        },
      ],
      12,
    )!;
    expect(f.title).toBe(
      'Doimiy mijoz Sardor Rahimov odatdagi vaqtida qaytmadi',
    );
    expect(f.facts[0]).toBe(
      "Sardor Rahimov — odatda har 2 oyda kelardi, oxirgi buyurtma 5 oy oldin; jami 2 400 000 so'm",
    );
    expect(f.severity).toBe('info');
  });
});

describe('xizmatlar', () => {
  const known = (lastYearPct: number, thisYearPct: number) => ({
    known: true as const,
    lastYearPct,
    thisYearPct,
    adjustedPct: thisYearPct - lastYearPct,
  });

  it('mavsumiy kamayish (o‘tgan yil ham) — jim', () => {
    expect(
      judgeServiceTrends([
        { name: 'Ko‘rpa', cur: 4, prev: 20, season: known(-75, -80) },
      ]),
    ).toBeNull();
  });

  it('o‘tgan yildan farqli keskin kamayish — sababi bilan', () => {
    const f = judgeServiceTrends([
      { name: 'Divan yuvish', cur: 4, prev: 20, season: known(0, -80) },
    ])!;
    expect(f.title).toBe('«Divan yuvish» buyurtmalari 80% kamaydi');
    expect(f.severity).toBe('critical');
  });

  it('tarix yo‘q — «jiddiy» emas, mavsum ehtimoli aytiladi', () => {
    const f = judgeServiceTrends([
      { name: 'Gilam', cur: 4, prev: 20, season: { known: false } },
    ])!;
    expect(f.severity).toBe('warning');
    expect(f.facts[0]).toContain('mavsumiy pasayish bo‘lishi mumkin');
  });

  it('kichik xizmat (8 tadan kam) — shovqin emas', () => {
    expect(
      judgeServiceTrends([
        { name: 'X', cur: 0, prev: 5, season: { known: false } },
      ]),
    ).toBeNull();
  });
});

describe('lapsedForStage — «Mijozlar → Yo‘qotilgan» bilan bitta qoida', () => {
  const now = new Date('2026-11-20T10:00:00Z');
  const ago = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();

  it('ritmidan kechikkan va 1,5 yildan ko‘p jim doimiy mijoz — ikkalasi ham', () => {
    const list = lapsedForStage(
      [
        { id: 'a', name: 'A', orderDates: [ago(400), ago(310), ago(220)], spent: 900 },
        { id: 'b', name: 'B', orderDates: [ago(800), ago(700), ago(600)], spent: 500 },
        { id: 'c', name: 'C', orderDates: [ago(60), ago(30), ago(5)], spent: 100 },
      ],
      now,
    );
    expect(list.map((c) => c.id)).toEqual(['a', 'b']);
    const b = list.find((c) => c.id === 'b')!;
    expect(b.typicalGapDays).toBe(100);
    expect(b.silentDays).toBe(600);
  });
});
