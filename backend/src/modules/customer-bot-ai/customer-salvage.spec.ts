import {
  judgeCustomerAnswer,
  saysPassedOn,
  withoutBadSentences,
  type CustomerBotAiFacts,
  type RawCustomerAiReply,
} from './customer-bot-ai-rules';

/** Bitta noto'g'ri gap tufayli mijoz jim qolmasin (Kabinet sinovi, 2026-12-25). */
const FACTS = {
  companyName: 'Toza',
  locale: 'uz',
  channel: 'kabinet',
  orderingEnabled: true,
  services: [],
  faq: [],
  customer: { name: 'Malika', hasOpenRequest: false, openOrders: [] },
} as unknown as CustomerBotAiFacts;
const judge = (answer: string, intent = 'order', facts = FACTS) =>
  judgeCustomerAnswer(
    { answer, intent } as RawCustomerAiReply,
    facts,
    'yana bitta gilamim bor edi',
    'yana bitta gilamim bor edi',
    '',
    'uz-latn',
    false,
  );

it('faqat yolg‘on gap olib tashlanadi, qolgani qayta tekshiriladi', () => {
  const text =
    'Tushunarli, yana bitta gilam. Ro‘yxatga qo‘shib qo‘ydim. Gilam turi qanday, oddiy yoki jun?';
  const first = judge(text);
  expect('reject' in first).toBe(true);
  const saved = withoutBadSentences(
    text,
    (first as { reject: string }).reject,
    (t) => judge(t),
  );
  expect(saved && 'reply' in saved ? saved.reply.answer : null).toBe(
    'Tushunarli, yana bitta gilam. Gilam turi qanday, oddiy yoki jun?',
  );
});
it('bitta gapli yoki to‘liq noto‘g‘ri javob qutqarilmaydi', () => {
  expect(
    withoutBadSentences('Qabul qildim.', 'claim', (t) => judge(t)),
  ).toBeNull();
});
it('Kabinetda «tekshirib yuboring» — tugma bor, rad etilmaydi; «tayyorladim» — rad', () => {
  expect(
    'reply' in
      judge('Pastdagi «Buyurtma berish» tugmasini bosib, tekshirib yuboring.'),
  ).toBe(true);
  expect(
    'reject' in judge('So‘rovingizni tayyorladim, tekshirib yuboring.'),
  ).toBe(true);
});
it('«operatorga xabar berdim» — murojaat ochiladi va operator biladi', () => {
  const r = judge(
    'Tushunarli. Operatorga xabar berdim, u qo‘ng‘iroq qiladi.',
    'answer',
  );
  expect('reply' in r ? r.reply.intent : null).toBe('operator');
  expect(saysPassedOn('Передал оператору, он позвонит')).toBe(true);
  expect(saysPassedOn('Operator aniqlab beradi')).toBe(false);
});
