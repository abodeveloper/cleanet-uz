import type { BotLocale } from '../telegram-bot/telegram-locale';

/**
 * Kabinetdagi «Maxfiylik siyosati» matni. Ma'lumot egasi (operator) — KORXONA,
 * Cleanet faqat texnik xizmat: shuning uchun matnda korxona nomi va telefoni.
 * Matn kodda (bazada emas): har bir o'zgarish `PRIVACY_POLICY_VERSION` ni
 * oshiradi va mijozlardan rozilik qayta so'raladi. Kirill va yangi lotin —
 * `inLocale` (o'zbekcha matndan). Yurist ko'rib chiqishi kerak (2026-12-01).
 *
 * Ma'lumot QAYERDA saqlanishi ataylab yozilmagan — server joyi bo'yicha qaror
 * hali yo'q, yolg'on va'da yozib bo'lmaydi.
 */
export type PrivacyPolicySection = { title: string; items: string[] };

export type PrivacyPolicyText = {
  title: string;
  intro: string;
  sections: PrivacyPolicySection[];
};

type Company = { name: string; phone: string | null };

export function privacyPolicyText(
  locale: BotLocale | 'en',
  c: Company,
): PrivacyPolicyText {
  if (locale === 'ru') return ru(c);
  if (locale === 'en') return en(c);
  return uz(c);
}

function uz(c: Company): PrivacyPolicyText {
  const phone = c.phone ? `, telefon: ${c.phone}` : '';
  return {
    title: 'Maxfiylik siyosati',
    intro: `Bu siyosat «${c.name}» (keyingi o‘rinlarda — korxona) shaxsiy ma’lumotlaringizni qanday yig‘ishi va ishlatishini tushuntiradi. U O‘zbekiston Respublikasining «Shaxsga doir ma’lumotlar to‘g‘risida»gi Qonuniga asoslanadi.`,
    sections: [
      {
        title: 'Ma’lumotlaringiz kimda',
        items: [
          `Ma’lumotlaringiz egasi — «${c.name}»${phone}.`,
          'Kabinet Cleanet dasturida ishlaydi: Cleanet ma’lumotlarni korxona nomidan saqlaydi va ularni o‘zi ishlatmaydi.',
        ],
      },
      {
        title: 'Qanday ma’lumotlar yig‘iladi',
        items: [
          'Ismingiz va telefon raqamlaringiz.',
          'Manzilingiz va xaritadagi joyingiz.',
          'Buyurtmalaringiz, to‘lovlaringiz va qarzingiz.',
          'Telegram orqali kirsangiz — Telegram hisobingiz raqami.',
          'Baholaringiz, shikoyat va murojaatlaringiz.',
        ],
      },
      {
        title: 'Nima uchun ishlatiladi',
        items: [
          'Buyurtmani qabul qilish, olib ketish va qaytarib yetkazish.',
          'Buyurtma holati haqida Telegram yoki SMS orqali xabar berish.',
          'To‘lov va qarzni hisoblash.',
          'Xizmat sifatini yaxshilash.',
          'Aksiya SMS’lari — faqat alohida roziligingiz bilan.',
        ],
      },
      {
        title: 'Kimga beriladi',
        items: [
          'Ma’lumotlaringiz sotilmaydi va reklama uchun boshqalarga berilmaydi.',
          'Faqat xizmat uchun zarur bo‘lsa: SMS yetkazuvchi operator va to‘lov tizimi.',
          'Qonun talab qilganda — vakolatli davlat organlariga.',
        ],
      },
      {
        title: 'Qancha saqlanadi',
        items: [
          'Xizmat ko‘rsatish va qonun talab qilgan hisob-kitob muddati davomida.',
        ],
      },
      {
        title: 'Huquqlaringiz',
        items: [
          'Ma’lumotlaringizni ko‘rish va tuzatish — Kabinetdagi «Profil» bo‘limida.',
          'Roziligingizni qaytarib olish — «Profil» → «Ruxsatlar».',
          `Ma’lumotlaringizni o‘chirishni so‘rash — korxonaga murojaat qiling${phone}.`,
        ],
      },
    ],
  };
}

