import {
  factsText,
  judgeCustomerAnswer,
  openRequestNoted,
  systemPrompt,
  type CustomerBotAiFacts,
  type RawCustomerAiReply,
  type ReplyLang,
} from './customer-bot-ai-rules';
import { sizesFromText, withoutPriceList } from './estimate-options';
import { OrderFulfillmentMode, OrderLifecycleStatus } from '../../common/enums';
import { customerScheduleLate } from '../telegram-bot/telegram-order-format';
import type { Order } from '../../entities/order.entity';

/** Pullik jonli sinovda (2026-12-25) ko'rilgan xatolar — modelsiz takror. */
const svc = (
  id: string,
  name: string,
  price: number,
  unitType = 'sq_meter',
) => ({
  id,
  name,
  unitType,
  price,
  onSitePrice: null,
  workshop: true,
  onSite: false,
});
const FACTS = {
  locale: 'uz',
  companyName: 'Toza Gilam',
  hours: null,
  address: null,
  hasPhone: true,
  leadDays: 3,
  services: [
    svc('oddiy', 'Gilam yuvish (Oddiy)', 15000),
    svc('jun', 'Gilam yuvish (Jun)', 25000),
    svc('palos', 'Gilam yuvish (Palos)', 12000),
    svc('korpa', 'Ko‘rpa yuvish (1 kishilik, qalin)', 80000, 'piece'),
  ],
  customer: null,
  orderingEnabled: true,
  canPayOnline: false,
} as unknown as CustomerBotAiFacts;
const customer = (extra: object = {}) =>
  ({
    ...FACTS,
    customer: {
      name: 'Dilnoza Karimova',
      debt: 0,
      hasOpenRequest: false,
      hasSavedLocation: false,
      openOrders: [],
      ...extra,
    },
  }) as unknown as CustomerBotAiFacts;
const raw = (r: RawCustomerAiReply): RawCustomerAiReply => ({
  intent: 'answer',
  estimateServiceId: 'none',
  widthM: 0,
  lengthM: 0,
  count: 0,
  sizes: [],
  orderServiceIds: [],
  orderWhen: 'agree',
  orderMode: 'none',
  orderType: 'none',
  ...r,
});
const judge = (
  r: RawCustomerAiReply,
  question: string,
  o: {
    facts?: CustomerBotAiFacts;
    said?: string;
    prior?: string;
    lang?: ReplyLang;
  } = {},
) =>
  judgeCustomerAnswer(
    raw(r),
    o.facts ?? FACTS,
    question,
    o.said ?? question,
    o.prior ?? '',
    o.lang ?? 'uz-latn',
  );
const ok = (j: ReturnType<typeof judge>) => {
  if (!('reply' in j)) throw new Error(`rad: ${j.reject} ${j.detail}`);
  return j.reply;
};

describe('narx: turi aytilmagan — har tur bo‘yicha summa', () => {
  const Q = '3 ta gilamim bor: 3x4, 2x3 va 1,5x2. qancha bo‘ladi?';
  const ANSWER = 'Tushunarli. Gilamlaringiz qaysi turdagi?';

  it('model hisobni bo‘sh qoldirsa ham server o‘zi hisoblaydi', () => {
    const r = ok(judge({ answer: ANSWER }, Q));
    expect(r.answer).toContain('= 21 m² — turiga qarab taxminan:');
    expect(r.answer.replace(/\u00a0/g, ' ')).toMatch(
      /• Palos — 252 000 so‘m\n• Oddiy — 315 000 so‘m\n• Jun — 525 000 so‘m/,
    );
    expect(r.answer).toMatch(/o‘lchangandan keyin/);
    // Bitta turni «aniq» narx qilib aytmaydi; keyingi qadam — buyurtma tugmasi.
    expect(r.estimate).toBeNull();
    expect(r.intent).toBe('order');
  });

  it('model «Oddiy» ni o‘zi tanlasa — baribir hamma turi', () => {
    const r = ok(
      judge(
        { answer: ANSWER, estimateServiceId: 'oddiy', widthM: 3, lengthM: 4 },
        '3x4 gilam qancha turadi?',
      ),
    );
    expect(r.estimate).toBeNull();
    expect(r.answer).toMatch(/• Jun — /);
  });

  it('turi aytilgan — bitta summa, avvalgidek', () => {
    const r = ok(
      judge(
        {
          answer: 'Hisobladim.',
          estimateServiceId: 'jun',
          widthM: 3,
          lengthM: 4,
        },
        '3x4 jun gilam qancha?',
      ),
    );
    expect(r.estimate?.total).toBe(300000);
    expect(r.answer).toBe('Hisobladim.');
  });

  it('shu hisob aytilgan bo‘lsa takrorlanmaydi; o‘lchamsiz savolda chiqmaydi', () => {
    const first = ok(judge({ answer: ANSWER }, Q)).answer;
    const again = ok(judge({ answer: 'Xo‘p.' }, Q, { said: Q, prior: first }));
    expect(again.answer).toBe('Xo‘p.');
    expect(ok(judge({ answer: ANSWER }, 'gilam qancha?')).answer).toBe(ANSWER);
  });

  it('soni noaniq gap hisoblanmaydi', () => {
    expect(sizesFromText('ikkitasi 3x4, bittasi 2x3')).toBeNull();
    expect(sizesFromText('2 ta, biri 3x4, biri 2x3')).toHaveLength(2);
    expect(sizesFromText('2 ta 3 ga 4')).toEqual([
      { widthM: 3, lengthM: 4, count: 2 },
    ]);
    expect(sizesFromText('5 ta gilam: 3x4, 2x3')).toBeNull();
  });
});

