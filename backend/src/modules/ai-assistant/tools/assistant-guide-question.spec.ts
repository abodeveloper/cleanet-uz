import { isGuideOnlyQuestion, needsLiveData } from './assistant-guide-question';

describe('qo‘llanma savoli — tool kerak emas', () => {
  it.each([
    'Kechish nima degani?',
    "Qaytgan buyurtmalarni qayerda ko'raman?",
    'Kassani qanday yopaman?',
    'Buyurtmani qanday bekor qilaman?',
    "Yangi xodimni qanday qo'shaman?",
    'Что значит списание?',
    'Где посмотреть возвраты?',
    'How do I close the cash desk?',
  ])('%s', (q) => expect(isGuideOnlyQuestion(q)).toBe(true));

  it.each([
    'Bugun nechta buyurtma kechikkan?',
    'Sexga qabulni kim qila oladi?',
    "#2 buyurtmani qayerda ko'raman?",
    'Qaysi mijozlar qarzdor, qayerda ko‘raman?',
    'Bu oy tushum qancha?',
    'Eng katta qarzdor kim?',
  ])('%s — ma’lumot savoli', (q) => expect(isGuideOnlyQuestion(q)).toBe(false));
});

describe('jonli ma’lumot savoli — birinchi qadamda tool majburiy', () => {
  it.each([
    'Bu oy tushum qancha?',
    "Qaysi xizmat ko'p pul keltiryapti?",
    'Obunam qachon tugaydi?',
    'Gilam yuvish narxi qancha?',
    'Sexga qabulni kim qila oladi?',
    'Labo kecha qancha yurdi va kim haydadi?',
    'Kechikkan buyurtmalar bormi?',
  ])('%s', (q) => expect(needsLiveData(q)).toBe(true));

  it.each([
    'Kechish nima degani?',
    'Kassani qanday yopaman?',
    'Assalom alaykum',
    'Rahmat',
  ])('%s — yo‘q', (q) => expect(needsLiveData(q)).toBe(false));
});
