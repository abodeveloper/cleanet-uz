import { systemPrompt } from '../customer-bot-ai/customer-bot-ai-rules';
import {
  aiPausedNow,
  aiShouldAnswer,
  findUzPhone,
  instagramReplyText,
  findUzPhones,
  phoneFromMessage,
  hasRealMedia,
  isMetaMediaUrl,
  pendingRows,
  photoUrlOf,
  voiceUrlOf,
} from './instagram-ai-rules';

describe('Instagram AI — telefonni server topadi', () => {
  it.each([
    ['raqamim 90 765 43 21', '+998907654321'],
    ['+998 (93) 111-22-33 ga qo‘ng‘iroq qiling', '+998931112233'],
    ['998901234567', '+998901234567'],
    ['tel: 33-444-55-66', '+998334445566'],
  ])('%s → %s', (text, phone) => {
    expect(findUzPhone(text)).toBe(phone);
  });

  it.each([
    '3x4 va 2x3 gilam',
    'buyurtma № 151',
    '1500000 so‘m',
    'soat 18:00 da',
    '',
  ])('telefon emas: %s', (text) => {
    expect(findUzPhone(text)).toBeNull();
  });
});

describe('Instagram AI — qachon javob beradi', () => {
  const base = { enabled: true, requestOpen: true, humanReplied: false };
  it('hamma shart bajarilsa — ha', () => {
    expect(aiShouldAnswer(base)).toBe(true);
  });
  it.each(['enabled', 'requestOpen'] as const)('%s yo‘q — jim', (k) => {
    expect(aiShouldAnswer({ ...base, [k]: false })).toBe(false);
  });
  it('operator yozgan yoki to‘xtatgan bo‘lsa — jim', () => {
    expect(aiShouldAnswer({ ...base, humanReplied: true })).toBe(false);
    expect(aiShouldAnswer({ ...base, paused: true })).toBe(false);
  });
  it('to‘xtatish qaytarishdan keyin bo‘lsagina amal qiladi', () => {
    const t = (m: number) => new Date(2026, 10, 19, 12, m);
    expect(aiPausedNow(null, null)).toBe(false);
    expect(aiPausedNow(t(1), null)).toBe(true);
    expect(aiPausedNow(t(1), t(2))).toBe(false);
    expect(aiPausedNow(t(3), t(2))).toBe(true);
  });
});

describe('Instagram AI — javob matni', () => {
  it('taxmin va telefonni server qo‘shadi, HTML yo‘q', () => {
    const text = instagramReplyText(
      {
        answer: 'Manzilimiz va telefonimiz:',
        intent: 'contact',
        estimate: {
          serviceId: 's',
          serviceName: 'Gilam yuvish',
          unitType: 'sq_meter',
          quantity: 12,
          unitPrice: 15000,
          total: 180000,
          widthM: 3,
          lengthM: 4,
          count: 1,
        },
      },
      'uz',
      '+998901234567',
    );
    expect(text).toContain('180 000');
    expect(text).toContain('Telefon: +998901234567');
    expect(text).not.toMatch(/<[a-z]/);
  });

  it.each(['answer', 'operator'] as const)(
    '%s javobida telefon qo‘shilmaydi',
    (intent) => {
      expect(
        instagramReplyText(
          { answer: 'Salom!', intent, estimate: null },
          'uz',
          '+998901234567',
        ),
      ).toBe('Salom!');
    },
  );
});