describe('buyurtma qoralamasi', () => {
  const order = (r: RawCustomerAiReply, q: string, said = q) =>
    ok(
      judge({ answer: 'Tayyorladim.', intent: 'order', ...r }, q, {
        said,
        facts: customer(),
      }),
    ).order;

  it('model manzilga vergul qo‘ysa ham manzil kartada qoladi', () => {
    expect(
      order(
        {
          orderAddress: 'Chilonzor 7-mavze, 12-uy',
          orderServiceIds: ['oddiy'],
        },
        'manzil ham boshqa, Chilonzor 7-mavze 12-uy',
        '2 ta gilamni ertaga olib keting\nmanzil ham boshqa, Chilonzor 7-mavze 12-uy',
      )?.addressText,
    ).toBe('Chilonzor 7-mavze, 12-uy');
    // O'ylab topilgani — baribir tushmaydi.
    expect(
      order({ orderAddress: 'Yunusobod 4' }, 'ertaga olib keting')?.addressText,
    ).toBeNull();
  });

  it('mijoz aytmagan tur kartaga yozilmaydi, aytgani — yoziladi', () => {
    const q = 'ertaga 2 ta gilamni olib keting';
    expect(order({ orderServiceIds: ['oddiy'] }, q)?.serviceIds).toEqual([]);
    expect(
      order({ orderServiceIds: ['jun'] }, 'ertaga 2 ta jun gilamni olib keting')
        ?.serviceIds,
    ).toEqual(['jun']);
  });

  it('ochiq BUYURTMA — ochiq so‘rov emas: «yangisini ochmaymiz» rad', () => {
    const answer =
      'Hozir sizda ochiq so‘rov bor (№ 2), shuning uchun yangisini ochmaymiz — bu ma’lumotni operatorga yetkazdim.';
    const q = 'Ertaga 2 ta gilamni olib keting, № 2 ham bor';
    const facts = customer();
    expect(judge({ answer, intent: 'order' }, q, { facts })).toMatchObject({
      reject: 'no_request',
    });
    // So'rovi haqiqatan ochiq bo'lsa — bu gap rost.
    expect(
      judge({ answer: 'Ochiq so‘rovingiz bor, operatorga yetkazdim.' }, q, {
        facts: customer({ hasOpenRequest: true }),
      }),
    ).not.toHaveProperty('reject');
  });
});

