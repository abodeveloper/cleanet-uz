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
  const phone = c.phone ? ` (${c.phone})` : '';
  return {
    title: 'Maxfiylik siyosati',
    intro: `«${c.name}» mijozlarining shaxsiy ma’lumotlarini qanday to‘plashi, ishlatishi va himoya qilishi shu yerda yozilgan. Siyosat O‘zbekiston Respublikasining «Shaxsga doir ma’lumotlar to‘g‘risida»gi Qonuniga muvofiq.`,
    sections: [
      {
        title: 'Ma’lumotlar egasi',
        items: [
          `Ma’lumotlaringiz egasi — «${c.name}»${phone}.`,
          'Kabinet Cleanet platformasida ishlaydi. Cleanet ma’lumotlarni faqat korxona topshirig‘i bilan saqlaydi va o‘z maqsadida ishlatmaydi.',
        ],
      },
      {
        title: 'Qanday ma’lumotlar to‘planadi',
        items: [
          'Ism va telefon raqami.',
          'Manzil va xaritadagi joylashuv.',
          'Buyurtmalar, to‘lovlar va qarz holati.',
          'Telegram orqali kirsangiz — Telegram hisobingiz identifikatori.',
          'Baholar, shikoyatlar va murojaatlar.',
        ],
      },
      {
        title: 'Ma’lumotlar nima uchun kerak',
        items: [
          'Buyurtmani qabul qilish, olib ketish va qaytarib yetkazish.',
          'Buyurtma holati haqida Telegram yoki SMS orqali xabar berish.',
          'To‘lov va qarzni hisobga olish.',
          'Xizmat sifatini yaxshilash.',
          'Aksiyalar haqida xabarnomalar — faqat alohida roziligingiz bilan.',
        ],
      },
      {
        title: 'Ma’lumotlar kimga beriladi',
        items: [
          'Ma’lumotlaringiz sotilmaydi va reklama uchun boshqalarga berilmaydi.',
          'Xizmat uchun zarur bo‘lsagina — SMS yetkazuvchi operatorga va to‘lov tizimiga.',
          'Qonunda belgilangan hollarda — vakolatli davlat organlariga.',
        ],
      },
      {
        title: 'Saqlash muddati',
        items: [
          'Xizmat ko‘rsatilgan davrda va qonunda belgilangan hisob muddati davomida.',
        ],
      },
      {
        title: 'Sizning huquqlaringiz',
        items: [
          'Ma’lumotlaringizni ko‘rish va tuzatish — Kabinetning «Profil» bo‘limida.',
          'Aksiyalar haqidagi xabarnomalarni o‘chirish — «Profil» → «Xabarnomalar».',
          `Roziligingizni qaytarib olish yoki ma’lumotlaringizni o‘chirishni so‘rash — korxonaga murojaat qiling${phone}.`,
        ],
      },
    ],
  };
}

function ru(c: Company): PrivacyPolicyText {
  const phone = c.phone ? ` (${c.phone})` : '';
  return {
    title: 'Политика конфиденциальности',
    intro: `Здесь описано, как «${c.name}» собирает, использует и защищает персональные данные клиентов. Политика соответствует Закону Республики Узбекистан «О персональных данных».`,
    sections: [
      {
        title: 'Владелец данных',
        items: [
          `Владелец ваших данных — «${c.name}»${phone}.`,
          'Кабинет работает на платформе Cleanet. Cleanet хранит данные только по поручению компании и не использует их в своих целях.',
        ],
      },
      {
        title: 'Какие данные собираются',
        items: [
          'Имя и номер телефона.',
          'Адрес и местоположение на карте.',
          'Заказы, оплаты и задолженность.',
          'При входе через Telegram — идентификатор вашего аккаунта Telegram.',
          'Оценки, жалобы и обращения.',
        ],
      },
      {
        title: 'Зачем нужны данные',
        items: [
          'Принять заказ, забрать его и доставить обратно.',
          'Сообщать о статусе заказа через Telegram или SMS.',
          'Учитывать оплаты и задолженность.',
          'Улучшать качество услуг.',
          'Уведомления об акциях — только с вашего отдельного согласия.',
        ],
      },
      {
        title: 'Кому передаются данные',
        items: [
          'Ваши данные не продаются и не передаются другим для рекламы.',
          'Только если это нужно для услуги — оператору доставки SMS и платёжной системе.',
          'В случаях, предусмотренных законом, — уполномоченным государственным органам.',
        ],
      },
      {
        title: 'Срок хранения',
        items: [
          'Пока оказывается услуга и в течение срока учёта, установленного законом.',
        ],
      },
      {
        title: 'Ваши права',
        items: [
          'Посмотреть и исправить данные — в разделе «Профиль» Кабинета.',
          'Отключить уведомления об акциях — «Профиль» → «Уведомления».',
          `Отозвать согласие или попросить удалить данные — обратитесь в компанию${phone}.`,
        ],
      },
    ],
  };
}

function en(c: Company): PrivacyPolicyText {
  const phone = c.phone ? ` (${c.phone})` : '';
  return {
    title: 'Privacy policy',
    intro: `This page explains how “${c.name}” collects, uses and protects its customers’ personal data. The policy follows the Law of the Republic of Uzbekistan “On Personal Data”.`,
    sections: [
      {
        title: 'Data owner',
        items: [
          `Your data is owned by “${c.name}”${phone}.`,
          'The cabinet runs on the Cleanet platform. Cleanet stores the data only on the company’s instruction and never uses it for its own purposes.',
        ],
      },
      {
        title: 'What we collect',
        items: [
          'Name and phone number.',
          'Address and location on the map.',
          'Orders, payments and debt.',
          'If you sign in with Telegram — your Telegram account ID.',
          'Ratings, complaints and requests.',
        ],
      },
      {
        title: 'Why we need it',
        items: [
          'To take your order, pick it up and deliver it back.',
          'To tell you the order status by Telegram or SMS.',
          'To keep track of payments and debt.',
          'To improve the service.',
          'Promotion notifications — only with your separate consent.',
        ],
      },
      {
        title: 'Who receives it',
        items: [
          'Your data is not sold or given to others for advertising.',
          'Only when the service needs it — the SMS delivery operator and the payment system.',
          'Where the law requires — authorised government bodies.',
        ],
      },
      {
        title: 'How long we keep it',
        items: [
          'While we serve you and for the record-keeping period set by law.',
        ],
      },
      {
        title: 'Your rights',
        items: [
          'See and correct your data — in the cabinet «Profile» section.',
          'Turn off promotion notifications — «Profile» → «Notifications».',
          `Withdraw your consent or ask to delete your data — contact the company${phone}.`,
        ],
      },
    ],
  };
}
