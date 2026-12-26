import { readFileSync } from 'fs';
import { join } from 'path';
import {
  acceptCustomerAnswer,
  CUSTOMER_AI_DAILY_COMPANY,
  CUSTOMER_AI_DAILY_GUEST,
  CUSTOMER_AI_DAILY_LINKED,
  customerAiLimitBlock,
  estimateLine,
  estimateCalc,
  groundedEstimate,
  estimateTotal,
  factsText,
  judgeCustomerAnswer,
  unnamedPrice,
  judgeOrderPrefill,
  dayNamedIn,
  ungroundedNumbers,
  derivedCustomerNumbers,
  historyAnswerText,
  retryInstruction,
  CUSTOMER_AI_RETRYABLE,
  CUSTOMER_AI_ATTEMPTS_FACTOR,
  CUSTOMER_AI_ATTEMPTS_MAX,
  tashkentNowText,
  detectReplyLang,
  aboutText,
  systemPrompt,
  buildChatMemory,
  perksForAi,
  withoutTurnMark,
  withListLines,
  russianMoneyWords,
  leadNeedOf,
  requestFactsText,
  tashkentWhenText,
  type CustomerBotAiFacts,
  pastChatText,
  withoutFillerClosing,
  expressFactsText,
  experienceOf,
  howToLines,
  ungroundedAssurances,
  isKabinetChat,
  kabinetActionsFor,
  kabinetChatId,
} from './customer-bot-ai-rules';
import { buttonsFor } from '../telegram-bot/customer-bot-ai-reply.service';

const SERVICES: CustomerBotAiFacts['services'] = [
  {
    id: 'svc-carpet',
    name: 'Gilam yuvish',
    unitType: 'sq_meter',
    price: 15000,
    onSitePrice: null,
    workshop: true,
    onSite: false,
  },
  {
    id: 'svc-blanket',
    name: "Ko'rpa yuvish",
    unitType: 'piece',
    price: 40000,
    onSitePrice: null,
    workshop: true,
    onSite: false,
  },
  {
    id: 'svc-sofa',
    name: 'Divan tozalash',
    unitType: 'piece',
    price: 0,
    onSitePrice: 120000,
    workshop: false,
    onSite: true,
  },
];

function facts(over: Partial<CustomerBotAiFacts> = {}): CustomerBotAiFacts {
  return {
    locale: 'uz',
    companyName: 'Toza Gilam',
    hours: 'Du–Sha 09:00–19:00',
    address: 'Navoiy, Orzu ko‘chasi',
    hasPhone: true,
    leadDays: 3,
    services: SERVICES,
    customer: {
      name: 'Sardor',
      debt: 0,
      hasOpenRequest: false,
      hasSavedLocation: true,
      openOrders: [
        {
          orderNumber: 151,
          status: 'Yuvilmoqda',
          itemCount: 3,
          remaining: 268000,
        },
      ],
    },
    orderingEnabled: true,
    canPayOnline: true,
    ...over,
  };
}

describe('mijoz boti AI — summani SERVER hisoblaydi', () => {
  it('m²: eni × bo‘yi × narx', () => {
    const e = estimateTotal(
      { estimateServiceId: 'svc-carpet', widthM: 3, lengthM: 4, count: 0 },
      SERVICES,
    );
    expect(e?.quantity).toBe(12);
    expect(e?.total).toBe(180000);
    expect(estimateLine(e!, 'uz')).toBe(
      "3 × 4 = 12 m² × 15 000 so'm ≈ 180 000 so'm",
    );
  });

  it('bir nechta bir xil gilam — soni ham ko‘paytiriladi', () => {
    const e = estimateTotal(
      { estimateServiceId: 'svc-carpet', widthM: 2, lengthM: 3, count: 2 },
      SERVICES,
    );
    expect(e?.total).toBe(180000);
  });

  it('aql bovar qilmaydigan o‘lcham va noma’lum xizmat — taxmin yo‘q', () => {
    expect(
      estimateTotal(
        { estimateServiceId: 'svc-carpet', widthM: 40, lengthM: 4 },
        SERVICES,
      ),
    ).toBeNull();
    expect(
      estimateTotal(
        { estimateServiceId: 'svc-carpet', widthM: 0, lengthM: 0 },
        SERVICES,
      ),
    ).toBeNull();
    expect(
      estimateTotal(
        { estimateServiceId: 'svc-x', widthM: 3, lengthM: 4 },
        SERVICES,
      ),
    ).toBeNull();
    expect(estimateTotal({ estimateServiceId: 'none' }, SERVICES)).toBeNull();
  });

  it('dona xizmati — soni bo‘yicha; joyida-only — joyida narxida', () => {
    expect(
      estimateTotal({ estimateServiceId: 'svc-blanket', count: 2 }, SERVICES)
        ?.total,
    ).toBe(80000);
    expect(
      estimateTotal({ estimateServiceId: 'svc-sofa', count: 1 }, SERVICES)
        ?.total,
    ).toBe(120000);
  });
});

describe('mijoz boti AI — javob tekshiruvi', () => {
  it('katalog narxi va buyurtma raqami — o‘tadi', () => {
    const r = acceptCustomerAnswer(
      {
        answer:
          "Gilam yuvish 1 m² — 15 000 so'm. #151 buyurtmangiz yuvilmoqda.",
        intent: 'answer',
      },
      facts(),
      'gilam necha pul',
    );
    expect(r?.answer).toContain('15 000');
  });

  it('«kelishdik» — buyurtma ochilmagan bo‘lsa yolg‘on da’vo, RAD', () => {
    for (const answer of [
      'Yaxshi, ertaga olib ketishga kelishdik.',
      'Хорошо, договорились на завтра.',
    ]) {
      expect(
        acceptCustomerAnswer({ answer, intent: 'answer' }, facts(), 'ertaga'),
      ).toBeNull();
    }
    expect(
      acceptCustomerAnswer(
        { answer: 'Ertaga kelishdikmi? Manzilni yozing.', intent: 'answer' },
        facts(),
        'ertaga',
      ),
    ).not.toBeNull();
  });

  it('o‘ylab topilgan summa — RAD (shablon ketadi)', () => {
    expect(
      acceptCustomerAnswer(
        { answer: "3x4 gilam 165 000 so'm bo'ladi", intent: 'answer' },
        facts(),
        '3x4 gilam qancha',
      ),
    ).toBeNull();
  });

  it('mijoz aytgan o‘lcham javobda takrorlansa — o‘tadi', () => {
    expect(
      acceptCustomerAnswer(
        {
          answer: '12 m² gilam uchun taxminiy narx pastda.',
          intent: 'order',
          estimateServiceId: 'svc-carpet',
          widthM: 3,
          lengthM: 4,
        },
        facts(),
        'gilamim 12 kvadrat, 3 ga 4',
      )?.estimate?.total,
    ).toBe(180000);
  });

  it('havola va juda uzun javob — rad', () => {
    expect(
      acceptCustomerAnswer(
        { answer: 'Bu yerda: https://evil.example', intent: 'answer' },
        facts(),
        'x',
      ),
    ).toBeNull();
    expect(
      acceptCustomerAnswer(
        { answer: 'a'.repeat(2000), intent: 'answer' },
        facts(),
        'x',
      ),
    ).toBeNull();
  });

  it('noma’lum niyat — oddiy javob', () => {
    expect(
      acceptCustomerAnswer(
        { answer: 'Salom!', intent: 'delete_all' },
        facts(),
        'salom',
      )?.intent,
    ).toBe('answer');
  });
});

describe("mijoz boti AI — kichik sonli VA'DA ham tekshiriladi", () => {
  it("«5% chegirma», «2 kunda tayyor» — ma'lumotda yo'q bo'lsa rad", () => {
    expect(
      ungroundedNumbers('Sizga 5% chegirma beramiz', factsText(facts())),
    ).toEqual(['5']);
    expect(
      ungroundedNumbers(
        'Gilamingiz 2 kunda tayyor bo‘ladi',
        factsText(facts()),
      ),
    ).toEqual(['2']);
  });

  it("so'z bilan yozilgan muddat ham («ikki soatda», «пять дней»)", () => {
    expect(
      ungroundedNumbers('ikki soatda olib boramiz', factsText(facts())),
    ).toEqual(['2']);
    expect(
      ungroundedNumbers('Будет готово через пять дней', factsText(facts())),
    ).toEqual(['5']);
  });

  it("ma'lumotdagi muddat so'z bilan aytilsa — o'tadi (3 ish kuni → «uch ish kuni»)", () => {
    expect(
      ungroundedNumbers(
        'Odatda uch ish kuni ichida tayyor bo‘ladi',
        factsText(facts()),
      ),
    ).toEqual([]);
    expect(
      ungroundedNumbers('Обычно 3 рабочих дня', factsText(facts())),
    ).toEqual([]);
  });

  it('mijozning «2 ta gilam, 3x4» idagi sonlar muddat/foiz va‘dasini oqlamaydi', () => {
    const src = `${factsText(facts({ leadDays: null }))}\n2 ta gilam, 3x4`;
    expect(ungroundedNumbers('2 kunda tayyor bo‘ladi', src)).toEqual(['2']);
    expect(ungroundedNumbers('3% chegirma bor', src)).toEqual(['3']);
    // Mijoz o'zi muddat aytsa («2 kunda kerak») — takrorlash mumkin.
    expect(
      ungroundedNumbers('2 kunda kerakmi?', `${src}\n2 kunda kerak`),
    ).toEqual([]);
  });

  it('oddiy kichik son (soni, tartib) avvalgidek erkin', () => {
    expect(
      ungroundedNumbers('2 ta gilam va 1 ta ko‘rpa', factsText(facts())),
    ).toEqual([]);
  });
});

describe('mijoz boti AI — yozuv aralashgan so‘z', () => {
  it('«tumanда» — rad, qayta yozdiriladi', () => {
    const j = judgeCustomerAnswer(
      {
        answer: 'Gilamingiz nechta va qaysi tumanда joylashgansiz?',
        intent: 'answer',
      },
      facts(),
      'chegirma bormi',
      'chegirma bormi',
      '',
      'uz-latn',
    );
    expect('reject' in j && j.reject).toBe('language');
  });
});

describe('mijoz boti AI — joyida narx', () => {
  const both: CustomerBotAiFacts['services'] = [
    {
      id: 'svc-both',
      name: 'Gilam yuvish',
      unitType: 'sq_meter',
      price: 15000,
      onSitePrice: 25000,
      workshop: true,
      onSite: true,
    },
  ];
  it('ikkala turdagi xizmat: «joyida» desa joyida narxi', () => {
    const e = estimateTotal(
      {
        estimateServiceId: 'svc-both',
        widthM: 3,
        lengthM: 4,
        orderMode: 'on_site',
      },
      both,
    );
    expect(e?.unitPrice).toBe(25000);
    expect(e?.total).toBe(300000);
  });
  it('tur aytilmasa — tsex narxi', () => {
    const e = estimateTotal(
      {
        estimateServiceId: 'svc-both',
        widthM: 3,
        lengthM: 4,
        orderMode: 'none',
      },
      both,
    );
    expect(e?.unitPrice).toBe(15000);
  });
});

describe('mijoz boti AI — rad etish SABABI bilan', () => {
  it('«9:00» va «09:00» — bitta vaqt, rad etilmaydi', () => {
    expect(
      ungroundedNumbers('Soat 9:00 dan 19:00 gacha', 'Ish vaqti: 09:00–19:00'),
    ).toEqual([]);
  });

  it('asossiz raqam — qaysi raqam ekani aytiladi', () => {
    const j = judgeCustomerAnswer(
      { answer: "3x4 gilam 165 000 so'm bo'ladi", intent: 'answer' },
      facts(),
      '3x4 gilam qancha',
    );
    expect('reject' in j && j.reject).toBe('numbers');
    expect('reject' in j && j.detail).toContain('165000');
  });

  it('havola va bo‘sh javob — o‘z sababi', () => {
    const link = judgeCustomerAnswer(
      { answer: 'https://x.uz', intent: 'answer' },
      facts(),
      'x',
    );
    expect('reject' in link && link.reject).toBe('link');
    const empty = judgeCustomerAnswer({ intent: 'answer' }, facts(), 'x');
    expect('reject' in empty && empty.reject).toBe('empty');
  });
});

