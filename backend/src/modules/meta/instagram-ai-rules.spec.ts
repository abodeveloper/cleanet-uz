import { systemPrompt } from '../customer-bot-ai/customer-bot-ai-rules';
import {
  aiShouldAnswer,
  findUzPhone,
  instagramReplyText,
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
  it('operator yozgan bo‘lsa — jim (yagona sabab)', () => {
    expect(aiShouldAnswer({ ...base, humanReplied: true })).toBe(false);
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

  it.each(['answer', 'operator'] as const)('%s javobida telefon qo‘shilmaydi', (intent) => {
    expect(
      instagramReplyText({ answer: 'Salom!', intent, estimate: null }, 'uz', '+998901234567'),
    ).toBe('Salom!');
  });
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
    expect(p).not.toContain('So\'rovingizni tayyorladim');
    expect(p).not.toContain('«Aloqa» tugmasi chiqadi');
    expect(p).toMatch(/telefon raqamini so'rang/);
    // Operator uslubi: chegirma so'rovi suhbatni to'xtatmaydi.
    expect(p).toMatch(/suhbatni to'xtatmang/);
  });
  it('Telegram prompti o‘zgarmagan', () => {
    const p = systemPrompt({ ...facts, channel: undefined });
    expect(p).toContain('Telegram botidagi');
    expect(p).toContain('«Aloqa» tugmasi chiqadi');
  });
});
