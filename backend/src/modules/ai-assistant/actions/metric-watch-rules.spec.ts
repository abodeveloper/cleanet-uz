import {
  firstWatchDay,
  judgeMetric,
  parseCheckMinute,
  parseMetricWatch,
  parseThreshold,
  tashkentMinute,
} from './metric-watch-rules';

describe('ko‘rsatkich kuzatuvi qoidalari', () => {
  it('chegara xodim so‘zidan: mln, ming, bo‘shliqli raqam, ta', () => {
    expect(parseThreshold('tushum 1 mln dan kam')).toBe(1_000_000);
    expect(parseThreshold('tushum 1,5 mln dan kam')).toBe(1_500_000);
    expect(parseThreshold('chiqim 500 mingdan oshsa')).toBe(500_000);
    expect(parseThreshold('tushum 1 000 000 dan kam')).toBe(1_000_000);
    expect(parseThreshold('выручка меньше 2 млн')).toBe(2_000_000);
    expect(parseThreshold('20 tadan kam buyurtma')).toBe(20);
    expect(parseThreshold('tushum kam bo‘lsa')).toBeNull();
  });

  it('soat chegaraga olinmaydi', () => {
    expect(parseThreshold('soat 18 da tushum 1 mln dan kam')).toBe(1_000_000);
    expect(parseThreshold('18:00 da buyurtmalar 20 tadan kam')).toBe(20);
    expect(parseThreshold('18 gacha buyurtma 15 tadan kam')).toBe(15);
  });

  it('tekshiruv soati', () => {
    expect(parseCheckMinute('18:30 da')).toBe(18 * 60 + 30);
    expect(parseCheckMinute('soat 18 da')).toBe(18 * 60);
    expect(parseCheckMinute('18 gacha')).toBe(18 * 60);
    expect(parseCheckMinute('20 tadan kam')).toBeNull();
    expect(parseCheckMinute('1 mln dan kam')).toBeNull();
  });

  it('so‘rovni taniydi: ko‘rsatkich, yo‘nalish, har kuni', () => {
    expect(parseMetricWatch('bugungi tushum 1 mln dan kam bo‘lsa ayt')).toEqual(
      {
        metric: 'revenue',
        direction: 'below',
        threshold: 1_000_000,
        checkMinute: null,
        daily: false,
      },
    );
    expect(
      parseMetricWatch('har kuni chiqim 500 mingdan oshsa xabar ber'),
    ).toMatchObject({
      metric: 'expenses',
      direction: 'above',
      daily: true,
    });
    expect(
      parseMetricWatch('yangi mijozlar 3 tadan kam bo‘lsa ayt')?.metric,
    ).toBe('new_customers');
    expect(
      parseMetricWatch('bekor qilingan buyurtmalar 5 tadan oshsa ayt')?.metric,
    ).toBe('orders_cancelled');
    expect(parseMetricWatch('tushum 1 mln oshmasa ayt')?.direction).toBe(
      'below',
    );
  });

  it('boshqa so‘rovlar ko‘rsatkich kuzatuvi emas', () => {
    expect(parseMetricWatch('bugungi tushum qancha?')).toBeNull();
    expect(parseMetricWatch('Bekzodga ayt, #15 ni olib kelsin')).toBeNull();
    expect(
      parseMetricWatch('soat 15:00 da Sardorga qo‘ng‘iroqni eslat'),
    ).toBeNull();
  });

  it('«kam» bitta soatda, «oshsa» kun davomida', () => {
    const below = {
      direction: 'below' as const,
      threshold: 100,
      checkMinute: 1200,
    };
    expect(judgeMetric(below, 10, 1100)).toBe('wait');
    expect(judgeMetric(below, 10, 1200)).toBe('fire');
    expect(judgeMetric(below, 150, 1205)).toBe('quiet');
    const above = {
      direction: 'above' as const,
      threshold: 100,
      checkMinute: null,
    };
    expect(judgeMetric(above, 100, 600)).toBe('wait');
    expect(judgeMetric(above, 101, 600)).toBe('fire');
  });

  it('tekshiruv soati o‘tgan bo‘lsa birinchi kun — ertaga', () => {
    expect(firstWatchDay('2026-11-14', 'below', 1200, 1250)).toBe('2026-11-15');
    expect(firstWatchDay('2026-11-14', 'below', 1200, 900)).toBe('2026-11-14');
    expect(firstWatchDay('2026-11-14', 'above', null, 1300)).toBe('2026-11-14');
  });

  it('Toshkent daqiqasi (UTC+5)', () => {
    expect(tashkentMinute(new Date('2026-11-14T15:00:00Z'))).toBe(20 * 60);
    expect(tashkentMinute(new Date('2026-11-14T20:30:00Z'))).toBe(90);
  });
});

describe('og‘zaki chegara', () => {
  it.each([
    ['tushum bir milliondan oshsa ayting', 1_000_000],
    ['bugungi tushum 2 milliondan oshganda xabar ber', 2_000_000],
    ['tushum o‘n millionga yetsa aytgin', 10_000_000],
  ])('%s', (said, threshold) =>
    expect(parseMetricWatch(said)).toMatchObject({
      metric: 'revenue',
      direction: 'above',
      threshold,
    }),
  );
});
