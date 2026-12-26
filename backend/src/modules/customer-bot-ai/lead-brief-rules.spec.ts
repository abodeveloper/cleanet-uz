import {
  agreedDay,
  briefPatch,
  briefPrompt,
  briefWorthIt,
  dayOf,
  judgeBrief,
  timeOf,
  withRealDay,
  type BriefRow,
} from './lead-brief-rules';

const NOW = new Date('2026-12-26T09:00:00Z'); // shanba, Toshkentda 14:00
const at = (day: number, hour = 9) => new Date(Date.UTC(2026, 11, day, hour));
const c = (text: string, day = 26, hour = 5): BriefRow => ({
  who: 'customer',
  text,
  at: at(day, hour),
});
const op = (text: string, day = 26, hour = 6): BriefRow => ({
  who: 'operator',
  text,
  at: at(day, hour),
});
const SERVICES = [
  {
    id: 'g1',
    name: 'Gilam yuvish (Oddiy)',
    itemName: 'Gilam',
    unitType: 'sq_meter',
  },
  {
    id: 'g2',
    name: 'Gilam yuvish (Jun)',
    itemName: 'Gilam',
    unitType: 'sq_meter',
  },
  { id: 'k1', name: "Ko'rpa yuvish", itemName: "Ko'rpa", unitType: 'piece' },
];
const judge = (
  raw: object,
  rows: BriefRow[],
  submittedAt: Date | null = null,
) => judgeBrief(raw, { services: SERVICES, rows, now: NOW, submittedAt });

describe('suhbatdan qoralama — faqat mijoz aytgani', () => {
  const rows = [
    c('Assalomu alaykum, gilam yuvasizlarmi?'),
    c("3 ta bor, bittasi katta 4x5. Yana ikkita ko'rpa ham bor"),
    c('Yunusobod 4-kvartal, 12-uy. Ertaga soat 10 larda bo‘lsa yaxshi'),
  ];
  const raw = {
    items: [
      { serviceId: 'g1', count: 3, sizes: [{ w: 4, l: 5 }] },
      { serviceId: 'k1', count: 2, sizes: [] },
    ],
    address: 'Yunusobod 4-kvartal, 12-uy',
  };

  it('buyum, soni, o‘lchami, manzil, kun va soat', () => {
    expect(judge(raw, rows)).toMatchObject({
      services: [
        {
          id: 'g1',
          name: 'Gilam',
          count: 3,
          sizes: [{ w: 4, l: 5 }],
          detail: "3 ta, 4×5 m (2 tasi o'lchamsiz)",
        },
        { id: 'k1', name: "Ko'rpa", count: 2, detail: '2 ta' },
      ],
      addressText: 'Yunusobod 4-kvartal, 12-uy',
      on: '2026-12-27',
      time: '10:00',
      // Uch xabarlik suhbatga mazmun kerak emas.
      summary: null,
    });
  });

  it('model o‘ylab topgani tushadi: buyum, son, o‘lcham, manzil', () => {
    const out = judge(
      {
        items: [
          { serviceId: 'g1', count: 7, sizes: [{ w: 2, l: 9 }] },
          { serviceId: 'nope', count: 1, sizes: [] },
        ],
        address: 'Chilonzor 5',
      },
      [c('gilam yuvdirmoqchi edim, qancha turadi?')],
    );
    expect(out.services).toEqual([
      { id: 'g1', name: 'Gilam', itemName: 'Gilam', detail: null },
    ]);
    expect(out.addressText).toBeNull();
    expect(judge(raw, [c('salom'), c('narxlar qanday?')]).services).toEqual([]);
  });

  it('haqiqiy model o‘lchamni tashlab ketsa — matndan; «bittasini»; kg xizmatda dona', () => {
    const one = (count: number, text: string) =>
      judge({ items: [{ serviceId: 'g1', count, sizes: [] }] }, [c(text)])
        .services[0];
    expect(one(2, '2 ta gilam, biri 3x4 biri 2x3')).toMatchObject({
      count: 2,
      detail: '2 ta, 3×4; 2×3 m',
    });
    // Soni kamaygan — qaysi o'lcham qolgani noma'lum.
    expect(one(1, '3x4 va 2x3 gilam, yo‘q, bittasini')).toMatchObject({
      count: 1,
      detail: '1 ta',
    });
    expect(
      judgeBrief(
        { items: [{ serviceId: 'p', count: 2, sizes: [] }] },
        {
          services: [
            {
              id: 'p',
              name: 'Parda yuvish',
              itemName: 'Parda',
              unitType: 'kg',
            },
          ],
          rows: [c('ikkita parda bor')],
          now: NOW,
        },
      ).services,
    ).toEqual([
      { id: 'p', name: 'Parda', itemName: 'Parda', detail: '2 ta', pieces: 2 },
    ]);
  });

  it('bitta buyumning ikki turi — bitta qator; operator va AI gapi manba emas', () => {
    expect(
      judge(
        {
          items: [
            { serviceId: 'g1', count: 1, sizes: [] },
            { serviceId: 'g2', count: 1, sizes: [] },
          ],
        },
        [c('bitta gilam')],
      ).services,
    ).toHaveLength(1);
    expect(
      judge({ items: [{ serviceId: 'k1', count: 2, sizes: [] }] }, [
        op("2 ta ko'rpa ham olib ketaylikmi?"),
        c("yo'q, rahmat"),
      ]).services,
    ).toEqual([]);
  });

  it('kirill va rus tilida ham', () => {
    expect(
      judge({ items: [{ serviceId: 'g1', count: 2, sizes: [] }] }, [
        c('Ассалому алайкум, иккита гилам бор эди'),
      ]).services,
    ).toMatchObject([{ count: 2 }]);
    expect(
      agreedDay(
        [op('Ertaga soat 10 da boramiz'), c('ҳўп, кутаман', 26, 7)],
        NOW,
      ),
    ).toMatchObject({ on: '2026-12-27' });
    expect(
      agreedDay([op('Завтра в 10 приедем'), c('Да, хорошо', 26, 7)], NOW),
    ).toEqual({ on: '2026-12-27', time: '10:00' });
    expect(
      judge({ items: [{ serviceId: 'g1', count: 2, sizes: [] }] }, [
        c('Здравствуйте, нужно почистить два ковра завтра в 15 часов'),
      ]),
    ).toMatchObject({
      services: [{ count: 2 }],
      on: '2026-12-27',
      time: '15:00',
    });
  });
});

