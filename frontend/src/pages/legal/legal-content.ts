/**
 * Ochiq huquqiy sahifalar matni — maxfiylik siyosati va ma'lumotni o'chirish
 * yo'riqnomasi. Meta (Instagram) ilovasini nashr qilish uchun shart, lekin
 * matn Cleanet'ning haqiqiy ishlashini aytadi — o'zgartirsang, kod bilan
 * mos kelishini tekshir (nima saqlanadi, qayerga yuboriladi).
 *
 * Tarjima kalitlari (`t()`) emas: sahifa tizimga kirmagan odamga, ko'pincha
 * Meta tekshiruvchisiga ochiladi, uch tilda to'liq hujjat — interfeys yorlig'i
 * emas. Til `?lang=` bilan tanlanadi.
 */

export type LegalLang = 'uz' | 'ru' | 'en';
export type LegalKind = 'privacy' | 'data-deletion';

export interface LegalSection {
  heading: string;
  paragraphs?: string[];
  list?: string[];
  /** Ro'yxatdan KEYIN turadigan xatboshi. */
  note?: string;
}

export interface LegalDoc {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
  contactHeading: string;
  otherLink: string;
}

export const LEGAL_LANG_NAMES: Record<LegalLang, string> = {
  uz: 'Oʻzbekcha',
  ru: 'Русский',
  en: 'English',
};

export const LEGAL_CONTACT_LABELS: Record<
  LegalLang,
  { email: string; telegram: string; phone: string; none: string }
> = {
  uz: {
    email: 'Elektron pochta',
    telegram: 'Telegram',
    phone: 'Telefon',
    none: 'Aloqa ma’lumotlari hozircha kiritilmagan.',
  },
  ru: {
    email: 'Эл. почта',
    telegram: 'Telegram',
    phone: 'Телефон',
    none: 'Контактные данные пока не указаны.',
  },
  en: {
    email: 'Email',
    telegram: 'Telegram',
    phone: 'Phone',
    none: 'Contact details have not been added yet.',
  },
};

