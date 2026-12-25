import {
  detectReplyLang,
  cancelsOrder,
  dialogNote,
  movesOpenVisit,
  inScript,
  orderComment,
  estimateCalc,
  estimateSaid,
  tashkentNowText,
  type CustomerAiEstimate,
} from './customer-bot-ai-rules';

/** Jonli suhbat sinovi (2026-12-25) — takror hisob, takror savol, tun. */
describe('suhbat eslatmalari', () => {
  const user = (text: string) => ({ role: 'user', text });

  it('o‘lcham aytilgan bo‘lsa qayta so‘ralmaydi', () => {
    expect(
      dialogNote('ertaga olib keting', [user('3x4 gilam qancha')]),
    ).toMatch(/o'lchamni aytgan \(3x4\)/);
    expect(dialogNote('2x3 ham bor', [user('3x4 gilam')])).toBeNull();
    expect(dialogNote('salom', [])).toBeNull();
    // Rasm tavsifidagi son mijozning so'zi emas.
    expect(
      dialogNote('qancha', [user('🖼 Rasmda: «3x4 yozuvli gilam»')]),
    ).toBeNull();
  });
  it('shevada yozsa — adabiy shakli qo‘shib beriladi', () => {
    expect(dialogNote('gilamni opkeb berila endi', [])).toMatch(
      /olib kelib beringlar endi/,
    );
    expect(dialogNote('gilamni olib kelib bering', [])).toBeNull();
    const customer = { openOrders: [{ orderNumber: 4 }] } as never;
    expect(dialogNote('qachon opkelasila', [], { customer })).toMatch(
      /yetkazishni/,
    );
    expect(dialogNote('kelib opketila', [], { customer })).not.toMatch(
      /yetkazishni/,
    );
  });
  it('narxga e’tiroz faqat TAKRORLANGANDA eslatiladi', () => {
    expect(dialogNote('juda qimmat', [user('narxi qancha')])).toBeNull();
    expect(
      dialogNote('boshqa joyda 10 ming', [user('juda qimmat ekan')]),
    ).toMatch(/TAKRORLANDI/);
  });
  it('«rahmat», so‘rov esa yuborilmagan — eslatiladi', () => {
    const h = [
      { role: 'assistant', text: 'So‘rov tayyorladim — tekshirib yuboring.' },
    ];
    const customer = { hasOpenRequest: false } as never;
    expect(dialogNote('rahmat', h, { customer })).toMatch(/YUBORMAGAN/);
    expect(dialogNote('xo‘p mayli', h, { customer })).toMatch(/YUBORMAGAN/);
    // Yuborgan, Instagram yoki qoralama bo'lmagan — eslatma yo'q.
    expect(
      dialogNote('rahmat', h, { customer: { hasOpenRequest: true } as never }),
    ).toBeNull();
    expect(
      dialogNote('rahmat', h, { customer, channel: 'instagram' }),
    ).toBeNull();
    expect(dialogNote('rahmat', [], { customer })).toBeNull();
    expect(
      dialogNote('rahmat, manzilim Chilonzor 5', h, { customer }),
    ).toBeNull();
  });
  it('hisob apostrof farqsiz taniladi', () => {
    const e = {
      serviceName: 'Gilam yuvish',
      unitType: 'sq_meter',
      unitPrice: 15000,
      quantity: 12,
      widthM: 3,
      lengthM: 4,
      count: 1,
      total: 180000,
    } as unknown as CustomerAiEstimate;
    const shown = estimateCalc(e, 'uz').replace(/'/g, '‘');
    expect(estimateSaid(`Narxi:\n${shown}\nYakuniy…`, e)).toBe(true);
    expect(estimateSaid('2 × 3 = 6 m² × 15 000 so‘m', e)).toBe(false);
  });
  it('tunda «bugun keling» — kun oldinda', () => {
    const now = tashkentNowText(new Date('2026-12-24T22:36:00Z'), 'uz');
    expect(dialogNote('можете сегодня приехать?', [], { now })).toMatch(/TUN/);
    expect(dialogNote('bugun kela olasizlarmi', [], { now })).toMatch(/TUN/);
    expect(
      dialogNote('bugun kelasizlarmi', [], { now, canToday: false }),
    ).toBeNull();
  });
  it('tunda «bugun kech bo‘ldi» deyilmasin', () => {
    const night = new Date('2026-12-24T22:36:00Z');
    expect(tashkentNowText(night, 'uz')).toMatch(
      /03:36 \(tun: bugungi kun endi/,
    );
    expect(tashkentNowText(new Date('2026-12-25T04:00:00Z'), 'uz')).toMatch(
      /09:00$/,
    );
  });
});

describe('til va yozuv', () => {
  it('kirilldagi qisqa javob suhbat tilida qoladi', () => {
    expect(detectReplyLang('Чилонзор 5', 'uz-cyrl')).toBe('uz-cyrl');
    expect(detectReplyLang('сколько стоит', 'uz-cyrl')).toBe('ru');
    expect(detectReplyLang('Чилонзор 5', 'ru')).toBe('ru');
  });
  it('lotindagi ruscha — ruscha, o‘zbekcha gap — o‘zbekcha', () => {
    expect(detectReplyLang('privet skolko stoit chistka kovra')).toBe('ru');
    expect(detectReplyLang('3 na 4', 'ru')).toBe('ru');
    expect(detectReplyLang('a zavtra zabrat mojete', 'ru')).toBe('ru');
    expect(detectReplyLang('3 na 4', 'uz-latn')).toBe('uz-latn');
    expect(detectReplyLang('rahmat gilam qancha', 'ru')).toBe('uz-latn');
  });
  it('server qo‘shgan hisob ham kirillda, HTML buzilmaydi', () => {
    expect(inScript('<b>Gilam yuvish</b> — 180 000 so‘m', 'uz-cyrl')).toBe(
      '<b>Гилам ювиш</b> — 180 000 сўм',
    );
    expect(inScript('Gilam', 'uz-latn')).toBe('Gilam');
  });
});

describe('operatorga izoh', () => {
  it('quruq savollar tashlanadi, ma’lumoti bori qoladi', () => {
    expect(
      orderComment(
        'gilam yuvasizlarmi\njunidan 2x3\nnecha kunda tayyor\nertaga olib ketasizlarmi?\nkechqurun 6 dan keyin\nrahmat',
      ),
    ).toBe('junidan 2x3. ertaga olib ketasizlarmi? kechqurun 6 dan keyin');
  });
  it('hammasi savol bo‘lsa — bori qoladi', () => {
    expect(orderComment('gilam yuvasizlarmi')).toBe('gilam yuvasizlarmi');
  });
});

describe('bor buyurtmaga kelish vaqtini surish', () => {
  const facts = {
    customer: { hasOpenRequest: false, openOrders: [{ orderNumber: 4 }] },
  } as never;
  it.each([
    'hozir kelmang uyda yo‘qman ertaga keling',
    'ertaga keling',
    'hozir kelmang, ertan galing',
    'меня нет дома, приезжайте завтра',
  ])('yangi buyurtma emas: %s', (said) => {
    expect(movesOpenVisit(said, said, facts)).toBe(true);
    expect(dialogNote(said, [], facts)).toMatch(/yangi buyurtma EMAS/);
  });
  it('yangi buyum so‘ralgan yoki ochiq buyurtma yo‘q — odatdagi yo‘l', () => {
    const said = 'ertaga keling';
    expect(movesOpenVisit(said, `yana 2 ta gilam bor\n${said}`, facts)).toBe(
      false,
    );
    expect(movesOpenVisit(said, `3x4 gilam\n${said}`, facts)).toBe(false);
    expect(
      movesOpenVisit(said, said, { customer: { openOrders: [] } } as never),
    ).toBe(false);
  });
});

describe('buyurtmasini bekor qilmoqchi', () => {
  const facts = {
    customer: { hasOpenRequest: false, openOrders: [{ orderNumber: 9 }] },
  } as never;
  it.each(['unda bekor qilaman', 'buyurtmani bekor qiling', 'отмените заказ'])(
    'operatorga: %s',
    (said) => {
      expect(cancelsOrder(said, facts)).toBe(true);
      expect(dialogNote(said, [], facts)).toMatch(/tugma YO'Q/);
    },
  );
  it('inkor va ochiq so‘rov — odatdagi yo‘l', () => {
    expect(cancelsOrder('bekor qilmang, fikrimdan qaytdim', facts)).toBe(false);
    expect(
      cancelsOrder('bekor qilaman', {
        customer: { hasOpenRequest: true, openOrders: [{ orderNumber: 9 }] },
      } as never),
    ).toBe(false);
  });
});