describe('mijoz boti AI — ma’lumot doirasi', () => {
  it('mehmonga shaxsiy ma’lumot yo‘q', () => {
    const text = factsText(facts({ customer: null }));
    expect(text).toContain('raqami ulanmagan');
    expect(text).not.toContain('#151');
    expect(text).not.toContain('Sardor');
  });

  it('prompt: chegirma va sana va’da qilinmaydi, summa yozilmaydi', () => {
    const p = systemPrompt(facts());
    expect(p).toMatch(/Chegirma/);
    expect(p).toMatch(/JAMI SUMMANI YOZMANG/);
    expect(p).toMatch(/O'YLAB TOPMANG/);
  });

  it('ruscha mijoz — rus tilida javob so‘raladi', () => {
    expect(systemPrompt(facts({ locale: 'ru' }))).toContain('rus tilida');
  });

  // Audit 2026-11-30: qoida aksiyani faqat «KORXONA O'ZI HAQIDA» dan
  // ruxsat berardi, E'LONLAR bloki esa «faqat shu yerdan» derdi — model
  // haqiqiy aksiyani aytmay qo'yishi mumkin edi.
  it('prompt: aksiya manbalari bir-biriga zid emas', () => {
    const p = systemPrompt(facts());
    expect(p).toMatch(
      /«AMALDAGI E'LONLAR», «KORXONA O'ZI HAQIDA» yoki «SAVOL-JAVOBLAR»/,
    );
    expect(p).not.toMatch(/faqat «KORXONA O'ZI HAQIDA» da yozilgan/);
    expect(p).not.toMatch(/aksiyani faqat shu yerdan/);
  });

  it('mehmon chegarasi sotuv suhbatiga yetadi (ilgari 5 edi)', () => {
    expect(CUSTOMER_AI_DAILY_GUEST).toBeGreaterThanOrEqual(10);
    expect(CUSTOMER_AI_DAILY_GUEST).toBeLessThanOrEqual(
      CUSTOMER_AI_DAILY_LINKED,
    );
  });
});

describe('mijoz boti AI — kunlik chegara', () => {
  it('ulangan mijoz va mehmon — turli chegara', () => {
    expect(
      customerAiLimitBlock({
        linked: true,
        chatToday: CUSTOMER_AI_DAILY_LINKED - 1,
        companyToday: 0,
      }),
    ).toBeNull();
    expect(
      customerAiLimitBlock({
        linked: true,
        chatToday: CUSTOMER_AI_DAILY_LINKED,
        companyToday: 0,
      }),
    ).toBe('chat');
    expect(
      customerAiLimitBlock({
        linked: false,
        chatToday: CUSTOMER_AI_DAILY_GUEST,
        companyToday: 0,
      }),
    ).toBe('chat');
    expect(
      customerAiLimitBlock({
        linked: false,
        chatToday: 0,
        companyToday: CUSTOMER_AI_DAILY_COMPANY,
      }),
    ).toBe('company');
  });
});

describe('mijoz boti AI — suhbatdan buyurtma qoralamasi', () => {
  const order = (over: Record<string, unknown> = {}) => ({
    answer: 'So‘rovni tasdiqlang — pastdagi «Yuborish» ni bosing.',
    intent: 'order',
    orderMode: 'workshop',
    orderServiceIds: ['svc-carpet'],
    orderWhen: 'tomorrow',
    orderAddress: '',
    ...over,
  });

  it('mijoz o‘z so‘zi bilan aytgani — qoralamaga', () => {
    expect(
      judgeOrderPrefill(order(), facts(), 'ertaga 2 ta gilamni olib keting'),
    ).toEqual({
      mode: 'workshop',
      serviceIds: ['svc-carpet'],
      when: 'tomorrow',
      addressText: null,
      comment: 'ertaga 2 ta gilamni olib keting',
      express: false,
      addons: [],
    });
  });

  it('faqat ISTAK — karta yo‘q (skrinshotdagi holat)', () => {
    const wish = order({ orderWhen: 'agree' });
    expect(
      judgeOrderPrefill(wish, facts(), 'Men gilamlarimizni yuvdirmoqchi edim'),
    ).toBeNull();
    expect(
      judgeOrderPrefill(wish, facts(), 'men buyurtma bermoqchiman'),
    ).toBeNull();
    expect(
      judgeOrderPrefill(
        wish,
        facts(),
        'Assalom alaykum\nMen gilamlarimizni yuvdirmoqchi edim',
      ),
    ).toBeNull();
  });

  it('mijoz «ertaga» desa — model «agree» desa ham kartada ertaga', () => {
    const t = 'ertaga 3 ta gilamni olib keting';
    expect(
      judgeOrderPrefill(order({ orderWhen: 'agree' }), facts(), t, t)?.when,
    ).toBe('tomorrow');
  });

  it('ish vaqti raqami tafsilot EMAS — keyingi istakda karta yo‘q', () => {
    expect(
      judgeOrderPrefill(
        order({ orderWhen: 'agree' }),
        facts(),
        'Soat 18 gacha ishlaysizlarmi?\nGilam yuvdirmoqchi edim',
        'Gilam yuvdirmoqchi edim',
      ),
    ).toBeNull();
  });

  it('tafsilot yoki ochiq so‘rov — karta', () => {
    const o = order({ orderWhen: 'agree' });
    expect(judgeOrderPrefill(o, facts(), '3 ta gilam bor, 3x4')).not.toBeNull();
    expect(judgeOrderPrefill(o, facts(), 'gilamni olib keting')).not.toBeNull();
    expect(
      judgeOrderPrefill(
        { ...o, orderServiceIds: [] },
        facts(),
        'Заберите ковёр',
      ),
    ).not.toBeNull();
  });

  it('oxirgi «ha» — avvalgi tafsilotlar izohda qoladi, salom tashlanadi', () => {
    const text =
      'Assalom alaykum\nGilam yuvdirmoqchi edim\n2 ta, 3x4 va 2x3\nha';
    const p = judgeOrderPrefill(
      order({ orderWhen: 'agree' }),
      facts(),
      text,
      'ha',
    );
    expect(p?.comment).toBe('Gilam yuvdirmoqchi edim. 2 ta, 3x4 va 2x3');
  });

  it('istakda «tayyorladim» degan matn — qayta yozdiriladi', () => {
    const j = judgeCustomerAnswer(
      {
        ...order({ orderWhen: 'agree' }),
        answer: 'So‘rovingizni tayyorladim — tekshirib yuboring.',
      },
      facts(),
      'Gilam yuvdirmoqchi edim',
    );
    expect('reject' in j && j.reject).toBe('order_text');
    const ok = judgeCustomerAnswer(
      {
        ...order({ orderWhen: 'agree' }),
        answer: 'Nechta gilam va o‘lchami qancha?',
      },
      facts(),
      'Gilam yuvdirmoqchi edim',
    );
    expect('reply' in ok && ok.reply.order).toBeNull();
  });

  it('«ertaga» aytilmagan bo‘lsa — kun va’da qilinmaydi', () => {
    expect(
      judgeOrderPrefill(order(), facts(), 'gilamni olib keting')?.when,
    ).toBe('agree');
  });

  it('mijoz fikrini o‘zgartirsa — OXIRGI aytgan kun («yaxshisi ertaga»)', () => {
    const all = 'hozir olib keting\nKel yaxshisi ertaga kun buyi uydaman';
    expect(
      judgeOrderPrefill(
        order({ orderWhen: 'today' }),
        facts(),
        all,
        'Kel yaxshisi ertaga kun buyi uydaman',
      )?.when,
    ).toBe('tomorrow');
    expect(dayNamedIn('hozir uydaman')).toBeNull();
    expect(dayNamedIn('bugun emas, ertaga')).toBe('tomorrow');
    expect(dayNamedIn('ertaga emas indinga keling')).toBeNull();
    expect(dayNamedIn('послезавтра')).toBeNull();
    expect(dayNamedIn('ertan alib gating')).toBe('tomorrow');
    expect(dayNamedIn('hozir kelmang ertaga keling')).toBe('tomorrow');
    expect(dayNamedIn('bugun ham ertaga ham bo‘ladi')).toBeNull();
    expect(dayNamedIn('завтра можно')).toBe('tomorrow');
  });

  it('o‘ylab topilgan manzil tashlanadi, mijoz yozgani qoladi', () => {
    expect(
      judgeOrderPrefill(
        order({ orderAddress: 'Amir Temur 5' }),
        facts(),
        'gilamni olib keting',
      )?.addressText,
    ).toBeNull();
    expect(
      judgeOrderPrefill(
        order({ orderAddress: 'Orzu ko‘chasi 12' }),
        facts(),
        "Orzu ko'chasi 12 dan gilamni olib keting",
      )?.addressText,
    ).toBe('Orzu ko‘chasi 12');
  });

  it('noma’lum xizmat va boshqa turdagi xizmat tashlanadi', () => {
    expect(
      judgeOrderPrefill(
        order({ orderServiceIds: ['svc-x', 'svc-sofa', 'svc-carpet'] }),
        facts(),
        'olib keting',
      )?.serviceIds,
    ).toEqual(['svc-carpet']);
  });

  it('mehmon, ochiq so‘rov, buyurtma o‘chiq yoki «qanday beriladi» — qoralama yo‘q', () => {
    expect(
      judgeOrderPrefill(order(), facts({ customer: null }), 'olib keting'),
    ).toBeNull();
    expect(
      judgeOrderPrefill(
        order(),
        facts({ orderingEnabled: false }),
        'olib keting',
      ),
    ).toBeNull();
    const pending = facts();
    pending.customer!.hasOpenRequest = true;
    expect(judgeOrderPrefill(order(), pending, 'olib keting')).toBeNull();
    expect(
      judgeOrderPrefill(
        order({ intent: 'answer' }),
        facts(),
        'qanday buyurtma beriladi',
      ),
    ).toBeNull();
  });

  it('qoralama bo‘lsa «Buyurtma berish» tugmasi chiqmaydi (karta o‘zi chiqadi)', () => {
    const reply = acceptCustomerAnswer(order(), facts(), 'ertaga olib keting')!;
    expect(reply.order).not.toBeNull();
    expect(
      buttonsFor(reply, { orderingEnabled: true, canPayOnline: true }, true)
        .flat()
        .map((b) => b.callback_data),
    ).not.toContain('ai:order');
  });
});

describe('mijoz boti AI — tugmalar mavjud oqimga', () => {
  const base = { orderingEnabled: true, canPayOnline: true };
  const cb = (rows: ReturnType<typeof buttonsFor>) =>
    rows.flat().map((b) => b.callback_data);

  it('taxmin bo‘lsa — «Buyurtma berish»', () => {
    const reply = acceptCustomerAnswer(
      {
        answer: 'Taxminiy narx pastda.',
        intent: 'answer',
        estimateServiceId: 'svc-carpet',
        widthM: 3,
        lengthM: 4,
      },
      facts(),
      '3x4',
    )!;
    expect(cb(buttonsFor(reply, base, true))).toContain('ai:order');
  });

  it('operator — «Aloqa»; to‘lov — faqat ulangan mijozga «Hisobim»', () => {
    expect(
      cb(
        buttonsFor(
          { answer: 'x', intent: 'operator', estimate: null, order: null },
          base,
          true,
        ),
      ),
    ).toEqual(['ai:contact']);
    expect(
      cb(
        buttonsFor(
          { answer: 'x', intent: 'pay', estimate: null, order: null },
          base,
          true,
        ),
      ),
    ).toEqual(['ai:account']);
    expect(
      cb(
        buttonsFor(
          { answer: 'x', intent: 'pay', estimate: null, order: null },
          base,
          false,
        ),
      ),
    ).toEqual([]);
  });

  it('buyurtma o‘chiq korxonada — «Aloqa»', () => {
    expect(
      cb(
        buttonsFor(
          { answer: 'x', intent: 'order', estimate: null, order: null },
          { ...base, orderingEnabled: false },
          true,
        ),
      ),
    ).toEqual(['ai:contact']);
  });
});

describe('mijoz boti AI — faqat o‘z jurnaliga yozadi', () => {
  it('servis biznes jadvallariga tegmaydi', () => {
    const src = readFileSync(
      join(__dirname, 'customer-bot-ai.service.ts'),
      'utf8',
    );
    const repos = [...src.matchAll(/@InjectRepository\((\w+)\)/g)].map(
      (m) => m[1],
    );
    expect(repos).toEqual(['CustomerBotAiMessage']);
    const writes = [
      ...src.matchAll(/\b(INSERT INTO|UPDATE|DELETE FROM)\s+(\w+)/g),
    ].map((m) => m[2]);
    expect(writes.every((t) => t === 'customer_bot_ai_messages')).toBe(true);
    expect(src).not.toMatch(/\.(save|update|delete)\(/);
  });
});

describe('mijoz boti AI — to‘g‘ri javob rad etilmasin (1-bosqich)', () => {
  const pass = (answer: string, q: string, prior = '') =>
    judgeCustomerAnswer({ answer, intent: 'answer' }, facts(), q, q, prior);

  it('mijoz o‘lchamidan hisoblangan maydon — o‘tadi', () => {
    expect(
      'reply' in
        pass('3 × 4 = 12 m², 1 m² — 15 000 so‘m.', '3x4 gilam qancha?'),
    ).toBe(true);
    expect(
      'reply' in pass('Ikkala gilam: 2 × 3 × 2 = 12 m².', '2 ta gilam 2x3'),
    ).toBe(true);
    expect('reply' in pass('2,5 × 3 = 7,5 m²', '2,5 ga 3 gilam')).toBe(true);
    expect(derivedCustomerNumbers('3x4')).toContain('12');
  });

  it('jami SUMMA (maydon × narx) baribir RAD — summani server aytadi', () => {
    const j = pass('3 × 4 = 12 m², jami 180 000 so‘m.', '3x4 gilam qancha?');
    expect('reject' in j && j.reject).toBe('numbers');
  });

  it('avvalgi javobdagi server taxminini takrorlash — o‘tadi', () => {
    const prior = historyAnswerText(
      {
        answer: 'Hisobladim.',
        estimate: estimateTotal(
          { estimateServiceId: 'svc-carpet', widthM: 3, lengthM: 4, count: 1 },
          SERVICES,
        ),
      },
      'uz',
    );
    expect(prior).toContain('180 000');
    expect(
      'reply' in
        pass('Ha, taxminan 180 000 so‘m bo‘ladi.', 'qancha edi?', prior),
    ).toBe(true);
    expect(
      'reply' in pass('Taxminan 180 000 so‘m bo‘ladi.', 'qancha edi?'),
    ).toBe(false);
  });

  it('ma’lumotda yo‘q va’da raqami («24 soat», «100%») — hamon rad', () => {
    expect('reject' in pass('24 soatda tayyor.', 'tez bo‘ladimi?')).toBe(true);
    expect('reject' in pass('100% tozalaymiz.', 'sifatlimi?')).toBe(true);
  });

  it('qayta yozdirish yo‘riqnomasi asossiz raqamni aytadi', () => {
    expect(retryInstruction('numbers', '24, 100 · 24 soatda…')).toContain(
      '24, 100',
    );
    expect(CUSTOMER_AI_RETRYABLE).toContain('numbers');
  });

  it('servis: rad etilsa bir marta qayta yozdiradi, mijoz chegarasiga faqat javob sanaladi', () => {
    const src = readFileSync(
      join(__dirname, 'customer-bot-ai.service.ts'),
      'utf8',
    );
    expect(src).toContain('retryInstruction(');
    expect(src).toMatch(/attempt < 2/);
    expect(src).toMatch(/chat_id = \$2 AND outcome = 'answered'/);
    expect(src).toContain('historyAnswerText(');
  });

  it('bot «yozmoqda…» ni javob tayyor bo‘lguncha takrorlaydi', () => {
    const src = readFileSync(
      join(__dirname, '../telegram-bot/customer-bot-ai-reply.service.ts'),
      'utf8',
    );
    expect(src).toMatch(/setInterval\(send, AI_TYPING_REPEAT_MS\)/);
    expect(src).toMatch(/finally \{[\s\S]{0,400}?clearInterval\(typing\)/);
  });

  it('hosila son faqat MAYDON bo‘lib o‘tadi — va’da raqamini oqlamaydi', () => {
    // 3 × 4 × 2 = 24, lekin «24 soat» maydon emas.
    expect(
      'reject' in
        pass('24 soatda tayyor bo‘ladi.', '2 ta gilam 3x4, tez bo‘ladimi?'),
    ).toBe(true);
    expect(
      'reply' in pass('Jami 24 m² bo‘ladi.', '2 ta gilam 3x4, tez bo‘ladimi?'),
    ).toBe(true);
  });

  it('hosila sonlar ENG YANGI xabardan olinadi', () => {
    const old = '1 2 3 4 5 6 7 8 9';
    expect(derivedCustomerNumbers(`${old}\n3x40`)).toContain('120');
  });

  it('chatdagi jami urinishlar shifti — ataylab rad ettirib chaqirib bo‘lmaydi', () => {
    const base = { linked: false, chatToday: 0, companyToday: 0 };
    expect(customerAiLimitBlock({ ...base, chatAttempts: 4 })).toBeNull();
    expect(
      customerAiLimitBlock({
        ...base,
        chatAttempts: CUSTOMER_AI_DAILY_GUEST * CUSTOMER_AI_ATTEMPTS_FACTOR,
      }),
    ).toBe('chat');
  });

  it('ulangan mijoz: 100 tagacha, lekin bitta chat korxona jamisini yemaydi', () => {
    const at = (chatAttempts: number) =>
      customerAiLimitBlock({
        linked: true,
        chatToday: 60,
        chatAttempts,
        companyToday: chatAttempts,
      });
    expect(at(CUSTOMER_AI_ATTEMPTS_MAX - 1)).toBeNull();
    expect(at(CUSTOMER_AI_ATTEMPTS_MAX)).toBe('chat');
    expect(CUSTOMER_AI_ATTEMPTS_MAX).toBeLessThanOrEqual(
      CUSTOMER_AI_DAILY_COMPANY / 4,
    );
  });
});

describe('mijoz boti AI — bilim (2-bosqich)', () => {
  it('hozirgi Toshkent vaqti — sana, hafta kuni, soat', () => {
    // 2026-11-17 09:20 UTC = 14:20 Toshkent, seshanba.
    const at = new Date('2026-11-17T09:20:00Z');
    expect(tashkentNowText(at, 'uz')).toBe('2026-11-17, seshanba, 14:20');
    expect(tashkentNowText(at, 'ru')).toBe('2026-11-17, вторник, 14:20');
  });

  it('ma’lumotda: hozirgi vaqt, ochiqmi, hudud, to‘lov, korxona matni', () => {
    const text = factsText(
      facts({
        now: '2026-11-17, seshanba, 14:20',
        openNow: false,
        serviceAreaKm: 25,
        about: 'Gilamni 3 bosqichda yuvamiz. Noyabrda 10% chegirma.',
      }),
    );
    expect(text).toContain('Hozir (Toshkent vaqti): 2026-11-17');
    expect(text).toContain('Hozir: YOPIQ');
    expect(text).toContain('HOZIR HAM qabul qilinadi');
    expect(text).toContain('25 km');
    expect(text).toContain("To'lov: naqd; onlayn Click");
    expect(text).toContain('Noyabrda 10% chegirma');
  });

  it('korxona aytgan aksiya raqami javobda — o‘tadi', () => {
    const j = judgeCustomerAnswer(
      { answer: 'Noyabrda 10% chegirma bor.', intent: 'answer' },
      facts({ about: 'Noyabrda 10% chegirma.' }),
      'aksiya bormi?',
    );
    expect('reply' in j).toBe(true);
  });

  it('buyurtma vaqti bot kartasidagi qator bilan', () => {
    const f = facts();
    f.customer!.openOrders[0].schedule =
      'Yetkazish vaqti: Ertaga, kun davomida';
    expect(factsText(f)).toContain('Yetkazish vaqti: Ertaga, kun davomida');
  });

  it('korxona matni: HTML va havola tashlanadi, takror va uzunlik cheklanadi', () => {
    expect(aboutText('<b>Toza</b> https://x.uz', 'Toza', null)).toBe('Toza');
    expect(aboutText('a'.repeat(900))?.length).toBe(600);
    expect(aboutText(null, '  ')).toBeNull();
  });

  it('dam olish kuni «bugun olib keting» — qoralamada «bugun» yo‘q', () => {
    const f = facts({
      canToday: false,
      canTomorrow: true,
      openNow: false,
      pickupNote:
        'Bugun yakshanba — dam olish kuni. Eng erta — ertaga (dushanba).',
    });
    const p = judgeOrderPrefill(
      { intent: 'order', orderWhen: 'today', orderServiceIds: [] },
      f,
      'bugun olib keting',
    );
    expect(p?.when).toBe('agree');
    expect(factsText(f)).toContain(
      'Olib ketish / yuvuvchi kelishi: Bugun yakshanba — dam olish kuni.',
    );
  });

  it('xizmat tavsifi va savol-javoblar ma’lumotga tushadi', () => {
    const text = factsText(
      facts({
        services: [{ ...SERVICES[0], description: 'Quritish 1–2 kun' }],
        faq: [{ q: 'Dog‘ ketadimi?', a: 'Ko‘p dog‘lar ketadi.' }],
      }),
    );
    expect(text).toContain('Tavsif: Quritish 1–2 kun');
    expect(text).toContain('S: Dog‘ ketadimi?');
    expect(text).toContain('J: Ko‘p dog‘lar ketadi.');
  });

  it('hozirgi vaqt raqamlari («14:20») javobni oqlamaydi', () => {
    const j = judgeCustomerAnswer(
      { answer: 'Sizga 20% chegirma beramiz.', intent: 'answer' },
      facts({ now: '2026-11-17, seshanba, 14:20' }),
      'chegirma bormi?',
    );
    expect('reject' in j && j.reject).toBe('numbers');
  });

  it('«hozir soat 14:20» — hozirgi vaqtni aytish mumkin', () => {
    const j = judgeCustomerAnswer(
      {
        answer: 'Hozir soat 14:20, ish vaqtimiz 19:00 gacha.',
        intent: 'answer',
      },
      facts({ now: '2026-11-17, seshanba, 14:20' }),
      'hozir ochiqmisiz?',
    );
    expect('reply' in j).toBe(true);
  });
});

describe('mijoz boti AI — javob MIJOZ tilida va yozuvida', () => {
  it.each([
    ['Сколько стоит ковёр 3x4?', 'ru'],
    ['Здравствуйте, можно заказать стирку?', 'ru'],
    ['гилам ювиш канча туради?', 'uz-cyrl'],
    ['Ассалому алайкум, ковёр эмас, гилам', 'uz-cyrl'],
    ['Қачон олиб кетасиз?', 'uz-cyrl'],
    ['gilam yuvish qancha turadi?', 'uz-latn'],
    ['3x4?', null],
  ])('%s → %s', (text, lang) => {
    expect(detectReplyLang(text)).toBe(lang);
  });

  it('prompt tilni aytadi; kirillcha o‘zbekka — kirillda, rus EMAS', () => {
    expect(systemPrompt(facts(), 'ru')).toContain('rus tilida');
    expect(systemPrompt(facts(), 'uz-cyrl')).toContain('KIRILL yozuvida');
  });

  it('boshqa yozuvdagi javob — rad (qayta yoziladi)', () => {
    const j = judgeCustomerAnswer(
      {
        answer: 'Gilam yuvish narxi har kvadrat uchun belgilangan.',
        intent: 'answer',
      },
      facts(),
      'Сколько стоит?',
      'Сколько стоит?',
      '',
      'ru',
    );
    expect('reject' in j && j.reject).toBe('language');
    const ok = judgeCustomerAnswer(
      {
        answer: 'Стирка ковра считается за квадратный метр.',
        intent: 'answer',
      },
      facts(),
      'Сколько стоит?',
      'Сколько стоит?',
      '',
      'ru',
    );
    expect('reply' in ok).toBe(true);
  });
});

describe('mijoz boti AI — jonli sinovda topilganlar (2026-11-18)', () => {
  const SVC = [
    {
      id: 'svc-carpet',
      name: 'Gilam yuvish',
      unitType: 'sq_meter',
      price: 15000,
      onSitePrice: null,
      workshop: true,
      onSite: false,
    },
  ];
  const base = {
    answer: 'Taxminiy hisob pastda.',
    intent: 'answer',
    estimateServiceId: 'svc-carpet',
  };

  it('har xil o‘lchamlar — har biri alohida qo‘shiladi', () => {
    const e = estimateTotal(
      {
        ...base,
        sizes: [
          { widthM: 3, lengthM: 4, count: 1 },
          { widthM: 2, lengthM: 3, count: 1 },
        ],
      },
      SVC,
    );
    expect(e?.quantity).toBe(18);
    expect(e?.total).toBe(270000);
    expect(estimateCalc(e!, 'uz')).toBe("3 × 4 + 2 × 3 = 18 m² × 15 000 so'm");
  });

  it('«biri 3x4, biri 2x3» ni bitta o‘lcham × 2 qilgan hisob tashlanadi', () => {
    const wrong = estimateTotal(
      { ...base, widthM: 3, lengthM: 4, count: 2 },
      SVC,
    );
    expect(wrong?.quantity).toBe(24);
    expect(
      groundedEstimate(
        wrong,
        '2 ta, biri 3x4, biri 2x3',
        '2 ta, biri 3x4, biri 2x3',
      ),
    ).toBeNull();
  });

  it('mijoz aytmagan o‘lcham — hisob yo‘q; avvalgi o‘lcham + «ikkitasi» — bor', () => {
    const e = estimateTotal({ ...base, widthM: 3, lengthM: 4, count: 2 }, SVC);
    expect(groundedEstimate(e, 'gilam qancha?', 'gilam qancha?')).toBeNull();
    expect(
      groundedEstimate(e, '3x4 gilam qancha?\nikkitasi bor', 'ikkitasi bor'),
    ).not.toBeNull();
  });

  it('«qabul qildik» — yolg‘on da’vo, qayta yozdiriladi', () => {
    const f = {
      locale: 'uz' as const,
      companyName: 'X',
      hours: null,
      address: null,
      hasPhone: true,
      leadDays: 3,
      services: SVC,
      customer: null,
      orderingEnabled: true,
      canPayOnline: false,
    };
    for (const answer of [
      'So‘rovingizni qabul qildik — operator qo‘ng‘iroq qiladi.',
      'Ваша заявка принята.',
    ]) {
      const j = judgeCustomerAnswer(
        { answer, intent: 'answer' },
        f,
        'olib keting',
      );
      expect('reject' in j && j.reject).toBe('claim');
    }
    // Holat NOMI (qo'shtirnoqsiz ham) — da'vo emas.
    for (const answer of [
      'Buyurtmangiz Buyurtma qabul qilindi holatida.',
      'Ваш заказ принят и скоро его заберут.',
    ]) {
      const j = judgeCustomerAnswer(
        { answer, intent: 'orders' },
        f,
        'qayerda?',
      );
      expect('reply' in j).toBe(true);
    }
    // Holat NOMI qo'shtirnoqda — da'vo emas.
    const ok = judgeCustomerAnswer(
      {
        answer: 'Buyurtmangiz «Buyurtma qabul qilindi» holatida.',
        intent: 'orders',
      },
      f,
      'buyurtmam qayerda?',
    );
    expect('reply' in ok).toBe(true);
  });
});

describe('mijoz boti AI — suhbat xotirasi yozishmadan (Telegram va Instagram)', () => {
  const at = (min: number) => new Date(Date.UTC(2026, 10, 22, 10, min));
  const now = at(30).getTime();

  it('operator xabari tarixda belgi bilan, javobsiz ketma-ket xabarlar — BITTA savol', () => {
    const m = buildChatMemory(
      [
        {
          direction: 'in',
          text: 'Salom, gilam yuvasizmi?',
          sentAt: at(1),
          byAi: false,
        },
        {
          direction: 'out',
          text: 'Ha, 1 m² — 15 000 so‘m',
          sentAt: at(2),
          byAi: true,
        },
        { direction: 'in', text: '3x4 gilam', sentAt: at(3), byAi: false },
        {
          direction: 'out',
          text: 'Chegirmani aniqlab aytaman',
          sentAt: at(4),
          byAi: false,
        },
        { direction: 'in', text: 'salom', sentAt: at(25), byAi: false },
        {
          direction: 'in',
          text: 'ertaga olib keta olasizmi?',
          sentAt: at(26),
          byAi: false,
        },
      ],
      now,
    );
    expect(m.pending).toBe('salom\nertaga olib keta olasizmi?');
    expect(m.history.map((h) => h.role)).toEqual([
      'user',
      'assistant',
      'user',
      'assistant',
    ]);
    expect(m.history[3].text).toBe('(Operator) Chegirmani aniqlab aytaman');
    expect(m.customerText).toContain('3x4 gilam');
    expect(m.operatorSaid).toEqual(['Chegirmani aniqlab aytaman']);
  });

  it('boshqa kanaldagi gap — tarixda belgisi bilan, hozirgi savolga qo‘shilmaydi', () => {
    const m = buildChatMemory(
      [
        {
          direction: 'in',
          text: 'qancha bo‘ladi?',
          sentAt: at(29),
          byAi: false,
        },
      ],
      now,
      [
        {
          direction: 'in',
          text: '3 ta gilam, Yunusobod 4',
          sentAt: at(5),
          byAi: false,
          channel: 'instagram',
        },
        {
          direction: 'out',
          text: 'Ertaga olib ketamiz',
          sentAt: at(6),
          byAi: false,
          channel: 'instagram',
        },
        // Hali javobsiz — baribir shu kanalning savoli emas.
        {
          direction: 'in',
          text: 'rahmat',
          sentAt: at(28),
          byAi: false,
          channel: 'kabinet',
        },
      ],
    );
    expect(m.pending).toBe('qancha bo‘ladi?');
    expect(m.history).toEqual([
      { role: 'user', text: "(Instagram'da) 3 ta gilam, Yunusobod 4" },
      {
        role: 'assistant',
        text: "(Operator, Instagram'da) Ertaga olib ketamiz",
      },
      { role: 'user', text: '(Kabinetda) rahmat' },
    ]);
    // Manzil va son mijoz so'zi — belgisiz.
    expect(m.customerText).toBe('3 ta gilam, Yunusobod 4\nrahmat');
    expect(m.operatorSaid).toEqual(['Ertaga olib ketamiz']);
  });

  it('model tarix belgisini ko‘chirsa — mijozga bormaydi', () => {
    expect(withoutTurnMark("(Operator, Instagram'da) Ertaga boramiz")).toBe(
      'Ertaga boramiz',
    );
    expect(withoutTurnMark('(taxminan) 3 kun')).toBe('(taxminan) 3 kun');
  });

  it('eski javobsiz xabarlar savolga qo‘shilmaydi (shablon javobdan keyin)', () => {
    const m = buildChatMemory(
      [
        { direction: 'in', text: 'eski savol', sentAt: at(0), byAi: false },
        { direction: 'in', text: 'yangi savol', sentAt: at(29), byAi: false },
      ],
      now,
    );
    expect(m.pending).toBe('yangi savol');
  });
});

describe('mijoz boti AI — sotuvchi uslubi ikkala kanalda', () => {
  it('Telegram promptida ham e‘tiroz va keyingi qadam qoidalari bor', () => {
    const tg = systemPrompt(facts());
    expect(tg).toContain('ENG YAXSHI sotuvchisisiz');
    expect(tg).toMatch(/E'TIBOR[\s\S]*FOYDA[\s\S]*TAKLIF/);
    expect(tg).toContain("E'TIROZ — «qimmat», «boshqa joyda arzon»");
    expect(tg).toMatch(/Raqobatchini yomonlamang/);
    expect(systemPrompt(facts({ continuing: true }))).toContain(
      'SUHBAT DAVOMI',
    );
  });

  it('Telegram: «operator» niyati — murojaatga belgi va xabar (manba)', () => {
    const bot = readFileSync(
      join(__dirname, '../telegram-bot/telegram-customer-bot.service.ts'),
      'utf8',
    );
    expect(bot).toMatch(/handOff\(companyId, requestId, 'operator'/);
    expect(bot).toMatch(/aiBusy/);
    const chat = readFileSync(
      join(__dirname, '../telegram-bot/telegram-chat.service.ts'),
      'utf8',
    );
    expect(chat).toContain("type: 'bot_ai_handoff'");
  });
});

describe('mijoz boti AI — murojaat faqat kerak bo‘lsa (Telegram)', () => {
  const r = (intent: string, extra: object = {}) =>
    ({ intent, estimate: null, order: null, ...extra }) as never;
  it('xizmat savoli (holat, to‘lov, aloqa, salom) — murojaat yo‘q', () => {
    for (const i of ['answer', 'orders', 'pay', 'contact']) {
      expect(leadNeedOf(r(i))).toBeNull();
    }
  });
  it('sotuv qiziqishi — buyurtma, narxlar, taxmin, qoralama', () => {
    expect(leadNeedOf(r('order'))).toBe('sales');
    expect(leadNeedOf(r('prices'))).toBe('sales');
    expect(leadNeedOf(r('answer', { estimate: { total: 1 } }))).toBe('sales');
  });
  it('yangi odamning savoli — sotuv; salom/rahmat — emas; mavjud mijozniki — xizmat', () => {
    const q = (question: string, existingCustomer: boolean) =>
      leadNeedOf(r('answer'), { existingCustomer, question });
    expect(q('Gilam yuvasizlarmi?', false)).toBe('sales');
    expect(q('Rahmat', false)).toBeNull();
    expect(q('Assalomu alaykum', false)).toBeNull();
    expect(q('Gilam yuvasizlarmi?', true)).toBeNull();
    // Mehmonning «buyurtmam qayerda?» — xizmat (raqam so'raladi), sotuv emas.
    expect(leadNeedOf(r('orders'), { existingCustomer: false })).toBeNull();
  });

  it('odam kerak — operator, AI javob bera olmadi, chegara, AI o‘chiq', () => {
    expect(leadNeedOf(r('operator'))).toBe('human');
    expect(leadNeedOf('unavailable')).toBe('human');
    expect(leadNeedOf('limit')).toBe('human');
    expect(leadNeedOf(null)).toBe('human');
  });
});

describe('mijoz boti AI — to‘lov va mijoz holati', () => {
  it('to‘lamoqchi — «Hisobim» emas, to‘g‘ridan-to‘g‘ri to‘lash tugmalari', () => {
    const pay = [[{ text: '💳 № 151: 268 000', callback_data: 'pay:o1' }]];
    const rows = buttonsFor(
      { answer: 'x', intent: 'pay', estimate: null, order: null },
      { orderingEnabled: true, canPayOnline: true },
      true,
      pay,
    );
    expect(rows).toEqual(pay);
  });
  it('summa yakuniy emas — to‘lov keyin deyiladi; doimiy mijoz belgisi', () => {
    const text = factsText(
      facts({
        customer: {
          name: 'Sardor',
          debt: 0,
          hasOpenRequest: false,
          hasSavedLocation: true,
          completedOrders: 4,
          openOrders: [
            {
              orderNumber: 151,
              status: 'Yuvilmoqda',
              itemCount: 3,
              remaining: 268000,
              payable: false,
            },
            {
              orderNumber: 152,
              status: 'Tayyor',
              itemCount: 1,
              remaining: 60000,
              payable: true,
            },
          ],
        },
      }),
    );
    expect(text).toContain('summa hali yakuniy emas');
    expect(text).toContain('onlayn to‘lash mumkin');
    expect(text).toContain('Doimiy mijoz');
  });
});

describe('mijoz boti AI — buyurtma raqami «№ 12»', () => {
  it('«#619» va «№619» — «№ 619» ga keltiriladi', () => {
    const j = judgeCustomerAnswer(
      { answer: '#151 yuvilmoqda, №151 tez orada tayyor', intent: 'orders' },
      facts(),
      'buyurtmam qani',
    );
    expect('reply' in j && j.reply.answer).toBe(
      '№\u00a0151 yuvilmoqda, №\u00a0151 tez orada tayyor',
    );
  });
});

describe('mijoz boti AI — bir xil taxmin qayta chiqmaydi', () => {
  it('oldingi javobda o‘sha hisob bo‘lsa — karta yo‘q, o‘lcham o‘zgarsa — bor', () => {
    const raw = {
      answer: 'Odatda 3 ish kuni ichida tayyor bo‘ladi.',
      intent: 'answer',
      estimateServiceId: 'svc-carpet',
      widthM: 3,
      lengthM: 4,
      count: 1,
    };
    const prior =
      "Narx\n(Taxminiy hisob: Gilam yuvish — 3 × 4 = 12 m² × 15 000 so'm ≈ 180 000 so'm)";
    const j = judgeCustomerAnswer(
      raw,
      facts(),
      'qachon tayyor?',
      '3x4 gilam\nqachon tayyor?',
      prior,
    );
    expect('reply' in j && j.reply.estimate).toBeNull();
    const j2 = judgeCustomerAnswer(
      raw,
      facts(),
      'qachon tayyor?',
      '3x4 gilam\nqachon tayyor?',
      '',
    );
    expect('reply' in j2 && j2.reply.estimate?.total).toBe(180000);
  });
});

describe('mijoz boti AI — mijoz yuborgan ochiq so‘rovni biladi', () => {
  const base = {
    sentAt: 'bugun 14:20',
    services: ['Gilam yuvish'],
    mode: 'workshop' as const,
    when: 'tomorrow' as const,
    address: 'Chilonzor 9',
    comment: '2 ta gilam',
    talked: false,
    attempts: 0,
    callbackAt: null,
  };
  it('nima yuborgani va holati — bitta qatorda', () => {
    const t = requestFactsText(base);
    expect(t).toContain('bugun 14:20');
    expect(t).toContain('xizmat: Gilam yuvish');
    expect(t).toContain('olib ketish: ertaga');
    expect(t).toContain('manzil: Chilonzor 9');
    expect(t).toContain("hali qo'ng'iroq qilmagan");
  });
  it('holat: javob bermadi / qayta qo‘ng‘iroq / gaplashilgan', () => {
    expect(requestFactsText({ ...base, attempts: 2 })).toContain('2 marta');
    expect(requestFactsText({ ...base, callbackAt: 'ertaga 10:00' })).toContain(
      'ertaga 10:00',
    );
    expect(requestFactsText({ ...base, talked: true })).toContain('gaplashgan');
  });
  it('factsText — so‘rov tafsiloti promptga tushadi', () => {
    const f = facts();
    const text = factsText({
      ...f,
      customer: { ...f.customer!, hasOpenRequest: true, openRequest: base },
    });
    expect(text).toContain("MIJOZNING OCHIQ SO'ROVI");
  });
  it('Toshkent vaqti so‘z bilan', () => {
    const now = new Date('2026-11-22T09:00:00Z'); // 14:00 Toshkent
    expect(tashkentWhenText(new Date('2026-11-22T04:30:00Z'), now)).toBe(
      'bugun 09:30',
    );
    expect(tashkentWhenText(new Date('2026-11-21T13:05:00Z'), now)).toBe(
      'kecha 18:05',
    );
    expect(tashkentWhenText(new Date('2026-11-23T05:00:00Z'), now)).toBe(
      'ertaga 10:00',
    );
    expect(tashkentWhenText(new Date('2026-11-25T05:00:00Z'), now)).toBe(
      '25-noyabr 10:00',
    );
  });
});

describe('mijoz boti AI — ochiq so‘rovi bor mijoz', () => {
  const withOpen = () => {
    const f = facts();
    return { ...f, customer: { ...f.customer!, hasOpenRequest: true } };
  };
  it('«Buyurtma berish» tugmasi yo‘q — takror so‘rov ochilmasin', () => {
    const rows = buttonsFor(
      { answer: 'x', intent: 'order', estimate: null, order: null },
      withOpen(),
      true,
    );
    expect(rows.flat().map((b) => b.callback_data)).not.toContain('ai:order');
  });
  it('«Yuborish ni bosing» / «belgiladim» — rad (karta yo‘q, AI hech narsa yozmaydi)', () => {
    const j1 = judgeCustomerAnswer(
      {
        answer: 'Manzilni yozdim, kartadagi «Yuborish» ni bosing.',
        intent: 'order',
      },
      withOpen(),
      'manzil o‘zgardi',
    );
    expect('reject' in j1 && j1.reject).toBe('open_request');
    const j2 = judgeCustomerAnswer(
      { answer: 'Manzilni Yunusobod deb belgiladim.', intent: 'order' },
      withOpen(),
      'manzil o‘zgardi, Yunusobod',
    );
    expect('reject' in j2 && j2.reject).toBe('claim');
  });
  it('qo‘shimcha ma‘lumot operatorga yetkaziladi (manba)', () => {
    const src = readFileSync(
      join(__dirname, '../telegram-bot/telegram-customer-bot.service.ts'),
      'utf8',
    );
    expect(src).toMatch(/reply\.hadOpenRequest[\s\S]{0,200}notifyOperator/);
  });
});

// Audit 2026-11-30 (rahbar: «murojaatni yaxshi qilmayapti, eski chatlar va
// mijozning holatidan kelib chiqib javob berishda qiynalyapti»).
describe('mijoz boti AI — murojaat va mijoz tarixi', () => {
  const now = new Date('2026-11-30T09:00:00Z');
  const day = (n: number) => new Date(now.getTime() - n * 86_400_000);

  it('ism: familiya emas, aka/opa taxmin qilinmaydi', () => {
    const p = systemPrompt(facts());
    expect(p).toMatch(/familiya EMAS/);
    expect(p).toMatch(/jinsni ismdan TAXMIN QILMANG/);
  });

  it('messenjerdagi ism bazadagi ism yonida turadi', () => {
    const t = factsText(facts({ profileName: 'Sardor' }));
    expect(t).toMatch(
      /MIJOZ: Sardor \(bazadagi yozuv.*Telegram'dagi ismi: Sardor/,
    );
    const guest = factsText(facts({ customer: null, profileName: 'Malika' }));
    expect(guest).toMatch(/raqami ulanmagan, Telegram'dagi ismi: Malika/);
  });

  it('oxirgi buyurtma va yopilgan murojaat ma’lumotga tushadi', () => {
    const base = facts().customer!;
    const t = factsText(
      facts({
        customer: {
          ...base,
          completedOrders: 2,
          lastOrder: {
            orderNumber: 41,
            completedAt: '12-noyabr',
            services: ['Gilam yuvish'],
            itemCount: 3,
            total: 180000,
          },
          lastRequest: { at: '20-noyabr', status: 'declined', reason: 'price' },
        },
      }),
    );
    expect(t).toContain(
      "OXIRGI BUYURTMASI: № 41, 12-noyabr yakunlangan — Gilam yuvish; 3 ta buyum; 180 000 so'm",
    );
    expect(t).toMatch(
      /OLDINGI MUROJAATI \(ichki — mijozga AYTMANG.*voz kechgan — sabab: narx/,
    );
  });

  it('ochiq so‘rov bo‘lsa eski yopilgan murojaat ko‘rsatilmaydi', () => {
    const base = facts().customer!;
    const t = factsText(
      facts({
        customer: {
          ...base,
          hasOpenRequest: true,
          lastRequest: { at: '20-noyabr', status: 'unreachable', reason: null },
        },
      }),
    );
    expect(t).not.toContain('OLDINGI MUROJAATI');
  });

  it('oxirgi buyurtma summasi — asosli raqam (javobda aytish mumkin)', () => {
    const base = facts().customer!;
    const f = facts({
      customer: {
        ...base,
        lastOrder: {
          orderNumber: 41,
          completedAt: '12-noyabr',
          services: ['Gilam yuvish'],
          itemCount: 3,
          total: 180000,
        },
      },
    });
    const j = judgeCustomerAnswer(
      {
        answer:
          "O'tgan safar № 41 da 180 000 so'mlik gilam yuvdirgan edingiz — bu safar ham gilammi?",
        intent: 'answer',
      },
      f,
      'salom, yana gilam bor',
    );
    expect('reply' in j).toBe(true);
  });

  it('avvalgi suhbat: faqat mazmunli mijoz gaplari, sanasi bilan, oxirgi 6 ta', () => {
    const rows = [
      { text: 'Assalomu alaykum', sentAt: day(30) },
      { text: 'Rahmat', sentAt: day(29) },
      ...Array.from({ length: 8 }, (_, i) => ({
        text: `savol ${i + 1}`,
        sentAt: day(20 - i),
      })),
    ];
    const lines = pastChatText(rows, now);
    expect(lines).toHaveLength(6);
    expect(lines[0]).toMatch(/: savol 3$/);
    expect(lines.join('\n')).not.toMatch(/Assalomu|Rahmat/);
    expect(lines[0]).not.toMatch(/\d{2}:\d{2}/);
  });

  it('avvalgi suhbat ma’lumotda — eski narx va’da emasligi aytiladi', () => {
    const t = factsText(facts({ pastChat: ['10-noyabr: 3 ta gilam bor edi'] }));
    expect(t).toMatch(/AVVALGI SUHBATDAN.*eski narx yoki muddat va'da emas/);
    expect(t).toContain('- 10-noyabr: 3 ta gilam bor edi');
  });
});

// Rahbar (2026-11-30): «muomala madaniyati o'xshamayapti, doim «gilam bo'yicha
// savolingiz…» deb oxirida aytib qo'yyapti», sexda/joyida va narxni chiroyli
// aytolmayapti.
describe('mijoz boti AI — muomala va uslub', () => {
  it('oxiridagi umumiy «savolingiz bo‘lsa» gapi olib tashlanadi', () => {
    expect(
      withoutFillerClosing(
        "Gilam yuvish 1 m² — 15 000 so'm. Gilam bo'yicha savolingiz bo'lsa, bemalol yozing!",
      ),
    ).toBe("Gilam yuvish 1 m² — 15 000 so'm.");
    expect(withoutFillerClosing('Ha, yuvamiz. Yana savollaringiz bormi?')).toBe(
      'Ha, yuvamiz.',
    );
    expect(
      withoutFillerClosing('Да, стираем. Если остались вопросы — пишите!'),
    ).toBe('Да, стираем.');
  });

  it('aniq keyingi savol va yolg‘iz gap tegilmaydi; ro‘yxat qatorlari saqlanadi', () => {
    expect(withoutFillerClosing('Ha, yuvamiz. O‘lchami taxminan qancha?')).toBe(
      'Ha, yuvamiz. O‘lchami taxminan qancha?',
    );
    expect(withoutFillerClosing('Savolingiz bo‘lsa yozing.')).toBe(
      'Savolingiz bo‘lsa yozing.',
    );
    const list =
      "Narxlarimiz:\n• Gilam yuvish — 1 m² uchun 15 000 so'm\n• Parda — 1 kg uchun 20 000 so'm\nAniq summa o'lchangandan keyin. Savolingiz bo'lsa yozing.";
    expect(withoutFillerClosing(list)).toBe(
      "Narxlarimiz:\n• Gilam yuvish — 1 m² uchun 15 000 so'm\n• Parda — 1 kg uchun 20 000 so'm\nAniq summa o'lchangandan keyin.",
    );
  });

  it('judge: javob umumiy gapsiz chiqadi', () => {
    const j = judgeCustomerAnswer(
      {
        answer:
          "Ha, gilam yuvamiz. Gilam bo'yicha boshqa savolingiz bo'lsa, yozing.",
        intent: 'answer',
      },
      facts(),
      'gilam yuvasizlarmi',
    );
    expect('reply' in j && j.reply.answer).toBe('Ha, gilam yuvamiz.');
  });

  it('prompt: «usta» emas «yuvuvchi»; olib ketib/joyida mijoz tilida; narx ro‘yxat bo‘lib', () => {
    const p = systemPrompt(facts());
    expect(p).toMatch(/«usta» DEMANG — «yuvuvchi»/);
    expect(p).not.toMatch(/usta uy/);
    expect(p).toMatch(/RO'YXATNI TIZIM YOZADI/);
    expect(p).not.toMatch(/6 qator/);
    expect(p).toMatch(/UMUMIY gap QO'SHMANG/);
    expect(p).toMatch(/olib ketib yuvish — olib ketamiz/);
  });

  it('namunalarda raqam yo‘q — model narxni faqat MA’LUMOT dan oladi', () => {
    const p = systemPrompt(facts());
    const examples = p.slice(p.indexOf('NAMUNA'), p.indexOf("MA'LUMOT:\n<<<"));
    const shots = examples.split('\n').filter((l) => l.startsWith('  Mijoz:'));
    expect(shots.length).toBeGreaterThanOrEqual(3);
    for (const l of shots) expect(l).not.toMatch(/\d/);
  });
});

// Rahbar (2026-12-01): «tezkor va standart farqini mijozga chiroyli
// tushuntirish ishlayaptimi?» — AI tezkor haqida hech narsa bilmasdi.
describe('mijoz boti AI — tezkor va standart', () => {
  it('ma’lumot: tezkor muddati standart bilan yonma-yon, narx aytilmaydi', () => {
    const t = factsText(facts({ leadDays: 3, expressLeadDays: 1 }));
    expect(t).toContain(
      'Tezkor xizmat (faqat olib ketib yuvishda): bor — odatda buyum olingandan keyin 1 ish kuni ichida; standart — buyum olingandan keyin 3 ish kuni ichida; tezkor narxini operator tasdiqlaydi.',
    );
    expect(
      expressFactsText({ leadDays: 1, expressLeadDays: 0, services: SERVICES }),
    ).toContain('odatda buyum olingan kuni');
  });

  it('tezkor standartdan tez emas, muddat o‘chiq yoki faqat joyida — «operator aniqlaydi»', () => {
    const none =
      "Tezkor xizmat: ma'lumot yo'q — so'ralsa operator aniqlaydi (intent operator)";
    expect(
      expressFactsText({ leadDays: 2, expressLeadDays: 2, services: SERVICES }),
    ).toBe(none);
    expect(
      expressFactsText({
        leadDays: null,
        expressLeadDays: null,
        services: SERVICES,
      }),
    ).toBe(none);
    const onSiteOnly = SERVICES.map((s) => ({
      ...s,
      workshop: false,
      onSite: true,
    }));
    expect(
      expressFactsText({
        leadDays: 3,
        expressLeadDays: 1,
        services: onSiteOnly,
      }),
    ).toBe(none);
  });

  it('muddatlarni solishtirgan javob o‘tadi; o‘ylab topilgan muddat yoki foiz — rad', () => {
    const f = facts({ leadDays: 3, expressLeadDays: 1 });
    const ok = judgeCustomerAnswer(
      {
        answer:
          "Standart — odatda 3 ish kunida, tezkor — 1 ish kunida tayyor bo'ladi. Tezkor narxini operator tasdiqlaydi.",
        intent: 'answer',
      },
      f,
      'tezkor bilan standartning farqi nima?',
    );
    expect('reply' in ok).toBe(true);
    const bad = judgeCustomerAnswer(
      { answer: 'Tezkor 2 soatda tayyor, narxi 30% qimmat.', intent: 'answer' },
      f,
      'tezkor bormi?',
    );
    expect('reject' in bad && bad.reject).toBe('numbers');
  });

  it('mijozning tezkor / shoshilinch buyurtmasi belgilanadi', () => {
    const base = facts().customer!;
    const t = factsText(
      facts({
        customer: {
          ...base,
          openOrders: [{ ...base.openOrders[0], express: true, urgent: true }],
        },
      }),
    );
    expect(t).toMatch(
      /№ 151 \(tezkor\) \(shoshilinch — navbatda birinchi\) — Yuvilmoqda/,
    );
  });

  it('prompt: farqi muddat va narxda, narxsiz tezkor narxi aytilmaydi, «qilib qo‘ydim» yo‘q', () => {
    const p = systemPrompt(facts({ leadDays: 3, expressLeadDays: 1 }));
    expect(p).toMatch(/TEZKOR va STANDART/);
    expect(p).toMatch(/narxni o'zingiz AYTMANG/);
    expect(p).toMatch(/«tezkor qilib qo'ydim» DEMANG/);
  });

  // Rahbar (2026-12-01): tezkor yo'q korxonada ham AI tarif shablonini
  // qo'llab «Tezkor — narxni operator tasdiqlaydi» degan qator chiqargan.
  it('prompt: tezkor ma’lumoti yo‘q korxonada tarif qoidasi umuman yo‘q', () => {
    const p = systemPrompt(facts());
    expect(p).not.toMatch(/TEZKOR va STANDART/);
    expect(p).not.toMatch(/ikki xil tarif bor/);
    expect(p).toMatch(/TEZKOR so'ralsa .* operator aniqlaydi/);
  });
});

// Rahbar (2026-12-01): «tezkor uchun xizmatlarga alohida narx … sotuvchi
// narxlar haqida gap ketganda bizda tezkor standart yuvish bor, narxi
// mana buncha deb aytsin».
describe('mijoz boti AI — tezkor so‘rov va sotuvchi tartibi', () => {
  const order = {
    answer: 'So‘rovni tasdiqlang.',
    intent: 'order',
    orderMode: 'workshop',
    orderType: 'express',
    orderServiceIds: ['svc-carpet'],
    orderWhen: 'tomorrow',
    orderAddress: '',
  };

  it('mijoz o‘zi tezkor desa — izoh boshida belgi; model taxmini yetmaydi', () => {
    expect(
      judgeOrderPrefill(
        order,
        facts(),
        'ertaga 2 ta gilamni tezkor olib keting',
      )!.comment,
    ).toBe('TEZKOR so‘raldi. ertaga 2 ta gilamni tezkor olib keting');
    expect(
      judgeOrderPrefill(order, facts(), 'ertaga 2 ta gilamni olib keting')!
        .comment,
    ).toBe('ertaga 2 ta gilamni olib keting');
  });

  it('prompt: avval ikki tarif, keyin farqi, keyin narxlar — xizmat nomi bilan', () => {
    const p = systemPrompt(
      facts({
        services: SERVICES.map((s) =>
          s.id === 'svc-carpet' ? { ...s, expressPrice: 22000 } : s,
        ),
      }),
    );
    expect(p).toMatch(/Bizda ikki xil tarif bor: standart va tezkor/);
    expect(p).toMatch(
      /\(1\) «Bizda ikki xil tarif bor: standart va tezkor\.» .*\(2\) farqi/,
    );
    expect(p).toMatch(/«• Gilam, standart — 1 m² uchun … so'm»/);
  });

  // Rahbar (2026-12-01): «boshida nimani narxi ekanini aytmagan — gilammi,
  // palosmi, divanmi». Buyum aytilmagan savolga — nomli ro'yxat va savol.
  it('prompt: har narx yonida xizmat nomi; buyum aytilmasa — ro‘yxat va taklif', () => {
    const p = systemPrompt(facts());
    expect(p).toMatch(/HAR narx yonida XIZMAT NOMI/);
    expect(p).toMatch(/Qaysi buyumingizni tozalab beraylik\?/);
    expect(p).toMatch(/ko'pi bilan BITTA yangi tushuncha/);
    expect(p).not.toMatch(/MAJBURIY/);
  });
});

describe('mijoz boti AI — tezkor narxi katalogdan', () => {
  const priced = SERVICES.map((s) =>
    s.id === 'svc-carpet' ? { ...s, expressPrice: 22000 } : s,
  );

  it('XIZMATLAR: standart va tezkor narx yonma-yon; «Tezkor xizmat» narxni ro‘yxatga yo‘llaydi', () => {
    const t = factsText(
      facts({ services: priced, leadDays: 3, expressLeadDays: 1 }),
    );
    expect(t).toContain(
      "Gilam yuvish (olib ketib yuvish — olib ketamiz) — standart 15 000 so'm/m² · tezkor: 22 000 so'm/m²",
    );
    // Tezkor narxi yo'q xizmat — eskicha, «standart» so'zisiz.
    expect(t).toMatch(
      /Ko'rpa yuvish \(olib ketib yuvish — olib ketamiz\) — 40 000 so'm/,
    );
    expect(t).toContain('narxi — XIZMATLAR dagi «tezkor:» narx');
    expect(t).not.toContain('tezkor narxini operator tasdiqlaydi');
  });

  it('muddat o‘chiq, lekin narx bor — narx aytiladi, muddatni operator aytadi', () => {
    const t = expressFactsText({
      leadDays: null,
      expressLeadDays: null,
      services: priced,
    });
    expect(t).toMatch(
      /^Tezkor xizmat \(faqat olib ketib yuvishda\): bor — muddatini operator aytadi; narxi — XIZMATLAR/,
    );
  });

  it('tezkor narxini aytgan javob o‘tadi (raqam ma’lumotda bor)', () => {
    const r = judgeCustomerAnswer(
      {
        answer:
          "Gilam yuvish: standart — 1 m² uchun 15 000 so'm, tezkor — 1 m² uchun 22 000 so'm.",
        intent: 'prices',
      },
      facts({ services: priced, leadDays: 3, expressLeadDays: 1 }),
      'tezkor qancha turadi?',
    );
    expect('reply' in r).toBe(true);
  });

  it('taxmin: tezkor so‘ralsa tezkor narxda, joyida yoki narxsiz xizmatda — standart', () => {
    const base = {
      estimateServiceId: 'svc-carpet',
      widthM: 3,
      lengthM: 4,
      count: 1,
    };
    const e = estimateTotal({ ...base, orderType: 'express' }, priced)!;
    expect(e.unitPrice).toBe(22000);
    expect(e.total).toBe(264000);
    expect(e.serviceName).toBe('Gilam yuvish (tezkor)');
    expect(
      estimateTotal({ ...base, orderType: 'none' }, priced)!.unitPrice,
    ).toBe(15000);
    expect(
      estimateTotal({ ...base, orderType: 'express' }, SERVICES)!.unitPrice,
    ).toBe(15000);
  });
});

describe('mijoz boti AI — sotuvdan tashqari bilim (qarz, Kabinet, sifat, korxona)', () => {
  const customer = facts().customer!;

  it('tajriba yildan hisoblanadi; yil ham, yillar soni ham ma’lumotda — javob rad etilmaydi', () => {
    const now = new Date('2026-12-01T10:00:00Z');
    expect(experienceOf(2015, now)).toEqual({ since: 2015, years: 11 });
    expect(experienceOf(2026, now)).toEqual({ since: 2026, years: 0 });
    expect(experienceOf(2030, now)).toBeNull();
    expect(experienceOf(null, now)).toBeNull();
    const text = factsText(facts({ experience: { since: 2015, years: 11 } }));
    expect(text).toContain('Tajriba: 2015-yildan beri ishlaydi (11 yil)');
    expect(
      ungroundedNumbers(
        'Biz 2015-yildan beri, 11 yildan beri ishlaymiz.',
        text,
      ),
    ).toEqual([]);
  });

  it('tajriba kiritilmagan — AI yil yoki raqam aytmasligi aytiladi', () => {
    expect(factsText(facts())).toContain(
      'Tajriba (necha yildan beri ishlaydi): kiritilmagan — yil yoki raqam aytmang',
    );
  });

  it('mo‘ljal, xarita, tarmoqlar va mijozlar bahosi — korxona bo‘limida', () => {
    const text = factsText(
      facts({
        landmark: 'Chilonzor bozori yonida',
        hasMapPoint: true,
        socials: ['Instagram', 'Telegram'],
        rating: { avg: 4.8, count: 126 },
      }),
    );
    expect(text).toContain("Mo'ljal: Chilonzor bozori yonida");
    expect(text).toContain('Xaritadagi joy: bor — «📞 Aloqa»');
    expect(text).toContain('Ijtimoiy tarmoqlar: Instagram, Telegram');
    expect(text).toContain(
      'Mijozlar bahosi (oxirgi 12 oy): 4,8 / 5 — 126 ta baho',
    );
    expect(
      ungroundedNumbers('Mijozlarimiz bahosi 4.8 — 126 ta baho.', text),
    ).toEqual([]);
  });

  it('qarz muddati va kechikishi — raqamlari bilan; onlayn bo‘lsa intent pay', () => {
    const text = factsText(
      facts({
        customer: {
          ...customer,
          debt: 120000,
          debtDue: '20-noyabr 2026',
          debtOverdueDays: 11,
        },
      }),
    );
    expect(text).toContain(
      "Yopilgan buyurtmalar qarzi: 120 000 so'm · to'lash muddati: 20-noyabr 2026 (muddati o'tgan — 11 kun) — onlayn to‘lash mumkin (intent pay",
    );
    expect(
      ungroundedNumbers('Qarzingiz 120 000 so‘m, muddati 11 kun o‘tgan.', text),
    ).toEqual([]);
  });

  it('yo‘riqnoma — tugma nomlari botdagi bilan bir xil, faqat Telegram’da', () => {
    const lines = howToLines(facts({ hasPortfolio: true })).join('\n');
    for (const btn of [
      '«🧺 Buyurtma berish»',
      '«📦 Buyurtmalarim»',
      '«💳 Hisobim»',
      '«📍 Manzilim»',
      '«📖 Yordam»',
      '«⚠️ Shikoyat qilish»',
      '«💰 Narxlar»',
    ]) {
      expect(lines).toContain(btn);
    }
    expect(factsText(facts())).toContain('BOT VA KABINETDA QANDAY QILINADI');
    expect(factsText(facts({ channel: 'instagram' }))).not.toContain(
      'BOT VA KABINETDA QANDAY QILINADI',
    );
  });

  it('Kabinet bor — pastki menyu tugmalari aytilmaydi, bo‘limlar Kabinetniki', () => {
    const f = facts({ cabinet: true, hasPortfolio: true });
    const lines = howToLines(f).join('\n');
    expect(lines).toContain('«Kabinet» tugmasi');
    expect(lines).toContain('«Buyurtmalar»');
    for (const old of ['«📦', '«💳', '«🧺', '«📍', '«📖', '«💰'])
      expect(systemPrompt(f)).not.toContain(old);
    expect(howToLines({ ...f, customer: null }).join('\n')).toContain(
      'Telegram raqami bilan kirish',
    );
  });

  it('yo‘q funksiya aytilmaydi: Kabinet, onlayn to‘lov, «Ishlarimiz» — faqat bor bo‘lsa', () => {
    const lines = howToLines(
      facts({ cabinet: false, canPayOnline: false, hasPortfolio: false }),
    ).join('\n');
    expect(lines).not.toContain('Kabinet (mini ilova)');
    expect(lines).not.toContain('Click');
    expect(lines).toContain("Onlayn to'lov yo'q — naqd");
    expect(lines).not.toContain('Ishlarimiz');
  });

  it('raqam ulanmagan mehmon — avval raqam ulash yo‘li', () => {
    expect(howToLines(facts({ customer: null })).join('\n')).toContain(
      '«📱 Raqamni ulashish»',
    );
  });

  it('prompt: shikoyat, sifat, korxona, qarz va yo‘riqnoma qoidalari bor', () => {
    const p = systemPrompt(facts());
    expect(p).toMatch(
      /SHIKOYAT .*Qayta yuvish, chegirma, pul qaytarish yoki tovonni O'ZINGIZ va'da qilmang/,
    );
    expect(p).toMatch(/SIFAT savoli .*«100% ketadi»/);
    expect(p).toMatch(
      /KORXONA haqida .*Tajriba «kiritilmagan» bo'lsa — yil yoki raqam aytmang/,
    );
    expect(p).toMatch(/QARZ va TO'LOV yo'li .*karta raqamiga o'tkazma/);
    expect(p).toContain('«BOT VA KABINETDA QANDAY QILINADI» blokidan');
    const ig = systemPrompt(facts({ channel: 'instagram' }));
    expect(ig).not.toContain('«BOT VA KABINETDA QANDAY QILINADI» blokidan');
    expect(ig).not.toContain('«⚠️ Shikoyat qilish»');
  });
});

describe('mijoz boti AI — korxona yozmagan sifat ishontirishi rad etiladi', () => {
  const raw = (answer: string) => ({
    answer,
    intent: 'answer',
    estimateServiceId: 'none',
    estimateWidth: 0,
    estimateLength: 0,
    estimateQty: 0,
  });

  it('jonli sinovdagi javob — «xavfsiz vositalar, rangga zarar yetmaydi» — qayta yozdiriladi', () => {
    const answer =
      'Biz xavfsiz vositalar bilan ishlaymiz, rangga zarar yetmaydi. Yuvuvchi ko‘rib aytadi.';
    expect(ungroundedAssurances(answer, facts())).toEqual([
      'xavfsiz vosita',
      'rang va buyum buzilmaydi',
    ]);
    const j = judgeCustomerAnswer(
      raw(answer) as never,
      facts(),
      'rangi o‘chib qolmaydimi?',
    );
    expect('reject' in j && j.reject).toBe('assurance');
    expect(CUSTOMER_AI_RETRYABLE).toContain('assurance');
    expect(retryInstruction('assurance', 'kafolat · …')).toContain('kafolat');
  });

  it('korxona o‘zi yozgan bo‘lsa (tavsif yoki savol-javob) — o‘tadi', () => {
    const f = facts({
      faq: [
        {
          q: 'Rangi o‘chmaydimi?',
          a: 'Rangni saqlaydigan vosita ishlatamiz, zarar yetmaydi.',
        },
      ],
    });
    expect(
      ungroundedAssurances(
        'Rangga zarar yetmaydi, rangni saqlaydigan vosita ishlatamiz.',
        f,
      ),
    ).toEqual([]);
  });

  it('inkor yoki operatorga yo‘llash — da’vo emas', () => {
    for (const a of [
      'Kafolat haqida operator aniq aytadi.',
      'Natija dog‘ turiga bog‘liq — yuvuvchi ko‘rib aytadi.',
      'Bolalar uchun xavfsizmi — buni operator aniqlab beradi.',
    ]) {
      expect(ungroundedAssurances(a, facts())).toEqual([]);
    }
  });

  it('ruscha va kirill da’volar ham ushlanadi', () => {
    expect(
      ungroundedAssurances('Ковёр не сядет, гарантируем результат.', facts()),
    ).toEqual(['kirishmaydi', 'kafolat']);
    expect(
      ungroundedAssurances('Ювилгандан кейин ҳид қолмайди.', facts()),
    ).toEqual(['hid qolmaydi']);
  });
});

// Rahbar (2026-12-01): «Sizlarda narx qanday» → «Standart — 1 m² uchun
// 12 000 so'm» — qaysi buyum ekani aytilmagan.
describe('mijoz boti AI — narx xizmat nomisiz yuborilmaydi', () => {
  it('nomsiz katalog narxi — topiladi; nom bor yoki narx yo‘q — o‘tadi', () => {
    expect(unnamedPrice("Standart — 1 m² uchun 15 000 so'm", SERVICES)).toBe(
      true,
    );
    expect(
      unnamedPrice("Gilam yuvish — 1 m² uchun 15 000 so'm", SERVICES),
    ).toBe(false);
    expect(unnamedPrice("Gilamingiz uchun: 1 m² — 15000 so'm", SERVICES)).toBe(
      false,
    );
    expect(unnamedPrice("Ko‘rpa — donasi 40 000 so'm", SERVICES)).toBe(false);
    expect(unnamedPrice('Ish vaqti 09:00–19:00', SERVICES)).toBe(false);
    // Mijoz o'zi aytgan: «3x4 gilam qancha?» — javobda takror shart emas.
    expect(
      unnamedPrice("1 m² — 15 000 so'm", SERVICES, '3x4 gilam qancha?'),
    ).toBe(false);
  });

  it('faqat birinchi urinishda va lotin javobida rad etiladi', () => {
    const raw = {
      answer: "Standart — 1 m² uchun 15 000 so'm. Qaysi biri qulay?",
      intent: 'answer',
    };
    const first = judgeCustomerAnswer(
      raw,
      facts(),
      'narx qanday',
      'narx qanday',
      '',
      'uz-latn',
      true,
    );
    expect('reject' in first && first.reject).toBe('unnamed_price');
    const last = judgeCustomerAnswer(
      raw,
      facts(),
      'narx qanday',
      'narx qanday',
      '',
      'uz-latn',
      false,
    );
    expect('reply' in last).toBe(true);
    expect(CUSTOMER_AI_RETRYABLE).toContain('unnamed_price');
  });
});

describe('Kabinet AI suhbati (brauzer)', () => {
  it('chat kaliti mijozniki va Telegram chatidan ajraladi', () => {
    const id = kabinetChatId('11111111-1111-1111-1111-111111111111');
    expect(id.length).toBeLessThanOrEqual(64); // ustun varchar(64)
    expect(isKabinetChat(id)).toBe(true);
    expect(isKabinetChat('123456789')).toBe(false);
    expect(isKabinetChat(null)).toBe(false);
  });

  it('prompt: Kabinet yordamchisi, bot tugmalari va bot qoidalari yo‘q', () => {
    const p = systemPrompt(facts({ channel: 'kabinet', cabinet: true }));
    expect(p).toContain('Kabinetidagi');
    expect(p).toContain('KABINETDA QANDAY QILINADI');
    expect(p).not.toContain('Telegram botidagi');
    expect(p).not.toMatch(/💳 Hisobim|📞 Aloqa|📦 Buyurtmalarim/);
    // So'rovni mijoz formada o'zi yuboradi; manzil chatda so'ralmaydi.
    expect(p).toContain('«Buyurtma berish» tugmasini bosib');
    expect(p).toContain("manzilni chatda SO'RAMANG");
  });

  it('tugmalar: niyat → Kabinet ekrani, ko‘pi bilan 2', () => {
    const f = facts();
    expect(kabinetActionsFor({ intent: 'order', estimate: null }, f)).toEqual([
      'order',
    ]);
    expect(kabinetActionsFor({ intent: 'prices', estimate: null }, f)).toEqual([
      'prices',
    ]);
    expect(
      kabinetActionsFor({ intent: 'operator', estimate: null }, f),
    ).toEqual(['contact']);
    // Ochiq so'rov bor — takror «Buyurtma berish» yo'q.
    expect(
      kabinetActionsFor(
        { intent: 'order', estimate: null },
        facts({ customer: { ...f.customer!, hasOpenRequest: true } }),
      ),
    ).toEqual([]);
    // Qabul qilinmaydi — aloqa.
    expect(
      kabinetActionsFor(
        { intent: 'order', estimate: null },
        facts({ orderingEnabled: false }),
      ),
    ).toEqual(['contact']);
  });

  it('«To‘lash» faqat onlayn to‘lov va to‘lanadigan summa bo‘lsa', () => {
    const f = facts();
    const payableOrder = {
      ...facts().customer!,
      openOrders: [
        {
          orderNumber: 1,
          status: 'Tayyor',
          itemCount: 1,
          remaining: 50000,
          payable: true,
        },
      ],
    };
    expect(
      kabinetActionsFor(
        { intent: 'pay', estimate: null },
        facts({ customer: payableOrder }),
      ),
    ).toEqual(['pay']);
    // Buyum hali o'lchanmoqda — to'lab bo'lmaydi, buyurtmalarga.
    expect(kabinetActionsFor({ intent: 'pay', estimate: null }, f)).toEqual([
      'orders',
    ]);
    expect(
      kabinetActionsFor(
        { intent: 'pay', estimate: null },
        facts({ customer: payableOrder, canPayOnline: false }),
      ),
    ).toEqual(['orders']);
  });
});

// Egasi, 2026-12-08: mijoz «solib berasizlarmi?» desa AI narxini ayta olmasdi.
describe('mijoz boti AI — qo‘shimcha xizmatlar', () => {
  const collect = {
    id: 'a-col',
    name: 'Yig‘ib olish',
    price: 1500,
    leg: 'pickup' as const,
  };
  const lay = {
    id: 'a-lay',
    name: 'Solib berish',
    price: 2000,
    leg: 'delivery' as const,
  };
  const services = SERVICES.map((s) =>
    s.id === 'svc-carpet'
      ? {
          ...s,
          expressPrice: 22000,
          onSite: true,
          onSitePrice: 25000,
          addons: [collect, lay],
        }
      : s,
  );
  const f = facts({ services });
  const size = {
    estimateServiceId: 'svc-carpet',
    widthM: 3,
    lengthM: 4,
    count: 1,
  };

  it('ma’lumotda bir xil qo‘shimcha bir qatorda; yo‘q korxonada blok ham, qoida ham yo‘q', () => {
    const two = facts({
      services: [
        ...services,
        { ...services[0], id: 'x', name: 'Ipak gilam yuvish', addons: [lay] },
      ],
    });
    expect(factsText(two)).toContain(
      "- Solib berish: +2 000 so'm/m², haydovchi qaytarib olib kelganda bajaradi — Gilam yuvish, Ipak gilam yuvish",
    );
    expect(systemPrompt(f)).toMatch(/Ikki narxni O'ZINGIZ QO'SHMANG/);
    expect(systemPrompt(facts())).not.toMatch(
      /QO'SHIMCHA XIZMAT —|QO'SHIMCHA XIZMATLAR \(/,
    );
  });

  it('narxini aytgan javob o‘tadi, modelning o‘zi qo‘shgan summasi — yo‘q', () => {
    const judge = (answer: string) =>
      judgeCustomerAnswer(
        { answer, intent: 'prices' },
        f,
        'gilamni solib berasizlarmi?',
      );
    expect(
      'reply' in
        judge(
          "Ha, gilamni solib beramiz — yuvish narxiga 1 m² uchun 2 000 so'm qo'shiladi.",
        ),
    ).toBe(true);
    expect(
      judge("Ha, solib berish bilan gilam 1 m² uchun 17 000 so'm."),
    ).toMatchObject({ reject: 'numbers' });
  });

  it('hisob: mijoz xohlagani qo‘shiladi, o‘zi aytmagani va joyida yuvishda — yo‘q', () => {
    const e = estimateTotal(
      { ...size, addonNames: ['Solib berish', "Yig'ib olish"] },
      services,
      '3x4 gilam, solib ham bering',
    )!;
    expect([e.unitPrice, e.total, e.serviceName]).toEqual([
      17000,
      204000,
      'Gilam yuvish + Solib berish',
    ]);
    const price = (raw: object, text: string) =>
      estimateTotal({ ...size, ...raw }, services, text)!.unitPrice;
    expect(
      price(
        { addonNames: ['Solib berish'], orderType: 'express' },
        'tezkor, solib bering',
      ),
    ).toBe(24000);
    expect(price({ addonNames: ['Solib berish'] }, '3x4 gilam qancha?')).toBe(
      15000,
    );
    expect(price({ addonNames: [] }, 'solib berasizmi?')).toBe(15000);
    expect(
      price(
        { addonNames: ['Solib berish'], orderMode: 'on_site' },
        'joyida, solib bering',
      ),
    ).toBe(25000);
  });

  it('qoralama: rus va kirill so‘zi ham; faqat shu xizmatning qo‘shimchasi', () => {
    const draft = (addonNames: string[], text: string, over: object = {}) =>
      judgeOrderPrefill(
        {
          intent: 'order',
          orderMode: 'workshop',
          orderServiceIds: ['svc-carpet', 'svc-blanket'],
          addonNames,
          ...over,
        },
        f,
        text,
      )!;
    const pick = (addonId: string) => ({ serviceId: 'svc-carpet', addonId });
    expect(
      draft(['Solib berish'], '2 ковра, заберите и постелите потом').addons,
    ).toEqual([pick('a-lay')]);
    expect(
      draft(['Yig‘ib olish'], 'гиламни ўзингиз йиғиб олиб кетинг').addons,
    ).toEqual([pick('a-col')]);
    expect(draft(['Solib berish'], '2 ta gilamni olib keting').addons).toEqual(
      [],
    );
    expect(
      draft(['Solib berish'], 'solib bering, olib keting', {
        orderMode: 'on_site',
      }).addons,
    ).toEqual([]);
    expect(
      draft([], 'tezkor olib keting', { orderType: 'express' }).express,
    ).toBe(true);
  });
});

describe('mijoz AI — bonus va sovg‘a (customerPerks dan)', () => {
  const perks = {
    bonusOn: true,
    cashbackPercent: 3,
    bonus: 45000,
    bonusExpiry: { amount: 45000, at: '2027-01-03T10:00:00.000Z' },
    bonusMaxPercent: 30,
    gifts: [
      {
        id: 'g1',
        rewardType: 'percent',
        rewardValue: 10,
        code: null,
        expiresAt: '2027-01-14T10:00:00.000Z',
      },
      {
        id: 'g2',
        rewardType: 'fixed',
        rewardValue: 20000,
        code: 'KAMOLA20',
        expiresAt: null,
      },
    ],
    debt: 0,
    debtDueAt: null,
  };
  const withPerks = (p: Partial<typeof perks> = {}) =>
    facts({
      customer: { ...facts().customer!, perks: perksForAi({ ...perks, ...p }) },
    });
  const say = (answer: string, f = withPerks()) =>
    judgeCustomerAnswer({ answer, intent: 'answer' }, f, 'bonusim bormi?');

  it('summa, muddat, sovg‘a va promokod ma’lumotda; javobda aytilsa o‘tadi', () => {
    const text = factsText(withPerks());
    expect(text).toContain(
      "Bonusi: 45 000 so'm · shundan 45 000 so'm 3-yanvar 2027 kuni yonadi",
    );
    expect(text).toContain(
      "Sovg'asi: keyingi buyurtmaga 10% chegirma · 14-yanvar 2027 gacha",
    );
    expect(text).toContain(
      "Shaxsiy promokodi: KAMOLA20 — 20 000 so'm chegirma",
    );
    expect(
      say(
        'Sizda 45 000 so‘m bonus bor, 3-yanvar 2027 kuni yonadi. Keyingi buyurtmangizga 10% chegirma ham bor.',
      ),
    ).toHaveProperty('reply');
    // Yo'q chegirma — avvalgidek rad.
    expect(say('Sizga 15% chegirma beramiz.')).toMatchObject({
      reject: 'numbers',
    });
  });

  it('bonus chegarasi (30%) chegirma deb aytilsa — rad, uch tilda', () => {
    for (const answer of [
      'Sizga 30% chegirma bor.',
      'Sizga 30 foizlik chegirma bor.',
      'Сизга 30% чегирма бор.',
      'У вас скидка 30%.',
      'У вас 30%-ная скидка.',
    ])
      expect([answer, say(answer)]).toEqual([
        answer,
        expect.objectContaining({ reject: 'bonus_limit' }),
      ]);
    expect(
      say(
        'Bonusingiz 45 000 so‘m, u buyurtma summasining ko‘pi bilan 30% qismini to‘laydi.',
      ),
    ).toHaveProperty('reply');
  });

  it('haqiqiy model (2026-12-26): to‘g‘ri rad etish qaytarilmaydi, keshbek chegirma emas', () => {
    expect(
      say(
        '30% chegirma bo‘lmaydi: bonus summaning ko‘pi bilan 30% qismini to‘laydi.',
      ),
    ).toHaveProperty('reply');
    expect(say('Нет, это не скидка 30%.')).toHaveProperty('reply');
    // Yonidagi boshqa «emas» va'dani oqlamaydi.
    expect(say('Sizga 30% chegirma, qimmat emas.')).toMatchObject({
      reject: 'bonus_limit',
    });
    expect(say('Sizga 3% chegirma bor.')).toMatchObject({
      reject: 'bonus_limit',
    });
    expect(factsText(withPerks())).toContain('3% i bonusga qaytadi');
  });

  it('bonus summasi katalog narxi bilan bir xil — «narx nomsiz» emas', () => {
    const f = withPerks({
      bonus: SERVICES[0].price,
      bonusExpiry: null,
      gifts: [],
    });
    const answer = "Ha, sizda 15 000 so'm bonus bor.";
    expect(
      judgeCustomerAnswer(
        { answer, intent: 'answer' },
        f,
        'bonusim bormi?',
        undefined,
        '',
        'uz-latn',
        true,
      ),
    ).toHaveProperty('reply');
  });

  it('ruscha javobda «so‘m bonusov» — «сум бонусов»; sovg‘a sharti to‘qilmasin', () => {
    expect(russianMoneyWords('У вас 32 000 so‘m bonusov')).toBe(
      'У вас 32 000 сум бонусов',
    );
    expect(factsText(withPerks({ gifts: [] }))).toContain(
      "Sovg'asi: hozir yo'q",
    );
  });

  it('narxlar ro‘yxati bitta qatorda kelsa — qatorlarga bo‘linadi', () => {
    expect(
      withListLines(
        'Narxi turiga qarab: • Oddiy — 15 000 • Jun — 25 000 • Ipak — 40 000.',
      ),
    ).toBe(
      'Narxi turiga qarab:\n• Oddiy — 15 000\n• Jun — 25 000\n• Ipak — 40 000.',
    );
    expect(withListLines('Oddiy gap.')).toBe('Oddiy gap.');
  });

  it('o‘lchamsiz xabarda hisob — suhbatdagi hamma o‘lcham bilan, aks holda yo‘q', () => {
    const e = (parts: [number, number][]) => ({
      unitType: 'sq_meter',
      parts: parts.map(([widthM, lengthM]) => ({ widthM, lengthM, count: 1 })),
    });
    const talk = '3 ta gilam: 4x5, qolgani 2x3\nErtaga olib keting';
    const check = (parts: [number, number][], q = 'Ertaga olib keting') =>
      groundedEstimate(e(parts) as never, `${talk}\n${q}`, q);
    expect(check([[2, 3]])).toBeNull();
    expect(
      check([
        [4, 5],
        [2, 3],
      ]),
    ).not.toBeNull();
    // O'zi bittasini so'rasa — faqat o'sha.
    expect(check([[2, 3]], '2x3 ning o‘zi qancha?')).not.toBeNull();
  });

  it('korxona haqiqatan 30% aksiya e’lon qilgan bo‘lsa — aytish mumkin', () => {
    const f = {
      ...withPerks(),
      announcements: ['Yangi yil aksiyasi: 30% chegirma, 31-dekabrgacha'],
    };
    expect(say('Hozir 30% chegirma aksiyamiz bor.', f)).toHaveProperty('reply');
  });

  it('dastur o‘chiq va sovg‘a yo‘q — blok ham, qoida ham yo‘q; bonus 0 — «hozir yo‘q»', () => {
    const off = withPerks({ bonusOn: false, bonus: 0, gifts: [] });
    expect(systemPrompt(off)).not.toMatch(/BONUS/);
    expect(
      factsText(withPerks({ bonus: 0, bonusExpiry: null, gifts: [] })),
    ).toContain("Bonusi: hozir yo'q");
  });

  it('raqam egasi tasdiqlanmagan — shaxsiy ma’lumot yo‘q, raqam qayta so‘ralmaydi', () => {
    const text = factsText(
      facts({ channel: 'instagram', customer: null, identityPending: true }),
    );
    expect(text).toContain('TASDIQLANMAGAN');
    expect(text).not.toContain('telefon raqamini so');
  });
});