const PRIVACY: Record<LegalLang, LegalDoc> = {
  uz: {
    title: 'Maxfiylik siyosati',
    updated: 'Oxirgi yangilanish: 2026-yil 19-noyabr',
    intro:
      'Cleanet — gilam va yumshoq buyumlar yuvish korxonalari uchun biznesni boshqarish tizimi (app.cleanet.uz). Bu hujjat Cleanet qanday ma’lumotlarni yig‘ishi, ulardan nima uchun foydalanishi, kimga berishi va qanday himoya qilishini tushuntiradi.',
    sections: [
      {
        heading: '1. Kim ma’lumot uchun javobgar',
        paragraphs: [
          'Cleanet’dan korxonalar (gilam yuvish tsexlari) foydalanadi. Korxona o‘z mijozlari va xodimlari ma’lumotlarining egasi hisoblanadi. Cleanet bu ma’lumotlarni korxona nomidan va faqat uning ishi uchun qayta ishlaydi.',
          'Har bir korxonaning ma’lumotlari boshqa korxonalardan ajratilgan: bir korxona boshqasining mijozlari, buyurtmalari yoki xabarlarini ko‘ra olmaydi.',
        ],
      },
      {
        heading: '2. Qanday ma’lumotlar yig‘iladi',
        list: [
          'Korxona xodimlari: ism, telefon raqami, lavozimi, parol (faqat shifrlangan ko‘rinishda), tizimdagi amallar tarixi. Korxona yoqsa — davomat uchun yuz surati va yuz izi, ishga kelish-ketish joyi, haydovchilar uchun yo‘ldagi joylashuv.',
          'Korxona mijozlari: ism, telefon raqami, manzil va xaritadagi joy, buyurtmalar, to‘lovlar, baholar. Mijoz korxonaning Telegram botidan foydalansa — Telegram chat identifikatori va botga yozgan xabarlari.',
          'Instagram (korxona o‘z professional Instagram hisobini ulagan bo‘lsa): hisob identifikatori va nomi, Meta bergan kirish kaliti (shifrlangan holda), shu hisobga Direct’da yozilgan xabarlar — yuboruvchining Instagram identifikatori, foydalanuvchi nomi, xabar matni va vaqti — hamda korxona Cleanet orqali yozgan javoblar.',
          'Texnik ma’lumotlar: kirish vaqti, qurilma turi va IP manzil — xavfsizlik uchun.',
        ],
      },
      {
        heading: '3. Ma’lumotlardan nima uchun foydalaniladi',
        list: [
          'Buyurtmalarni qabul qilish, bajarish, yetkazish va hisob-kitob qilish.',
          'Instagram xabarlarini korxonaning «Murojaatlar» bo‘limida ko‘rsatish va korxona xodimiga shu xabarga javob yozish imkonini berish.',
          'Mijozga buyurtma holati haqida xabar yuborish (Telegram, SMS).',
          'Xavfsizlik: begona kirishni aniqlash va to‘sish.',
        ],
        note:
          'Ma’lumotlar sotilmaydi, reklama uchun ishlatilmaydi va korxona ruxsatisiz boshqa maqsadda qo‘llanilmaydi. Instagram ma’lumotlari faqat o‘sha hisobni ulagan korxonaga ko‘rsatiladi.',
      },
      {
        heading: '4. Ma’lumot kimga beriladi',
        paragraphs: [
          'Ma’lumot faqat xizmat ishlashi uchun zarur bo‘lgan joyga uzatiladi:',
        ],
        list: [
          'Meta (Instagram) — korxona Instagram xabarlariga javob yuborganda.',
          'Telegram — korxona boti orqali mijozga xabar yuborilganda.',
          'Click — mijoz onlayn to‘lov qilganda.',
          'Sun’iy intellekt xizmatlari (Google, Anthropic, DeepInfra) — faqat korxona AI yordamchisini yoki botdagi AI javoblarini yoqqan bo‘lsa, savolga javob tayyorlash uchun.',
          'Serverlar joylashgan xosting provayderi.',
          'Qonun talab qilgan hollarda — vakolatli davlat organlari.',
        ],
      },
      {
        heading: '5. Qancha saqlanadi',
        paragraphs: [
          'Ma’lumotlar korxona Cleanet’dan foydalanib turgan davrda saqlanadi. Ayrim ma’lumotlar o‘zi muddat bo‘yicha o‘chadi: davomat suratlari — korxona sozlagan muddatda (7–365 kun), rad etilgan kirish urinishlari kadrlari — 90 kungacha, haydovchi joylashuvi nuqtalari — 30 kun.',
          'Korxona Instagram hisobini uzsa, yangi xabarlar kelmaydi. O‘chirish so‘ralsa, ma’lumot 30 kun ichida o‘chiriladi (o‘chirish tartibi alohida sahifada).',
        ],
      },
      {
        heading: '6. Himoya',
        list: [
          'Barcha ulanishlar HTTPS orqali shifrlangan.',
          'Parollar, Instagram kirish kalitlari va AI kalitlari bazada shifrlangan holda saqlanadi.',
          'Har bir xodim faqat o‘z lavozimiga ruxsat berilgan ma’lumotni ko‘radi.',
          'Yuz suratlari ochiq havola orqali berilmaydi — faqat korxona rahbariga, tizimga kirgan holda.',
        ],
      },
      {
        heading: '7. Sizning huquqlaringiz',
        paragraphs: [
          'Siz o‘zingiz haqingizdagi ma’lumotni ko‘rishni, tuzatishni yoki o‘chirishni so‘rashingiz mumkin. Buning uchun o‘zingiz murojaat qilgan korxonaga yoki to‘g‘ridan-to‘g‘ri Cleanet’ga yozing — aloqa ma’lumotlari pastda.',
        ],
      },
      {
        heading: '8. O‘zgarishlar',
        paragraphs: [
          'Siyosat o‘zgarsa, shu sahifa yangilanadi va yuqoridagi sana o‘zgaradi.',
        ],
      },
    ],
    contactHeading: 'Aloqa',
    otherLink: 'Ma’lumotni o‘chirish tartibi',
  },
  ru: {
    title: 'Политика конфиденциальности',
    updated: 'Последнее обновление: 19 ноября 2026 г.',
    intro:
      'Cleanet — система управления бизнесом для предприятий по чистке ковров и мягких изделий (app.cleanet.uz). Этот документ объясняет, какие данные собирает Cleanet, для чего их использует, кому передаёт и как защищает.',
    sections: [
      {
        heading: '1. Кто отвечает за данные',
        paragraphs: [
          'Cleanet пользуются предприятия (цеха по чистке ковров). Предприятие является владельцем данных своих клиентов и сотрудников. Cleanet обрабатывает эти данные от имени предприятия и только для его работы.',
          'Данные каждого предприятия отделены от других: одно предприятие не видит клиентов, заказы или сообщения другого.',
        ],
      },
      {
        heading: '2. Какие данные собираются',
        list: [
          'Сотрудники предприятия: имя, номер телефона, должность, пароль (только в зашифрованном виде), история действий в системе. Если предприятие включило — фото и биометрический шаблон лица для учёта посещаемости, место отметки прихода и ухода, местоположение водителей в пути.',
          'Клиенты предприятия: имя, номер телефона, адрес и точка на карте, заказы, оплаты, оценки. Если клиент пользуется Telegram-ботом предприятия — идентификатор чата Telegram и сообщения боту.',
          'Instagram (если предприятие подключило свой профессиональный аккаунт Instagram): идентификатор и имя аккаунта, ключ доступа от Meta (в зашифрованном виде), сообщения, отправленные этому аккаунту в Direct, — идентификатор отправителя в Instagram, имя пользователя, текст и время, — а также ответы предприятия, отправленные через Cleanet.',
          'Технические данные: время входа, тип устройства и IP-адрес — для безопасности.',
        ],
      },
      {
        heading: '3. Для чего используются данные',
        list: [
          'Приём, выполнение, доставка заказов и расчёты.',
          'Показ сообщений Instagram в разделе «Обращения» предприятия и возможность ответить на них.',
          'Уведомления клиенту о статусе заказа (Telegram, SMS).',
          'Безопасность: выявление и блокировка постороннего доступа.',
        ],
        note:
          'Данные не продаются, не используются для рекламы и не применяются в других целях без разрешения предприятия. Данные Instagram показываются только тому предприятию, которое подключило этот аккаунт.',
      },
      {
        heading: '4. Кому передаются данные',
        paragraphs: ['Данные передаются только туда, где это необходимо для работы сервиса:'],
        list: [
          'Meta (Instagram) — когда предприятие отвечает на сообщения в Instagram.',
          'Telegram — при отправке сообщений клиенту через бот предприятия.',
          'Click — при онлайн-оплате клиентом.',
          'Сервисы искусственного интеллекта (Google, Anthropic, DeepInfra) — только если предприятие включило AI-помощника или AI-ответы в боте, для подготовки ответа на вопрос.',
          'Хостинг-провайдер, на серверах которого работает сервис.',
          'Уполномоченные государственные органы — в случаях, предусмотренных законом.',
        ],
      },
      {
        heading: '5. Сколько хранятся данные',
        paragraphs: [
          'Данные хранятся, пока предприятие пользуется Cleanet. Некоторые данные удаляются автоматически: фото посещаемости — в срок, заданный предприятием (7–365 дней), кадры отклонённых попыток входа — до 90 дней, точки местоположения водителей — 30 дней.',
          'Если предприятие отключит аккаунт Instagram, новые сообщения перестанут поступать. По запросу на удаление данные удаляются в течение 30 дней (порядок описан на отдельной странице).',
        ],
      },
      {
        heading: '6. Защита',
        list: [
          'Все соединения зашифрованы (HTTPS).',
          'Пароли, ключи доступа Instagram и ключи AI хранятся в базе в зашифрованном виде.',
          'Каждый сотрудник видит только данные, разрешённые его должности.',
          'Фото лиц не выдаются по открытой ссылке — только руководителю предприятия после входа в систему.',
        ],
      },
      {
        heading: '7. Ваши права',
        paragraphs: [
          'Вы можете запросить просмотр, исправление или удаление данных о себе. Для этого напишите предприятию, в которое обращались, или напрямую в Cleanet — контакты ниже.',
        ],
      },
      {
        heading: '8. Изменения',
        paragraphs: ['При изменении политики эта страница обновляется, и меняется дата вверху.'],
      },
    ],
    contactHeading: 'Контакты',
    otherLink: 'Порядок удаления данных',
  },
  en: {
    title: 'Privacy Policy',
    updated: 'Last updated: November 19, 2026',
    intro:
      'Cleanet is a business management system for carpet and upholstery cleaning companies (app.cleanet.uz). This policy explains what data Cleanet collects, why it is used, who it is shared with and how it is protected.',
    sections: [
      {
        heading: '1. Who is responsible for the data',
        paragraphs: [
          'Cleanet is used by businesses (carpet cleaning workshops). Each business owns the data of its customers and staff. Cleanet processes that data on behalf of the business and only to run its operations.',
          'Each business’s data is isolated from other businesses: one business cannot see another business’s customers, orders or messages.',
        ],
      },
      {
        heading: '2. What data is collected',
        list: [
          'Business staff: name, phone number, role, password (stored only as a hash), activity history in the system. If the business enables it — a face photo and face template for attendance, check-in/check-out location, and drivers’ location while on the road.',
          'Business customers: name, phone number, address and map location, orders, payments, ratings. If a customer uses the business’s Telegram bot — the Telegram chat ID and messages sent to the bot.',
          'Instagram (when a business connects its Instagram professional account): the account ID and username, the access token issued by Meta (stored encrypted), and Direct messages sent to that account — the sender’s Instagram-scoped ID, username, message text and time — as well as replies the business sends through Cleanet.',
          'Technical data: sign-in time, device type and IP address — for security.',
        ],
      },
      {
        heading: '3. How the data is used',
        list: [
          'To accept, fulfil, deliver and bill orders.',
          'To show Instagram messages in the business’s “Inquiries” section and let the business’s staff reply to them.',
          'To notify customers about their order status (Telegram, SMS).',
          'Security: detecting and blocking unauthorized access.',
        ],
        note:
          'Data is not sold, is not used for advertising, and is not used for any other purpose without the business’s permission. Instagram data is shown only to the business that connected that account.',
      },
      {
        heading: '4. Who the data is shared with',
        paragraphs: ['Data is transferred only where needed for the service to work:'],
        list: [
          'Meta (Instagram) — when the business replies to Instagram messages.',
          'Telegram — when messages are sent to a customer through the business’s bot.',
          'Click — when a customer pays online.',
          'AI services (Google, Anthropic, DeepInfra) — only if the business has turned on the AI assistant or AI replies in its bot, to prepare an answer to a question.',
          'The hosting provider whose servers run the service.',
          'Competent public authorities — where required by law.',
        ],
      },
      {
        heading: '5. How long data is kept',
        paragraphs: [
          'Data is kept while the business uses Cleanet. Some data is deleted automatically: attendance photos — after the period set by the business (7–365 days), frames from rejected sign-in attempts — within 90 days, driver location points — after 30 days.',
          'If the business disconnects its Instagram account, new messages stop arriving. On a deletion request, data is deleted within 30 days (the procedure is described on a separate page).',
        ],
      },
      {
        heading: '6. Security',
        list: [
          'All connections are encrypted (HTTPS).',
          'Passwords, Instagram access tokens and AI keys are stored encrypted.',
          'Each staff member sees only the data allowed for their role.',
          'Face photos are never served by a public link — only to the business owner, after signing in.',
        ],
      },
      {
        heading: '7. Your rights',
        paragraphs: [
          'You can ask to see, correct or delete data about you. Write to the business you contacted, or directly to Cleanet — contact details are below.',
        ],
      },
      {
        heading: '8. Changes',
        paragraphs: ['If this policy changes, this page is updated and the date at the top changes.'],
      },
    ],
    contactHeading: 'Contact',
    otherLink: 'Data deletion instructions',
  },
};

