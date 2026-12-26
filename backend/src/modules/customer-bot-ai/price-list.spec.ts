import {
  judgeCustomerAnswer,
  type CustomerAiService,
  type CustomerBotAiFacts,
} from './customer-bot-ai-rules';
import {
  priceAnswerText,
  priceListServices,
  priceListText,
  saidGroups,
  saidServiceIds,
  tripIsFree,
  visitIsFree,
} from './price-list';
import { estimateNameIn } from './estimate-options';

const svc = (
  item: string,
  variant: string | null,
  price: number,
  unitType = 'piece',
  over: Partial<CustomerAiService> = {},
): CustomerAiService => ({
  id: `${item}-${variant ?? ''}`,
  name: `${item} yuvish${variant ? ` (${variant})` : ''}`,
  itemName: item,
  variantName: variant,
  unitType,
  price,
  onSitePrice: null,
  workshop: true,
  onSite: false,
  ...over,
});
const quilt = (size: string, type: string, price: number) =>
  svc('Ko‘rpa', `${size}, ${type.toLowerCase()}`, price, 'piece', {
    sizeName: size,
    typeName: type,
  });

const LIST = [
  svc('Gilam', 'Ipak', 40000, 'sq_meter'),
  svc('Gilam', 'Palos', 12000, 'sq_meter'),
  svc('Gilam', 'Jun', 25000, 'sq_meter'),
  quilt('Bolalar uchun', 'Qalin', 50000),
  quilt('Bolalar uchun', 'Yupqa', 40000),
  quilt('1 kishilik', 'Yupqa', 60000),
  quilt('1 kishilik', 'Qalin', 80000),
  svc('Ko‘rpacha', 'Yupqa', 30000),
  svc('Ko‘rpacha', 'Qalin', 40000),
  svc('Kreslo', null, 100000),
  svc('Avto chexol', 'To‘liq komplekt', 300000),
  svc('Avto chexol', 'Bitta o‘rindiq', 50000),
  svc('Yumshoq o‘yinchoq', 'Kichik', 20000),
];
const plain = (t: string) => t.replace(/\u00a0/g, ' ');

const facts = (over: Partial<CustomerBotAiFacts> = {}) =>
  ({
    locale: 'uz',
    companyName: 'Chisto',
    services: LIST,
    customer: null,
    orderingEnabled: true,
    leadDays: 3,
    canPayOnline: false,
    ...over,
  }) as CustomerBotAiFacts;

const ask = (
  raw: Record<string, unknown>,
  question: string,
  over: Partial<CustomerBotAiFacts> = {},
  prior = '',
) => {
  const r = judgeCustomerAnswer(
    { intent: 'prices', estimateServiceId: 'none', ...raw },
    facts(over),
    question,
    question,
    prior,
    /[а-я]/i.test(question) ? 'ru' : 'uz-latn',
  );
  if (!('reply' in r)) throw new Error(JSON.stringify(r));
  return { ...r.reply, answer: plain(r.reply.answer) };
};

