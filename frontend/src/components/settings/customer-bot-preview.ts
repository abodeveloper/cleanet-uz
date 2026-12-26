import type { BotTextLocale } from './CustomerBotSections';

/**
 * `/start` xabari namunasi — `telegram-customer-copy.ts` → `welcomeKabinet` va
 * `kabinet-links.ts` tugmalarining aksi. Faqat ko'rsatish uchun: bot matnni
 * serverdan oladi. Bot matni o'zgarib, namuna eski holicha qolgan edi
 * (2026-12-23) — guard: `customer-bot-preview.spec.ts` har qatorni server
 * faylidan qidiradi.
 */
type Preview = {
  hello: string;
  /** Xizmatlar hali kiritilmagan. */
  fallback: string;
  /** `[oldi, bittasi, ko'pi, oxiri]` — o'rtasida buyum nomlari. */
  about: readonly [string, string, string, string];
  /** AI yoniq: buyurtma qabul qilinadi / qilinmaydi. */
  ask: string[];
  askOnly: string;
  /** AI o'chiq. */
  order: string;
  pricesOnly: string;
  buttons: { order: string; prices: string };
};

export const BOT_PREVIEW: Record<BotTextLocale, Preview> = {
  uz: {
    hello: 'Assalomu alaykum!',
    fallback: ' — mijozlar uchun bot.',
    about: [' ', 'ni', ' va boshqa buyumlarni', ' yuvadi.'],
    ask: [
      'Buyurtmani ikki xil yo‘l bilan berasiz:',
      '1. Shu yerga yozing: nima yuvdirasiz va manzilingiz. Qolganini biz rasmiylashtiramiz.',
      '2. Yoki «Buyurtma berish» tugmasini bosib, o‘zingiz to‘ldiring.',
      '',
      'Narx yoki boshqa savolingiz bo‘lsa, shu yerga yozavering.',
    ],
    askOnly: 'Savolingizni shu yerga yozing.',
    order: 'Buyurtma berish uchun pastdagi tugmani bosing.',
    pricesOnly: 'Narxlarni pastdagi tugmada ko‘rasiz.',
    buttons: { order: 'Buyurtma berish', prices: 'Narxlar' },
  },
  ru: {
    hello: 'Здравствуйте!',
    fallback: ' — бот для клиентов.',
    about: [' принимает в чистку: ', '', ' и другое', '.'],
    ask: [
      'Заказать можно двумя способами:',
      '1. Напишите сюда, что почистить и адрес. Остальное оформим мы.',
      '2. Или нажмите «Оформить заказ» и заполните сами.',
      '',
      'Вопросы о цене и любые другие тоже пишите сюда.',
    ],
    askOnly: 'Напишите ваш вопрос сюда.',
    order: 'Чтобы оформить заказ, нажмите кнопку ниже.',
    pricesOnly: 'Цены — по кнопке ниже.',
    buttons: { order: 'Оформить заказ', prices: 'Цены' },
  },
};

/** «Chisto gilam, ko‘rpa va boshqa buyumlarni yuvadi.» — ko'pi bilan 4 ta. */
export function previewAbout(locale: BotTextLocale, name: string, items: string[]): string {
  const p = BOT_PREVIEW[locale];
  if (!items.length) return `${name}${p.fallback}`;
  const some = items.slice(0, 4);
  const [before, one, more, end] = p.about;
  return `${name}${before}${some.join(', ').toLowerCase()}${items.length > some.length ? more : one}${end}`;
}