const DATA_DELETION: Record<LegalLang, LegalDoc> = {
  uz: {
    title: 'Ma’lumotni o‘chirish tartibi',
    updated: 'Oxirgi yangilanish: 2026-yil 19-noyabr',
    intro:
      'Bu sahifa Cleanet’dagi ma’lumotingizni qanday o‘chirtirish mumkinligini tushuntiradi — Instagram orqali korxonaga yozgan bo‘lsangiz ham, korxona mijozi yoki xodimi bo‘lsangiz ham.',
    sections: [
      {
        heading: 'Instagram’da korxonaga yozgan bo‘lsangiz',
        paragraphs: [
          'Korxonaga Instagram Direct’da yozganingizda xabaringiz, Instagram identifikatoringiz va foydalanuvchi nomingiz shu korxonaning Cleanet’dagi «Murojaatlar» bo‘limida saqlanadi. Ularni o‘chirish uchun:',
        ],
        list: [
          'Pastdagi aloqa ma’lumotlari orqali Cleanet’ga yozing va Instagram foydalanuvchi nomingizni (@nom) hamda qaysi korxonaga yozganingizni ayting.',
          'Biz so‘rovni 30 kun ichida bajaramiz: xabarlaringiz va Instagram ma’lumotlaringiz o‘chiriladi, natijasi haqida sizga javob beramiz.',
          'Shuningdek, Facebook yoki Instagram sozlamalarida «Ilovalar va saytlar» bo‘limidan Cleanet ilovasini olib tashlashingiz mumkin.',
        ],
      },
      {
        heading: 'Korxona mijozi bo‘lsangiz',
        paragraphs: [
          'Ism, telefon, manzil va buyurtmalaringiz siz xizmatidan foydalangan korxonada saqlanadi. O‘chirish uchun o‘sha korxonaga yoki Cleanet’ga murojaat qiling. Qonun bo‘yicha saqlanishi shart bo‘lgan moliyaviy yozuvlar (to‘lovlar) shaxsingizni aniqlamaydigan holga keltiriladi.',
        ],
      },
      {
        heading: 'Korxona rahbari bo‘lsangiz',
        list: [
          'Instagram hisobini uzish: «Sozlamalar → Instagram» → «Uzish». Shundan keyin yangi xabarlar kelmaydi va kirish kaliti ishlatilmaydi.',
          'Korxonani va uning barcha ma’lumotlarini butunlay o‘chirish uchun Cleanet’ga murojaat qiling — 30 kun ichida bajariladi.',
        ],
      },
    ],
    contactHeading: 'O‘chirish so‘rovi uchun aloqa',
    otherLink: 'Maxfiylik siyosati',
  },
  ru: {
    title: 'Порядок удаления данных',
    updated: 'Последнее обновление: 19 ноября 2026 г.',
    intro:
      'На этой странице описано, как удалить ваши данные из Cleanet — если вы писали предприятию в Instagram, если вы клиент или сотрудник предприятия.',
    sections: [
      {
        heading: 'Если вы писали предприятию в Instagram',
        paragraphs: [
          'Когда вы пишете предприятию в Instagram Direct, ваше сообщение, идентификатор и имя пользователя Instagram сохраняются в разделе «Обращения» этого предприятия в Cleanet. Чтобы удалить их:',
        ],
        list: [
          'Напишите в Cleanet по контактам ниже и укажите ваше имя пользователя Instagram (@имя) и предприятие, которому вы писали.',
          'Мы выполним запрос в течение 30 дней: ваши сообщения и данные Instagram будут удалены, и мы сообщим вам результат.',
          'Также вы можете удалить приложение Cleanet в настройках Facebook или Instagram в разделе «Приложения и сайты».',
        ],
      },
      {
        heading: 'Если вы клиент предприятия',
        paragraphs: [
          'Ваше имя, телефон, адрес и заказы хранятся у предприятия, услугами которого вы пользовались. Для удаления обратитесь к этому предприятию или в Cleanet. Финансовые записи (оплаты), которые закон требует хранить, обезличиваются.',
        ],
      },
      {
        heading: 'Если вы руководитель предприятия',
        list: [
          'Отключить аккаунт Instagram: «Настройки → Instagram» → «Отключить». После этого новые сообщения не поступают, ключ доступа не используется.',
          'Чтобы полностью удалить предприятие и все его данные, обратитесь в Cleanet — удаление выполняется в течение 30 дней.',
        ],
      },
    ],
    contactHeading: 'Контакты для запроса на удаление',
    otherLink: 'Политика конфиденциальности',
  },
  en: {
    title: 'Data Deletion Instructions',
    updated: 'Last updated: November 19, 2026',
    intro:
      'This page explains how to have your data deleted from Cleanet — whether you messaged a business on Instagram, or you are a customer or staff member of a business.',
    sections: [
      {
        heading: 'If you messaged a business on Instagram',
        paragraphs: [
          'When you message a business in Instagram Direct, your message, Instagram-scoped ID and username are stored in that business’s “Inquiries” section in Cleanet. To have them deleted:',
        ],
        list: [
          'Contact Cleanet using the details below and include your Instagram username (@name) and the business you messaged.',
          'We complete the request within 30 days: your messages and Instagram data are deleted and we reply to confirm.',
          'You can also remove the Cleanet app in your Facebook or Instagram settings under “Apps and websites”.',
        ],
      },
      {
        heading: 'If you are a customer of a business',
        paragraphs: [
          'Your name, phone, address and orders are kept by the business you used. To delete them, contact that business or Cleanet. Financial records (payments) that must be kept by law are anonymized.',
        ],
      },
      {
        heading: 'If you are a business owner',
        list: [
          'Disconnect Instagram: “Settings → Instagram” → “Disconnect”. New messages stop arriving and the access token is no longer used.',
          'To delete the business and all of its data entirely, contact Cleanet — it is done within 30 days.',
        ],
      },
    ],
    contactHeading: 'Contact for deletion requests',
    otherLink: 'Privacy Policy',
  },
};

export function legalDoc(kind: LegalKind, lang: LegalLang): LegalDoc {
  return (kind === 'privacy' ? PRIVACY : DATA_DELETION)[lang];
}

export const LEGAL_PATH: Record<LegalKind, string> = {
  privacy: '/privacy',
  'data-deletion': '/data-deletion',
};

/** `?lang=` → saqlangan interfeys tili → brauzer tili → o'zbekcha. */
export function resolveLegalLang(
  param: string | null,
  storedLocale: string | null,
  browser: string | null,
): LegalLang {
  if (param === 'uz' || param === 'ru' || param === 'en') return param;
  const pick = (v: string | null): LegalLang | null => {
    if (!v) return null;
    const s = v.toLowerCase();
    if (s.startsWith('uz')) return 'uz';
    if (s.startsWith('ru')) return 'ru';
    if (s.startsWith('en')) return 'en';
    return null;
  };
  return pick(storedLocale) ?? pick(browser) ?? 'uz';
}
