import { cyrillize } from '@/lib/cyrillic';

/** «Imkoniyatlar» ro'yxati sahifasining sarlavhasi (qidiruv uchun). */
const uz = {
  title: "Cleanet imkoniyatlari — AI tahlil, AI sotuvchi, tsex, logistika, kassa | Cleanet",
  description: "Gilam yuvish biznesini boshqarish tizimining barcha yo'nalishlari: AI tahlil, AI sotuvchi, AI yordamchi, murojaatlar, tsex va QR yorliq, logistika, GPS, mijozlar, kassa, maosh, davomat va nazorat.",
};

export const INDEX_META = {
  uz,
  oz: cyrillize(uz),
  ru: {
    title: 'Возможности Cleanet — AI-аналитика, AI-продавец, цех, логистика, касса | Cleanet',
    description: 'Все направления системы для бизнеса мойки ковров: AI-аналитика, AI-продавец, AI-помощник, обращения, цех и QR-бирки, логистика, GPS, клиенты, касса, зарплата, учёт времени и контроль.',
  },
};
