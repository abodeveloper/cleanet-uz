import type { BotTextLocale } from './CustomerBotSections';

/**
 * `/start` xabarining QAT'IY qismlari — `telegram-customer-copy.ts` → `welcome`
 * va `prospectKeyboard` ning aksi. Faqat ko'rsatish uchun: bot matnni serverdan
 * oladi. Bot matni o'zgarib, namuna eski holicha qolgan edi (2026-12-23) —
 * guard: `customer-bot-preview.spec.ts` har qatorni server faylidan qidiradi.
 */
export const BOT_PREVIEW: Record<
  BotTextLocale,
  {
    hello: string;
    fallback: string;
    /** `[oldi, keyingi]` — o'rtasida «Buyurtma berish» tugmasining nomi. */
    order: readonly [string, string];
    orderNote: string;
    noOrder: string;
    noOrderNote: string;
    ai: string;
    buttons: { order: string; share: string; prices: string; contact: string; language: string };
  }
> = {
  uz: {
    hello: 'Assalomu alaykum!',
    fallback: ' — mijozlar uchun bot.',
    order: [
      'Buyurtma berish uchun pastdagi «',
      '» tugmasini bosing — operator qo‘ng‘iroq qilib vaqtni kelishadi.',
    ],
    orderNote:
      'Avval buyurtma bergan bo‘lsangiz — raqamingizni ulashing, buyurtmalaringiz shu yerda chiqadi.',
    noOrder: 'Buyurtmalaringizni shu yerda ko‘rish uchun telefon raqamingizni ulashing.',
    noOrderNote: 'Raqamsiz ham narxlar va aloqani ko‘rish mumkin.',
    ai: 'Savolingizni shu yerga yozing yoki pastdagi menyudan tanlang.',
    buttons: {
      order: '🧺 Buyurtma berish',
      share: '📱 Raqamni ulashish',
      prices: '💰 Narxlar',
      contact: '📞 Aloqa',
      language: '🌐 Til / Язык',
    },
  },
  ru: {
    hello: 'Здравствуйте!',
    fallback: ' — бот для клиентов.',
    order: [
      'Чтобы оформить заказ, нажмите «',
      '» ниже — оператор перезвонит и согласует время.',
    ],
    orderNote:
      'Если вы уже заказывали у нас — поделитесь номером, ваши заказы появятся здесь.',
    noOrder: 'Чтобы видеть здесь свои заказы, поделитесь номером телефона.',
    noOrderNote: 'Без номера доступны цены и контакты.',
    ai: 'Напишите вопрос сюда или выберите в меню ниже.',
    buttons: {
      order: '🧺 Оформить заказ',
      share: '📱 Отправить номер',
      prices: '💰 Цены',
      contact: '📞 Контакты',
      language: '🌐 Til / Язык',
    },
  },
};