describe('Instagram AI — prompt kanalga mos', () => {
  const facts = {
    locale: 'uz' as const,
    channel: 'instagram' as const,
    customerPhoneKnown: false,
    companyName: 'Sinov',
    hours: null,
    address: null,
    hasPhone: true,
    leadDays: 3,
    services: [],
    customer: null,
    orderingEnabled: true,
    canPayOnline: false,
  };
  it('tugma/karta va‘da qilinmaydi, telefon so‘raladi', () => {
    const p = systemPrompt(facts);
    expect(p).toContain('Instagram Direct');
    expect(p).not.toContain("So'rovingizni tayyorladim");
    expect(p).not.toContain('«Aloqa» tugmasi chiqadi');
    expect(p).toMatch(/telefon raqamini so'rang/);
    // Operator uslubi: chegirma so'rovi suhbatni to'xtatmaydi.
    expect(p).toMatch(/suhbatni to'xtatmang/);
  });
  it('Telegram prompti o‘zgarmagan', () => {
    const p = systemPrompt({ ...facts, channel: undefined });
    expect(p).toContain('Telegram botidagi');
    expect(p).toContain("tizim javobingiz ostiga O'ZI yozadi");
  });
});

describe('AI bajarilmagan ishni «qildim» demaydi', () => {
  const { judgeCustomerAnswer } = jest.requireActual(
    '../customer-bot-ai/customer-bot-ai-rules',
  ) as typeof import('../customer-bot-ai/customer-bot-ai-rules');
  const facts = {
    locale: 'uz' as const,
    channel: 'instagram' as const,
    companyName: 'Sinov',
    hours: null,
    address: null,
    hasPhone: false,
    leadDays: null,
    services: [],
    customer: null,
    orderingEnabled: true,
    canPayOnline: false,
  };
  it.each([
    ['Tushunarli, raqamni yangiladim.', 'uz-latn'],
    ['Rahmat, raqamingizni qayd etdim.', 'uz-latn'],
    ['Спасибо, я обновил номер.', 'ru'],
  ] as const)('rad: %s', (answer, lang) => {
    const r = judgeCustomerAnswer(
      { answer, intent: 'answer' },
      facts,
      'raqam',
      'raqam',
      '',
      lang,
    );
    expect(r).toMatchObject({ reject: 'claim' });
  });
});

describe('Instagram — to‘lov havolasi (tugma o‘rnida)', () => {
  it('server havolani javob ostiga «№ N, summa» bilan qo‘shadi', () => {
    const text = instagramReplyText(
      {
        answer: '№ 152 tayyor, to‘lashingiz mumkin.',
        intent: 'pay',
        estimate: null,
      },
      'uz',
      null,
      [{ orderNumber: 152, amount: 60000, url: 'https://my.click.uz/pay/x' }],
    );
    expect(text).toContain(
      'To‘lash № 152, 60 000 so‘m: https://my.click.uz/pay/x',
    );
  });
});

describe('Instagram — raqam va uni TUZATISH (server)', () => {
  it('bo‘lak-bo‘lak, +998 bilan, ikki raqam faqat bo‘shliq bilan', () => {
    expect(findUzPhones('93 522 17 76').map((p) => p.phone)).toEqual([
      '+998935221776',
    ]);
    expect(findUzPhones('+998 93 522 17 76').map((p) => p.phone)).toEqual([
      '+998935221776',
    ]);
    expect(findUzPhones('935221776 935221777').map((p) => p.phone)).toEqual([
      '+998935221776',
      '+998935221777',
    ]);
    expect(findUzPhones('99 812 34 56').map((p) => p.phone)).toEqual([
      '+998998123456',
    ]);
    expect(findUzPhones('2 ta gilam, 150 000 so‘m, 3x4')).toEqual([]);
  });
  it('«X emas, Y» — Y; oxirgi rad etilmagan raqam', () => {
    const cur = '+998935221776';
    expect(phoneFromMessage('935221776 emas, 935221777', cur)).toBe(
      '+998935221777',
    );
    expect(phoneFromMessage('Uzur, xato yozibman: 93 522 17 77', cur)).toBe(
      '+998935221777',
    );
    expect(phoneFromMessage('935221777 to‘g‘risi, 935221776 xato', cur)).toBe(
      '+998935221777',
    );
    expect(phoneFromMessage('ошибся, правильно 93 522 17 77', cur)).toBe(
      '+998935221777',
    );
  });
  it('qisman tuzatish — «oxiri 77»; tuzatish so‘zisiz — yo‘q', () => {
    const cur = '+998935221776';
    expect(phoneFromMessage('uzr adashibman, oxiri 77', cur)).toBe(
      '+998935221777',
    );
    expect(phoneFromMessage('ошибся, последние цифры 77', cur)).toBe(
      '+998935221777',
    );
    expect(phoneFromMessage('oxiri 77', cur)).toBeNull();
    expect(phoneFromMessage('uzr adashibman, oxiri 77', null)).toBeNull();
    expect(phoneFromMessage('935221776', cur)).toBeNull();
    // Ikki xabar birga: avval raqam, keyin qisman tuzatish.
    expect(phoneFromMessage('935221776\nuzr adashibman, oxiri 77', null)).toBe(
      '+998935221777',
    );
  });
});

describe('Instagram ovozi', () => {
  it("fayl faqat Meta CDN'idan", () => {
    expect(isMetaMediaUrl('https://lookaside.fbsbx.com/ig?x=1')).toBe(true);
    expect(isMetaMediaUrl('https://scontent.cdninstagram.com/a.mp4')).toBe(
      true,
    );
    for (const bad of [
      'http://lookaside.fbsbx.com/a',
      'https://fbsbx.com.evil.uz/a',
      'https://evilfbsbx.com/a',
      'https://127.0.0.1/a',
      'https://fbsbx.com:5432/a',
      'file:///etc/passwd',
      '',
    ]) {
      expect(isMetaMediaUrl(bad)).toBe(false);
    }
  });

  it('javobsiz xabarlar va oldin gaplashilganmi', () => {
    const m = (direction: string) => ({ direction, text: 'x' });
    expect(pendingRows([m('in'), m('in')])).toMatchObject({ talked: false });
    const r = pendingRows([m('in'), m('out'), m('in')]);
    expect(r.pending).toHaveLength(1);
    expect(r.talked).toBe(true);
  });

  it('matni bor ovoz qayta eshitilmaydi, stiker — ilova emas', () => {
    const at = (type: string, text: string | null = null) => ({
      direction: 'in',
      text,
      attachments: [{ type, url: 'https://x.fbsbx.com/a' }],
    });
    expect(voiceUrlOf(at('audio'))).toBeTruthy();
    expect(voiceUrlOf(at('audio', '🎤 salom'))).toBeNull();
    expect(hasRealMedia(at('image'))).toBe(true);
    // Izohli rasm ham ko'riladi, ko'rilgani — qayta emas.
    expect(photoUrlOf(at('image', 'shu qancha?'))).toBeTruthy();
    expect(
      photoUrlOf(at('image', '🖼 Rasmda: «gilam»\nshu qancha?')),
    ).toBeNull();
    expect(photoUrlOf(at('share'))).toBeNull();
    expect(hasRealMedia(at('share'))).toBe(false);
  });
});
