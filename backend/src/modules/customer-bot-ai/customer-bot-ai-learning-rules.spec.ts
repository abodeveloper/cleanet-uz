import {
  isLearnable,
  judgeSuggestions,
  LEARN_MAX_SUGGESTIONS,
  learningUserText,
  normQuestion,
  type LearnPair,
} from './customer-bot-ai-learning-rules';

const pairs: LearnPair[] = [
  { question: 'gilam qancha vaqtda quriydi?', answer: 'Odatda 2-3 kunda.' },
  { question: 'kafolat berasizlarmi?', answer: null },
];

describe('AI o‘rganish — server tekshiruvi', () => {
  it('salom, «ha», raqamning o‘zi — o‘rganilmaydi', () => {
    expect(
      isLearnable({ question: 'Assalomu alaykum', answer: 'Va alaykum' }),
    ).toBe(false);
    expect(isLearnable({ question: 'ha', answer: null })).toBe(false);
    expect(isLearnable({ question: '+998 90 123 45 67', answer: null })).toBe(
      false,
    );
    expect(isLearnable(pairs[0])).toBe(true);
  });

  it('takror (apostrof va katta-kichik harf farqi bilan ham) tushadi', () => {
    const out = judgeSuggestions(
      { items: [{ question: 'Dog‘ KETADIMI?', answer: 'Ha', sources: [0] }] },
      pairs,
      ["Dog' ketadimi"],
    );
    expect(out).toEqual([]);
    expect(normQuestion('Dog‘ ketadimi?')).toBe(normQuestion("dog' ketadimi"));
  });

  it('shaxsiy ma’lumot (telefon, buyurtma raqami, havola) — taklif bo‘lmaydi', () => {
    const items = [
      {
        question: 'Qayerga qo‘ng‘iroq qilsam bo‘ladi?',
        answer: '+998 90 123 45 67 ga qiling',
        sources: [0],
      },
      {
        question: 'Buyurtmam qachon tayyor?',
        answer: '№ 41 ertaga tayyor',
        sources: [0],
      },
      {
        question: 'Narxlar qayerda bor?',
        answer: 'https://x.uz da',
        sources: [0],
      },
    ];
    expect(judgeSuggestions({ items }, pairs, [])).toEqual([]);
  });

  it('operator javob bermagan manbadan to‘qilgan javob tushadi; bo‘sh javob — qoladi (rahbar yozadi)', () => {
    const out = judgeSuggestions(
      {
        items: [
          {
            question: 'Kafolat berasizlarmi?',
            answer: '1 yil kafolat beramiz',
            sources: [1],
          },
          { question: 'Kafolat bormi?', answer: '', sources: [1] },
        ],
      },
      pairs,
      [],
    );
    expect(out).toEqual([
      {
        question: 'Kafolat bormi?',
        answer: '',
        hits: 1,
        examples: [{ question: 'kafolat berasizlarmi?', answer: null }],
      },
    ]);
  });

  it('manbasiz yoki noto‘g‘ri manbali taklif tushadi; ko‘pi bilan LEARN_MAX_SUGGESTIONS', () => {
    expect(
      judgeSuggestions(
        {
          items: [{ question: 'Gilam quriydimi?', answer: 'Ha', sources: [7] }],
        },
        pairs,
        [],
      ),
    ).toEqual([]);
    const many = Array.from({ length: 9 }, (_, i) => ({
      question: `Savol raqam ${'a'.repeat(i + 1)}?`,
      answer: 'Javob',
      sources: [0],
    }));
    expect(judgeSuggestions({ items: many }, pairs, [])).toHaveLength(
      LEARN_MAX_SUGGESTIONS,
    );
    expect(judgeSuggestions(null, pairs, [])).toEqual([]);
  });

  it('modelga: operator javobi bor-yo‘qligi va mavjud savollar ro‘yxati', () => {
    const text = learningUserText(pairs, ['Dog‘ ketadimi?']);
    expect(text).toContain('[0] Mijoz: gilam qancha vaqtda quriydi?');
    expect(text).toContain('Operator: Odatda 2-3 kunda.');
    expect(text).toContain('(javob yo‘q — AI ham bilmagan)');
    expect(text).toContain('- Dog‘ ketadimi?');
  });
});