function ru(c: Company): PrivacyPolicyText {
  const phone = c.phone ? `, телефон: ${c.phone}` : '';
  return {
    title: 'Политика конфиденциальности',
    intro: `Эта политика объясняет, как «${c.name}» (далее — компания) собирает и использует ваши персональные данные. Она основана на Законе Республики Узбекистан «О персональных данных».`,
    sections: [
      {
        title: 'Кто владеет данными',
        items: [
          `Владелец ваших данных — «${c.name}»${phone}.`,
          'Кабинет работает на платформе Cleanet: Cleanet хранит данные от имени компании и сам их не использует.',
        ],
      },
      {
        title: 'Какие данные собираются',
        items: [
          'Ваше имя и номера телефонов.',
          'Ваш адрес и место на карте.',
          'Ваши заказы, оплаты и долг.',
          'Если вы входите через Telegram — номер вашего аккаунта Telegram.',
          'Ваши оценки, жалобы и обращения.',
        ],
      },
      {
        title: 'Для чего используются',
        items: [
          'Принять заказ, забрать его и доставить обратно.',
          'Сообщать о статусе заказа через Telegram или SMS.',
          'Учитывать оплаты и долг.',
          'Улучшать качество услуг.',
          'SMS об акциях — только с вашего отдельного согласия.',
        ],
      },
      {
        title: 'Кому передаются',
        items: [
          'Ваши данные не продаются и не передаются другим для рекламы.',
          'Только если это нужно для услуги: оператору доставки SMS и платёжной системе.',
          'По требованию закона — уполномоченным государственным органам.',
        ],
      },
      {
        title: 'Сколько хранятся',
        items: [
          'Пока оказывается услуга и в течение срока учёта, который требует закон.',
        ],
      },
      {
        title: 'Ваши права',
        items: [
          'Посмотреть и исправить данные — в разделе «Профиль» Кабинета.',
          'Отозвать согласие — «Профиль» → «Разрешения».',
          `Попросить удалить данные — обратитесь в компанию${phone}.`,
        ],
      },
    ],
  };
}

function en(c: Company): PrivacyPolicyText {
  const phone = c.phone ? `, phone: ${c.phone}` : '';
  return {
    title: 'Privacy policy',
    intro: `This policy explains how “${c.name}” (the company) collects and uses your personal data. It follows the Law of the Republic of Uzbekistan “On Personal Data”.`,
    sections: [
      {
        title: 'Who holds your data',
        items: [
          `Your data is held by “${c.name}”${phone}.`,
          'The cabinet runs on the Cleanet platform: Cleanet stores the data on the company’s behalf and does not use it itself.',
        ],
      },
      {
        title: 'What we collect',
        items: [
          'Your name and phone numbers.',
          'Your address and location on the map.',
          'Your orders, payments and debt.',
          'If you sign in with Telegram — your Telegram account number.',
          'Your ratings, complaints and requests.',
        ],
      },
      {
        title: 'Why we use it',
        items: [
          'To take your order, pick it up and deliver it back.',
          'To tell you the order status by Telegram or SMS.',
          'To keep track of payments and debt.',
          'To improve the service.',
          'Promotional SMS — only with your separate consent.',
        ],
      },
      {
        title: 'Who receives it',
        items: [
          'Your data is not sold or given to others for advertising.',
          'Only when the service needs it: the SMS delivery operator and the payment system.',
          'When the law requires — authorised government bodies.',
        ],
      },
      {
        title: 'How long we keep it',
        items: [
          'While we serve you and for the record-keeping period the law requires.',
        ],
      },
      {
        title: 'Your rights',
        items: [
          'See and correct your data — in the cabinet «Profile» section.',
          'Withdraw consent — «Profile» → «Permissions».',
          `Ask to delete your data — contact the company${phone}.`,
        ],
      },
    ],
  };
}