describe('kun va soat', () => {
  it('kun xabar yozilgan sanadan', () => {
    expect(dayOf('ertaga keling', at(20))).toBe('2026-12-21');
    expect(dayOf('indinga', at(26))).toBe('2026-12-28');
    expect(dayOf('dushanba kuni', at(26))).toBe('2026-12-28');
    expect(dayOf('shanba kuni', at(26))).toBe('2027-01-02');
    expect(dayOf('yakshanba', at(26))).toBe('2026-12-27');
    expect(dayOf('juma yoki shanba', at(26))).toBeNull();
    expect(dayOf('ertaga emas', at(26))).toBeNull();
  });

  it('soat: manzil va son vaqt emas', () => {
    expect(timeOf('soat 10 larda')).toBe('10:00');
    expect(timeOf('14:30 da')).toBe('14:30');
    expect(timeOf('soat 3 da')).toBe('15:00');
    expect(timeOf('Yunusobod 4-kvartal, 12-uy')).toBeNull();
    expect(timeOf('10 ta gilam')).toBeNull();
    expect(timeOf('в 10 приедем')).toBe('10:00');
    expect(timeOf('в 2-подъезде')).toBeNull();
    expect(timeOf('в 9 квартале, в 12 доме')).toBeNull();
    expect(timeOf('soat 23 da')).toBeNull();
  });

  it('o‘tib ketgan kun yo‘q; oxirgi aytilgani ustun', () => {
    expect(agreedDay([c('ertaga', 20)], NOW)).toBeNull();
    expect(
      agreedDay([c('bugun'), c('yo‘q, yaxshisi ertaga'), c('soat 11 da')], NOW),
    ).toEqual({ on: '2026-12-27', time: '11:00' });
  });

  it('operator taklifi faqat mijoz rozi bo‘lsa', () => {
    const offer = op('Ertaga soat 10 da boramiz');
    expect(agreedDay([offer], NOW)).toBeNull();
    expect(agreedDay([offer, c('yo‘q, bo‘lmaydi', 26, 7)], NOW)).toBeNull();
    expect(agreedDay([offer, c('Xo‘p, kutaman', 26, 7)], NOW)).toEqual({
      on: '2026-12-27',
      time: '10:00',
    });
  });

  it('formadagi kunni undan oldingi gap bosmaydi', () => {
    const rows = [c('ertaga keling', 26, 5)];
    expect(judge({}, rows, at(26, 6)).on).toBeNull();
    expect(judge({}, rows, at(26, 4)).on).toBe('2026-12-27');
  });
});