describe('ikkinchi jonli sinov: karta yo‘qolmasin, narx ikki marta emas', () => {
  const card = (question: string, before: string[], orderAddress = '') => {
    const j = judge(
      { answer: 'Tushunarli.', intent: 'order', orderAddress },
      question,
      { said: [...before, question].join('\n'), facts: customer() },
    );
    return ok(j).order;
  };
  it('«olib keting» dan keyin tuzatish — karta yangilanib chiqadi', () => {
    const go = '2 ta 3x4 gilamni ertaga olib keting';
    expect(
      card('yo‘q to‘xtang, bittasini, boshqasini keyin beraman', [go]),
    ).not.toBeNull();
    expect(
      card(
        'manzil ham boshqa, Chilonzor 7-mavze 12-uy',
        [go],
        'Chilonzor 7-mavze 12-uy',
      )?.addressText,
    ).toBe('Chilonzor 7-mavze 12-uy');
  });

  it('buyum va kun aytilgan — karta; istak yoki faqat o‘lcham — hali yo‘q', () => {
    expect(
      card('ha mayli ertaga tushdan keyin kelinglar', ['2 ta gilam bor edi'])
        ?.when,
    ).toBe('tomorrow');
    expect(card('gilam yuvdirmoqchi edim', ['salom'])).toBeNull();
    expect(
      card('2 ta, biri 3x4, biri 2x3', ['gilam yuvdirmoqchi edim']),
    ).toBeNull();
    // Eski suhbatdagi «olib keting» bugungi istakni kartaga aylantirmaydi.
    expect(
      card('yana gilam yuvdirmoqchi edim', [
        'olib keting',
        'rahmat',
        'salom',
        'yaxshimisiz',
        'ha-ya',
      ]),
    ).toBeNull();
  });

  it('jami summa chiqsa, 1 m² narxlari ro‘yxati olib tashlanadi', () => {
    expect(
      withoutPriceList(
        'Gilam yuvish narxi turiga qarab: • Oddiy — 1 m² uchun 15 000 so‘m • Palos — 12 000 so‘m. 3×4 gilamingiz qaysi turdan?',
      ),
    ).toBe('3×4 gilamingiz qaysi turdan?');
    expect(
      withoutPriceList(
        'Narxlar:\n• Gilam (Oddiy) — 15 000 so‘m\n• Gilam (Jun) — 25 000 so‘m\nQaysi turdagi?',
      ),
    ).toBe('Qaysi turdagi?');
    expect(withoutPriceList('Tezkor narxini operator aytadi.')).toBe(
      'Tezkor narxini operator aytadi.',
    );
  });
});

describe('til, kechikish, ochiq so‘rov', () => {
  it('rus mijozga o‘zbek kirillida javob rad; ruscha o‘tadi', () => {
    const q = 'Вы обещали вернуть ковёр вчера, где он?!';
    expect(
      judge(
        { answer: 'Кечирасиз, оператор ҳолатни кўриб чиқиб боғланади.' },
        q,
        { lang: 'ru' },
      ),
    ).toMatchObject({ reject: 'language' });
    expect(
      judge({ answer: 'Извините за задержку, оператор всё уточнит.' }, q, {
        lang: 'ru',
      }),
    ).toHaveProperty('reply');
    expect(
      judge({ answer: 'Ассалому алайкум! Гиламингиз нечта?' }, 'салом', {
        lang: 'uz-cyrl',
      }),
    ).toHaveProperty('reply');
  });

  it('muddati o‘tgan buyurtma AI ma’lumotida belgilanadi', () => {
    const facts = customer({
      openOrders: [
        {
          orderNumber: 2,
          status: 'Yuvilmoqda',
          itemCount: 2,
          remaining: 1000,
          schedule: 'Tayyor bo‘ladi: 17-dekabr, 18:30',
          late: true,
        },
      ],
    });
    expect(factsText(facts)).toMatch(/17-dekabr, 18:30 — BU VAQT O'TIB KETGAN/);
    expect(systemPrompt(facts)).toMatch(/KECHIKYAPMIZ/);
  });

  it('kechikish kartadagi vaqt tartibi bilan bir xil', () => {
    const now = new Date('2026-12-25T08:00:00Z');
    const o = (x: object) =>
      customerScheduleLate(
        {
          status: OrderLifecycleStatus.WASHING,
          fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
          pickedUpAt: new Date('2026-12-10'),
          ...x,
        } as unknown as Order,
        now,
      );
    const past = new Date('2026-12-17T13:30:00Z');
    const future = new Date('2026-12-27T13:30:00Z');
    expect(o({ promisedAt: past })).toBe(true);
    expect(o({ promisedAt: future })).toBe(false);
    // Gilam tayyor — muddat eskirgan, kechikish emas.
    expect(o({ promisedAt: past, readyAt: past })).toBe(false);
    // Yetkazish kelishilgan — tayyor muddati emas, shu hisob.
    expect(o({ promisedAt: past, deliveryScheduledAt: future })).toBe(false);
    expect(
      o({ promisedAt: past, status: OrderLifecycleStatus.COMPLETED }),
    ).toBe(false);
  });

  it('ochiq so‘rovli mijoz o‘zgarish aytsa — «javob bera olmadim» emas', () => {
    const open = customer({ hasOpenRequest: true });
    expect(
      openRequestNoted(raw({ intent: 'order' }), open, 'uz-latn')?.answer,
    ).toMatch(/operatorga yetkazdim/);
    expect(openRequestNoted(raw({}), open, 'ru')).toBeNull();
    expect(
      openRequestNoted(raw({ intent: 'order' }), customer(), 'ru'),
    ).toBeNull();
  });
});