describe('narxlar ro‘yxati', () => {
  it('hamma buyum, turlari aniq narxi bilan, arzonidan qimmatiga', () => {
    expect(plain(priceListText(LIST, 'uz'))).toBe(
      [
        'Gilam, 1 m² uchun',
        '• Palos: 12 000 so‘m',
        '• Jun: 25 000 so‘m',
        '• Ipak: 40 000 so‘m',
        '',
        'Ko‘rpa, donasi',
        '• Bolalar uchun: yupqa 40 000, qalin 50 000 so‘m',
        '• 1 kishilik: yupqa 60 000, qalin 80 000 so‘m',
        '',
        'Ko‘rpacha, donasi',
        '• Yupqa: 30 000 so‘m',
        '• Qalin: 40 000 so‘m',
        '',
        'Kreslo, donasi: 100 000 so‘m',
        '',
        'Avto chexol, donasi',
        '• Bitta o‘rindiq: 50 000 so‘m',
        '• To‘liq komplekt: 300 000 so‘m',
        '',
        'Yumshoq o‘yinchoq, donasi',
        '• Kichik: 20 000 so‘m',
      ].join('\n'),
    );
  });

  it('sig‘masa — har buyumga bitta qator, birortasi ham tushib qolmaydi', () => {
    const text = plain(
      priceListText(LIST, 'uz', { fits: (t) => t.length < 400 }),
    );
    expect(text).toContain('• Gilam, 1 m² uchun: 12 000 – 40 000 so‘m');
    expect(text.split('\n')).toHaveLength(6);
  });

  it('«ko‘rpacha» — ko‘rpa emas', () => {
    expect([...saidGroups(LIST, "ko'rpacha qancha")]).toHaveLength(1);
    expect([...saidGroups(LIST, "ko'rpa qancha")]).toHaveLength(1);
  });

  it('umumiy savol — hammasi; bitta buyum aytilgan bo‘lsa «all» torayadi', () => {
    const all = priceListServices(['all'], LIST, 'narxlar qanaqa');
    expect(all?.services).toHaveLength(LIST.length);
    const one = priceListServices(['all'], LIST, 'gilam qancha turadi');
    expect(one?.services.map((s) => s.itemName)).toEqual([
      'Gilam',
      'Gilam',
      'Gilam',
    ]);
    // Model belgilamagan, niyat esa narx — baribir ro'yxat.
    expect(priceListServices([], LIST, 'qancha', { general: true })?.all).toBe(
      true,
    );
    expect(priceListServices([], LIST, 'gilam qachon tayyor')).toBeNull();
  });

  it('AI javobi: model sanagan chala ro‘yxat o‘rniga server ro‘yxati, savol oxirida', () => {
    // Haqiqiy model, 2026-12-26: 12 buyumdan 6 tasi, faqat eng arzoni.
    const { answer, intent } = ask(
      {
        intent: 'answer',
        priceList: ['all'],
        answer:
          "Narxlarimiz:\n• Gilam yuvish — 1 m² uchun 12 000 so'mdan\n• Ko'rpa yuvish — donasi 40 000 so'mdan\n\nAniq summa buyum o'lchangandan keyin chiqadi. Nimani yuvdirmoqchisiz?",
      },
      'Sizlarda qanday xizmatlar mavjud narxlar qanaqa bulyabdi',
    );
    expect(answer.startsWith('Olib ketib yuvish\nBuyumni uyingizdan')).toBe(
      true,
    );
    expect(answer).toContain('Narxlari\n\nGilam, 1 m² uchun\n• Palos');
    expect(answer).toContain('Yumshoq o‘yinchoq');
    expect(answer).not.toContain('so‘mdan');
    expect(answer.endsWith('Nimani yuvdirmoqchisiz?')).toBe(true);
    expect(answer.match(/chiqadi/g)).toHaveLength(1);
    expect(intent).toBe('prices');
  });

  it('bitta buyum — faqat uning turlari; boshqa savoliga javob saqlanadi', () => {
    const { answer } = ask(
      {
        priceList: ['Gilam-Jun'],
        answer: 'Ha, gilamni uyingizdan olib ketamiz. Qaysi turdan?',
      },
      'gilam qancha, olib ketasizlarmi?',
    );
    expect(answer.startsWith('Ha, gilamni uyingizdan olib ketamiz.')).toBe(
      true,
    );
    expect(answer).toContain('• Ipak: 40 000 so‘m');
    expect(answer).not.toContain('Kreslo');
    expect(answer.endsWith('Qaysi turdan?')).toBe(true);
  });

  it('turini ham aytgan — modelning bitta narxi qoladi', () => {
    const text = "Ipak gilam — 1 m² uchun 40 000 so'm.";
    expect(
      ask({ priceList: ['Gilam-Ipak'], answer: text }, 'ipak gilam qancha?')
        .answer,
    ).toBe(text);
  });

  it('model ro‘yxatni o‘zi sanab yuborsa ham — server ro‘yxati, birortasi tushmaydi', () => {
    // Haqiqiy model, 2026-12-26: priceList bo'sh, bolalar ko'rpasi yo'q.
    const { answer } = ask(
      {
        priceList: [],
        answer:
          'Ko‘rpa yuvish narxi turiga qarab: 1 kishilik yupqa — 60 000 so‘m, qalin — 80 000 so‘m (dona uchun). Odatda 3 ish kuni ichida tayyor bo‘ladi. Nechta ko‘rpangiz bor?',
      },
      // «bo'ladi» — «Bolalar uchun» turi emas.
      'ko‘rpa narxi va qachon tayyor bo‘ladi?',
    );
    expect(answer).toBe(
      [
        'Odatda 3 ish kuni ichida tayyor bo‘ladi.',
        '',
        'Ko‘rpa, donasi',
        '• Bolalar uchun: yupqa 40 000, qalin 50 000 so‘m',
        '• 1 kishilik: yupqa 60 000, qalin 80 000 so‘m',
        '',
        'Nechta ko‘rpangiz bor?',
      ].join('\n'),
    );
  });

  it('umumiy ro‘yxatda «bizda … bor», «narxlar quyida» takrorlanmaydi', () => {
    const { answer } = ask(
      {
        priceList: ['all'],
        answer:
          'Bizda gilam, ko‘rpa va kreslo yuvish bor. Narxlar quyida — nimani yuvdirmoqchisiz?',
      },
      'qanday xizmatlar bor',
    );
    expect(answer.startsWith('Olib ketib yuvish')).toBe(true);
    expect(answer).not.toContain('Bizda gilam');
    expect(answer.endsWith('chiqadi. Nimani yuvdirmoqchisiz?')).toBe(true);
  });

  it('ikkala usulda narxi bir xil buyum bir marta; faqat joyidagisi — alohida', () => {
    const both = svc('Matras', '1 kishilik', 150000, 'piece', {
      onSite: true,
      onSitePrice: 150000,
    });
    const sofa = svc('Divan', 'To‘g‘ri', 250000, 'piece', {
      workshop: false,
      onSite: true,
      onSitePrice: 250000,
    });
    const text = plain(priceListText([both, sofa], 'uz'));
    expect(text.match(/Matras/g)).toHaveLength(1);
    expect(text).toContain('Matras, donasi, joyida ham yuvamiz');
    expect(text.split('JOYIDA YUVISH')[1]).toContain('Divan');
    expect(priceListText([both], 'uz')).not.toContain('OLIB KETIB');
  });

  it('tartib: ikki xil xizmat, har birida buyumlar, keyin narxlar (egasi, 2026-12-26)', () => {
    const list = [
      svc('Gilam', 'Palos', 12000, 'sq_meter'),
      svc('Matras', null, 150000, 'piece', {
        onSite: true,
        onSitePrice: 150000,
      }),
      svc('Divan', null, 250000, 'piece', {
        workshop: false,
        onSite: true,
        onSitePrice: 250000,
      }),
    ];
    expect(plain(priceListText(list, 'uz', { intro: true }))).toBe(
      [
        'Bizda ikki xil xizmat bor:',
        '',
        '1. Olib ketib yuvish',
        'Buyumni uyingizdan olib ketamiz, yuvib quritamiz va qaytarib beramiz.',
        'Yuvamiz: gilam, matras.',
        '',
        '2. Joyida yuvish',
        'Yuvuvchi uyingizga kelib, buyumni o‘sha yerda yuvadi.',
        'Yuvamiz: divan, matras.',
        '',
        'Narxlari',
        '',
        'OLIB KETIB YUVISH',
        '',
        'Gilam, 1 m² uchun',
        '• Palos: 12 000 so‘m',
        '',
        'Matras, donasi, joyida ham yuvamiz: 150 000 so‘m',
        '',
        'JOYIDA YUVISH',
        '',
        'Divan, donasi: 250 000 so‘m',
      ].join('\n'),
    );
    // Sig'masa avval turlari qisqaradi, keyin tushuntirish; buyum tushmaydi.
    const tight = priceListText(list, 'uz', {
      intro: true,
      fits: (t) => t.length < 260,
    });
    expect(tight).not.toContain('ikki xil');
    for (const x of ['Gilam', 'Matras', 'Divan']) expect(tight).toContain(x);
  });

  it('bepul olib ketish va muddat — so‘ralmasa ham aytiladi, suhbatda bir marta', () => {
    const all = ask(
      { priceList: ['all'], answer: 'Nimani yuvdirmoqchisiz?' },
      'narxlar qanaqa',
      { freeTrip: true },
    ).answer;
    expect(all).toContain(
      'Olib ketish va yetkazib berish bepul. Odatda 3 ish kunida tayyor bo‘ladi.',
    );
    const raw = { priceList: ['Gilam-Jun'], answer: 'Qaysi turdan?' };
    const one = (free: boolean, prior = '') =>
      ask(raw, 'gilam qancha?', { freeTrip: free }, prior).answer;
    expect(one(true)).toContain('yetkazib berish bepul');
    expect(one(true, 'Olib ketish bepul.')).not.toContain('bepul');
    expect(one(false)).not.toContain('bepul');
  });

  it('joyida yuvish: yuvuvchining kelishi ham bepul', () => {
    const sofa = svc('Divan', null, 250000, 'piece', {
      workshop: false,
      onSite: true,
      onSitePrice: 250000,
    });
    const over = { services: [...LIST, sofa], freeTrip: true, freeVisit: true };
    const all = ask(
      { priceList: ['all'], answer: 'Nimani yuvdirmoqchisiz?' },
      'narxlar qanaqa',
      over,
    ).answer;
    expect(all.split('2. Joyida yuvish')[1]).toContain(
      'Yuvuvchining kelishi bepul.',
    );
    const one = ask(
      { priceList: [sofa.id], answer: 'Nechta divan?' },
      'divan qancha?',
      over,
    ).answer;
    expect(one).toContain('Yuvuvchining kelishi bepul.');
    expect(one).not.toContain('Olib ketish');
    // Oldin yetkazish aytilgan — yuvuvchi haqida baribir aytiladi, bir marta.
    const after = (prior: string) =>
      ask(
        { priceList: [sofa.id], answer: 'Nechta divan?' },
        'divan qancha?',
        over,
        prior,
      ).answer;
    expect(after('Olib ketish va yetkazib berish bepul.')).toContain('kelishi');
    expect(after('Yuvuvchining kelishi bepul.')).not.toContain('kelishi');
    expect(
      visitIsFree([{ q: 'Usta kelishi pullikmi?', a: 'Ha, 30 000 so‘m' }], []),
    ).toBe(false);
    expect(visitIsFree([], ['Divan 250 000 so‘mdan'])).toBe(true);
  });

  it('mijoz aytgan xizmat: turi aniq bitta bo‘lsa — id, noaniq — bo‘sh', () => {
    expect(saidServiceIds(LIST, 'ipak gilam bor, olib keting')).toEqual([
      'Gilam-Ipak',
    ]);
    expect(saidServiceIds(LIST, 'gilam bor, olib keting')).toEqual([]);
    expect(saidServiceIds(LIST, 'bitta kreslo')).toEqual(['Kreslo-']);
  });

  it('raqamsiz mehmon: ochiq rozilikda karta tayyor turadi, narx so‘raganda yo‘q', () => {
    const judge = (
      question: string,
      over: Partial<CustomerBotAiFacts> = {},
    ) => {
      const r = judgeCustomerAnswer(
        {
          intent: 'order',
          answer: 'Zo‘r, olib ketishni tashkil qilamiz!',
          orderServiceIds: ['Gilam-Ipak'],
          orderWhen: 'tomorrow',
        },
        facts(over),
        question,
        `ipak gilam 3x4 bitta\n${question}`,
        '',
        'uz-latn',
      );
      return 'reply' in r ? r.reply : null;
    };
    const go = judge('mayli, ertaga olib keting');
    expect(go?.order).toBeNull();
    expect(go?.guestOrder).toMatchObject({
      serviceIds: ['Gilam-Ipak'],
      when: 'tomorrow',
    });
    expect(judge('ipak gilam 3x4 bitta')?.guestOrder).toBeNull();
    expect(
      judge('mayli, olib keting', { channel: 'instagram' })?.guestOrder ?? null,
    ).toBeNull();
  });

  describe('jonli sinovda topilgan kamchiliklar (2026-12-26)', () => {
    const services = [
      ...LIST,
      svc('Gilam', 'Qalin tukli', 20000, 'sq_meter', {
        translations: {
          ru: { itemName: 'Ковёр', variantName: 'С длинным ворсом' },
        },
      }),
      svc('Adyol', '1 kishilik', 50000),
      svc('Adyol', '2 kishilik', 70000),
      svc('Parda', 'Oddiy', 15000, 'kg'),
      svc('Parda', 'Tyul', 18000, 'kg'),
    ];
    const judge = (
      raw: Record<string, unknown>,
      question: string,
      before = '',
      lang: 'uz-latn' | 'ru' = 'uz-latn',
    ) => {
      const r = judgeCustomerAnswer(
        { intent: 'order', answer: 'Zo‘r, tashkil qilamiz!', ...raw },
        facts({ services }),
        question,
        [before, question].filter(Boolean).join('\n'),
        '',
        lang,
      );
      return r;
    };
    const got = (r: ReturnType<typeof judge>) =>
      'reply' in r ? r.reply : null;

    it('manzilini yozgan mehmon — rozi: raqam so‘raladi (buyurtma yo‘qolgan edi)', () => {
      const r = got(
        judge(
          { orderAddress: 'Sergeli 5-mavze 3-uy' },
          'Sergeli 5-mavze 3-uy, indinga',
          'buyurtma bermoqchiman\nodeyal\noddiy odeyal 1 ta',
        ),
      );
      expect(r?.guestOrder).toMatchObject({
        addressText: 'Sergeli 5-mavze 3-uy',
      });
      // «Buyurtma bermoqchiman» — operatorga ma'lumot emas.
      expect(r?.guestOrder?.comment).toMatch(/^odeyal/);
    });

    it('nima yuvdirishini aytmagan «mayli» — raqam hali so‘ralmaydi', () => {
      expect(got(judge({}, 'mayli', 'narxlar\nqimmat ekan'))?.guestOrder).toBe(
        null,
      );
    });

    it('raqami yo‘q odamga «operator qo‘ng‘iroq qiladi» deyilmaydi', () => {
      expect(
        judge(
          { answer: 'Operator qo‘ng‘iroq qilib vaqtni kelishadi.' },
          'gilam yuvdirmoqchi edim',
        ),
      ).toMatchObject({ reject: 'order_text' });
    });

    it('hech narsa yubormagan odamga «operator bog‘lanadi» ham yolg‘on', () => {
      expect(
        judge(
          {
            intent: 'answer',
            answer: 'Arzimaydi! Buyurtmangiz bo‘yicha operator bog‘lanadi.',
          },
          'rahmat',
        ),
      ).toMatchObject({ reject: 'order_text' });
    });

    it('«operatorimiz shu yerga yozib beradi» — operatorga xabar ham ketadi', () => {
      expect(
        got(
          judge(
            {
              intent: 'contact',
              answer: 'Buni operatorimiz shu yerga yozib beradi.',
            },
            'manzil qayerda',
          ),
        )?.intent,
      ).toBe('operator');
    });

    it('«adyol 2 ta» — turlar bo‘yicha summa; ikki buyum bo‘lsa hisob yo‘q', () => {
      const answer = 'Zo‘r, o‘zimiz kelib olib ketamiz.';
      expect(plain(got(judge({ answer }, 'adyol 2 ta bor'))!.answer)).toContain(
        '2 kishilik — 140 000 so‘m',
      );
      expect(
        got(judge({ answer }, '2 ta gilam va kreslo bor'))?.priced,
      ).toBeFalsy();
    });

    it('«5 kg chiqsa kerak» — buyum oldin aytilgan, summa turlar bo‘yicha', () => {
      const r = got(
        judge(
          { answer: 'Yaxshi, pardangizni olib ketamiz.' },
          '5 kg chiqsa kerak',
          'shtor ham yuvasizlarmi',
        ),
      );
      expect(plain(r!.answer)).toContain('Oddiy — 75 000 so‘m');
      expect(plain(r!.answer)).toContain('Tyul — 90 000 so‘m');
      expect(r!.answer).toContain('tortilgandan keyin');
      expect(r!.priced).toBe(true);
    });

    it('«tuki baland» — «Qalin tukli»; ruscha javobda nomi ruscha', () => {
      const r = got(
        judge(
          {
            estimateServiceId: 'Gilam-Qalin tukli',
            sizes: [{ widthM: 4, lengthM: 5, count: 1 }],
          },
          'gilam 4x5, tuki baland',
        ),
      );
      expect(r?.estimate?.total).toBe(400000);
      expect(estimateNameIn(r!.estimate!, services, 'ru')).toBe(
        'Ковёр (с длинным ворсом)',
      );
      expect(estimateNameIn(r!.estimate!, services, 'uz')).toBe(
        'Gilam yuvish (Qalin tukli)',
      );
    });
  });

  it('ruscha «прямой диван» — model xizmatni qoldirsa ham kartada bor', () => {
    const sofa = (v: string, ru: string) =>
      svc('Divan', v, 250000, 'piece', {
        workshop: false,
        onSite: true,
        onSitePrice: 250000,
        translations: { ru: { itemName: 'Диван', variantName: ru } },
      });
    const services = [
      ...LIST,
      sofa('To‘g‘ri', 'Прямой'),
      sofa('Burchakli', 'Угловой'),
    ];
    const r = judgeCustomerAnswer(
      { intent: 'order', answer: 'Отлично!', orderServiceIds: [] },
      facts({ services }),
      'хорошо, приезжайте завтра',
      'прямой диван чистите?\nхорошо, приезжайте завтра',
      '',
      'ru',
    );
    expect('reply' in r && r.reply.guestOrder?.serviceIds).toEqual([
      'Divan-To‘g‘ri',
    ]);
  });

  it('ikkilansa karta chiqmaydi, rozi bo‘lsa chiqadi', () => {
    const linked = {
      name: 'Ali',
      debt: 0,
      hasOpenRequest: false,
      openOrders: [],
    } as unknown as CustomerBotAiFacts['customer'];
    const card = (question: string) => {
      const r = judgeCustomerAnswer(
        { intent: 'order', answer: 'Ajoyib!', orderServiceIds: ['Gilam-Ipak'] },
        facts({ customer: linked }),
        question,
        `ipak gilam 3x4 bitta\n${question}`,
        '',
        'uz-latn',
      );
      return 'reply' in r ? r.reply.order : null;
    };
    expect(card('qimmatmi')).toBeNull();
    expect(card('erimdan so‘rab ko‘ray')).toBeNull();
    expect(card('mayli olib keting')).not.toBeNull();
    expect(card('qimmat bo‘lsa ham olib keting')).not.toBeNull();
  });

  it('korxona haq yoki shart yozgan bo‘lsa — bepul deyilmaydi', () => {
    const faq = (q: string, a: string) => tripIsFree([{ q, a }], []);
    expect(tripIsFree([], [])).toBe(true);
    // Savolning o'zidagi «pullikmi» — haq degani emas.
    expect(faq('Olib ketish pullikmi?', 'Yo‘q, bepul')).toBe(true);
    expect(faq('Olib ketish pullikmi?', 'Ha, 20 000 so‘m')).toBe(false);
    expect(faq('Yetkazish bepulmi?', '200 ming so‘mdan bepul')).toBe(false);
    expect(faq('Gilam qancha?', '15 000 so‘m')).toBe(true);
    expect(tripIsFree([], ['Доставка платная.'])).toBe(false);
    expect(
      tripIsFree([], ['Gilam 12 000 so‘mdan. Uyingizdan olib ketamiz.']),
    ).toBe(true);
  });

  it('ruscha va HTML', () => {
    const { answer, prices } = ask(
      { priceList: ['all'], answer: 'Что хотите почистить?' },
      'какие у вас цены',
    );
    expect(answer).toContain('Чистим: ');
    expect(answer).toContain('за 1 м²');
    expect(
      priceAnswerText(prices!, 'ru', { html: true }).startsWith(
        '<b>Стирка с вывозом</b>\n',
      ),
    ).toBe(true);
  });
});