describe('mazmun', () => {
  const rows = Array.from({ length: 6 }, (_, i) => c(`gap ${i}, 2 ta gilam`));
  it('uzun suhbatda; suhbatda yo‘q raqamli gap tushadi', () => {
    expect(
      judge(
        {
          wants: '2 ta gilam yuvdirmoqchi',
          agreed: 'Narxi 150 000 so‘m deb kelishildi',
          open: '',
        },
        rows,
      ).summary,
    ).toEqual({ wants: '2 ta gilam yuvdirmoqchi', agreed: null, open: null });
  });
  it('haqiqiy model (2026-12-26): «ertaga» saqlanmaydi — sana; noto‘g‘ri kun tushadi', () => {
    const talk = [
      ...rows,
      op('Ertaga soat 10 da boramiz'),
      c('ha mayli', 26, 7),
    ];
    const out = judge(
      {
        wants: 'Gilamni ertaga olib ketish',
        agreed: 'Indinga olib ketishga kelishildi',
        open: 'Bugun kelish mumkinmi',
      },
      talk,
    );
    expect(out.summary).toEqual({
      wants: 'Gilamni 27-dekabr olib ketish',
      agreed: null,
      open: null,
    });
    expect(withRealDay('забрать завтра', '2026-12-27', NOW, 'ru')).toBe(
      'забрать 27 декабря',
    );
    expect(withRealDay('эртага', '2026-12-27', NOW, 'uz-cyrl')).toBe(
      '27-декабр',
    );
  });

  it('rozilik bo‘lmasa «kelishildi» yo‘q; AI javobi rozilik emas', () => {
    const ai: BriefRow = { who: 'ai', text: 'Ha, yuvamiz', at: at(26, 6) };
    const raw = { wants: '2 ta gilam', agreed: 'Manzil aytildi', open: '' };
    expect(judge(raw, [...rows, ai]).summary?.agreed).toBeNull();
    expect(judge(raw, [...rows, op('Xo‘p, yozib oldim')]).summary?.agreed).toBe(
      'Manzil aytildi',
    );
  });

  it('salomlashuv uchun AI chaqirilmaydi', () => {
    expect(briefWorthIt([c('salom')])).toBe(false);
    expect(briefWorthIt([c('salom'), c('gilam bor')])).toBe(true);
  });
  it('til — operatorniki', () => {
    expect(briefPrompt(SERVICES, 'ru', NOW)).toContain('на русском');
    // Ekran tilni «uz-Cyrl» deb yuboradi (jonli ko'rishda topilgan).
    expect(briefPrompt(SERVICES, 'uz-Cyrl', NOW)).toContain('кирилл');
    expect(briefPrompt(SERVICES, 'uz-New', NOW)).toContain('lotin yozuvida');
  });
});

describe('murojaatga yozish — mijoz va operator yozgani ustun', () => {
  const empty = {
    services: [],
    addressText: null,
    submittedAt: null,
    aiBrief: null,
  };
  const brief = (count: number, addressText = 'Yunusobod 4') => ({
    services: [
      {
        id: 'g1',
        name: 'Gilam',
        itemName: 'Gilam',
        count,
        detail: `${count} ta`,
      },
    ],
    addressText,
    on: '2026-12-27',
    time: '10:00',
    summary: null,
  });
  const meta = { covers: at(26), now: NOW };

  it('bo‘shini to‘ldiradi, o‘zi yozganini yangilaydi', () => {
    const first = briefPatch(empty, brief(2), meta);
    expect(first).toMatchObject({
      services: [{ count: 2 }],
      addressText: 'Yunusobod 4',
      preferredOn: '2026-12-27',
      preferredTime: '10:00',
    });
    const next = briefPatch(
      {
        ...empty,
        // Bazadan kalitlar boshqa tartibda qaytadi.
        services: [
          {
            detail: '2 ta',
            count: 2,
            id: 'g1',
            itemName: 'Gilam',
            name: 'Gilam',
          },
        ],
        addressText: 'Yunusobod 4',
        aiBrief: first.aiBrief,
      },
      brief(3, 'Yunusobod 4, 12-uy'),
      meta,
    );
    expect(next.services).toMatchObject([{ count: 3 }]);
    expect(next.addressText).toBe('Yunusobod 4, 12-uy');
  });

  it('operator tuzatgani va mijoz formasi o‘zgarmaydi', () => {
    const first = briefPatch(empty, brief(2), meta);
    const edited = briefPatch(
      {
        ...empty,
        services: [{ id: 'g1', name: 'Gilam', count: 5, detail: '5 ta' }],
        addressText: 'Operator yozgan',
        aiBrief: first.aiBrief,
      },
      brief(3),
      meta,
    );
    expect(edited.services).toBeUndefined();
    expect(edited.addressText).toBeUndefined();
    expect(edited.preferredOn).toBe('2026-12-27');
    const form = briefPatch(
      {
        ...empty,
        submittedAt: at(25),
        services: [{ id: 'k1', name: "Ko'rpa" }],
      },
      brief(3),
      meta,
    );
    expect(form.services).toBeUndefined();
  });

  it('Instagram AI’si sonisiz yozgan xizmat — soni bilan to‘ldiriladi', () => {
    expect(
      briefPatch(
        { ...empty, services: [{ id: 'g1', name: 'Gilam yuvish (Oddiy)' }] },
        brief(3),
        meta,
      ).services,
    ).toMatchObject([{ count: 3 }]);
  });
});
