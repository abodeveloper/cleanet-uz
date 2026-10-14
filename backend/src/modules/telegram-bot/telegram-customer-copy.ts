/**
 * Mijoz botining BARCHA matni va tugmalari — ikki tilda (`L(uz, ru)`).
 *
 * Xodim matni `telegram-copy.ts` da qoladi (o'zbekcha). Bu yerda faqat
 * mijoz ko'radigan narsa: aralashtirilsa yangi mijoz matni o'zbekcha
 * qolib ketardi va ruscha tanlagan odam yarim tarjima ko'rardi.
 */
import type { CustomerBotHours } from '../../common/settings/customer-bot';
import { clockText } from '../../common/settings/customer-bot';
import {
  bullet,
  esc,
  iconBullet,
  iconLine,
  muted,
  title,
} from './telegram-copy';
import { getBotLocale, L } from './telegram-locale';

// ─── Tugmalar ──────────────────────────────────────────────────────────

/**
 * Tugma matni QISQA bo'lsin: telefonda qatordagi tugmalar enini teng
 * bo'lishadi va uzun yozuv kesilib qolardi (bir qatorda ko'pi bilan 2 ta).
 * `aliases` — avvalgi uzun yozuvlar: mijoz telefonida eski klaviatura hali
 * turgan bo'lishi mumkin, u ham tanilsin.
 */
const BUTTONS: Record<
  string,
  { emoji: string; uz: string; ru: string; aliases?: readonly string[] }
> = {
  ORDER: { emoji: '🧺', uz: 'Buyurtma berish', ru: 'Оформить заказ' },
  MY_ORDERS: {
    emoji: '📦',
    uz: 'Buyurtmalarim',
    ru: 'Мои заказы',
    aliases: ['Mening buyurtmalarim'],
  },
  ACCOUNT: { emoji: '💳', uz: 'Hisobim', ru: 'Мой счёт' },
  PRICES: { emoji: '💰', uz: 'Narxlar', ru: 'Цены' },
  CONTACT: { emoji: '📞', uz: 'Aloqa', ru: 'Контакты' },
  LOCATION: {
    emoji: '📍',
    uz: 'Manzilim',
    ru: 'Мой адрес',
    aliases: ['Joylashuvni yangilash', 'Обновить адрес'],
  },
  HELP: { emoji: '📖', uz: 'Yordam', ru: 'Помощь' },
  // Til tugmasi IKKALA tilda bir xil — noto'g'ri tilni tanlagan odam ham
  // uni topishi kerak.
  LANGUAGE: { emoji: '🌐', uz: 'Til · Язык', ru: 'Til · Язык' },
  CANCEL: { emoji: '↩️', uz: 'Bekor qilish', ru: 'Отмена' },
  SHARE_CONTACT: {
    emoji: '📱',
    uz: 'Raqamni ulashish',
    ru: 'Отправить номер',
    aliases: ['Kontaktni ulashish', 'Поделиться контактом'],
  },
  SEND_LOCATION: {
    emoji: '📍',
    uz: 'Joylashuvni yuborish',
    ru: 'Отправить геолокацию',
  },
  SAVED_LOCATION: {
    emoji: '🏠',
    uz: 'Saqlangan manzil',
    ru: 'Сохранённый адрес',
  },
  SKIP: {
    emoji: '⏭',
    uz: 'O‘tkazish',
    ru: 'Пропустить',
    aliases: ['O‘tkazib yuborish'],
  },
};

export type CustomerButton =
  | 'ORDER'
  | 'MY_ORDERS'
  | 'ACCOUNT'
  | 'PRICES'
  | 'CONTACT'
  | 'LOCATION'
  | 'HELP'
  | 'LANGUAGE'
  | 'CANCEL'
  | 'SHARE_CONTACT'
  | 'SEND_LOCATION'
  | 'SAVED_LOCATION'
  | 'SKIP';

/** Joriy tildagi tugma matni (emoji bilan). */
export function cbtn(key: CustomerButton): string {
  const b = BUTTONS[key];
  return `${b.emoji} ${getBotLocale() === 'ru' ? b.ru : b.uz}`;
}

/** Bir tugmaning tanilishi mumkin bo'lgan BARCHA yozuvlari. */
export function customerButtonLabels(key: CustomerButton): string[] {
  const b = BUTTONS[key];
  return [b.uz, b.ru, ...(b.aliases ?? [])].map((l) => `${b.emoji} ${l}`);
}

/**
 * Kelgan matn qaysi tugma — IKKALA tilda va eski yozuvlar bilan
 * solishtiriladi: til almashgan yoki bot yangilangan paytda eski
 * klaviatura ekranda qolgan bo'lishi mumkin.
 */
export function matchCustomerButton(text: string): CustomerButton | null {
  const t = text.trim();
  for (const key of Object.keys(BUTTONS) as CustomerButton[]) {
    if (customerButtonLabels(key).includes(t)) return key;
  }
  return null;
}

type ReplyButton = {
  text: string;
  request_contact?: boolean;
  request_location?: boolean;
};

/** Qatorda ko'pi bilan nechta tugma — ko'proq bo'lsa yozuv kesiladi. */
export const MAX_BUTTONS_PER_ROW = 2;

function replyKeyboard(rows: ReplyButton[][], placeholder: string) {
  return {
    keyboard: rows,
    resize_keyboard: true,
    is_persistent: true,
    input_field_placeholder: placeholder,
  };
}

/**
 * Bog'langan mijoz menyusi. Til tugmasi menyuda YO'Q — u «Yordam» ichida
 * va `/til` buyrug'ida: kamdan-kam bosiladi, menyuda esa qatorni siqardi.
 */
export function customerKeyboard(opts: { ordering: boolean }) {
  const rows: ReplyButton[][] = [];
  if (opts.ordering) rows.push([{ text: cbtn('ORDER') }]);
  rows.push(
    [{ text: cbtn('MY_ORDERS') }, { text: cbtn('ACCOUNT') }],
    [{ text: cbtn('PRICES') }, { text: cbtn('CONTACT') }],
    [
      { text: cbtn('LOCATION'), request_location: true },
      { text: cbtn('HELP') },
    ],
  );
  return replyKeyboard(rows, L('Menyudan tanlang…', 'Выберите в меню…'));
}

/**
 * Korxona botida hali bog'lanmagan mehmon: kontakt + ochiq ma'lumot.
 * Bo'lajak mijoz narxni bog'lanishdan OLDIN ko'rishi kerak.
 */
export function prospectKeyboard(opts: { ordering: boolean }) {
  const rows: ReplyButton[][] = [];
  if (opts.ordering) rows.push([{ text: cbtn('ORDER') }]);
  rows.push(
    [{ text: cbtn('SHARE_CONTACT'), request_contact: true }],
    [{ text: cbtn('PRICES') }, { text: cbtn('CONTACT') }],
    [{ text: cbtn('LANGUAGE') }],
  );
  return replyKeyboard(
    rows,
    L('Telefon raqamingizni ulashing…', 'Поделитесь номером телефона…'),
  );
}

/** Yordam xabari ostidagi til tugmalari (menyuda til tugmasi yo'q). */
export function languageInlineRows() {
  return [
    [
      { text: '🇺🇿 O‘zbekcha', callback_data: 'lang:uz' },
      { text: '🇷🇺 Русский', callback_data: 'lang:ru' },
    ],
  ];
}

/**
 * Mijoz botining buyruqlar menyusi — korxona boti ham, platforma boti ham
 * SHU ro'yxatdan. Ilgari korxona botiga ro'yxat `companies.service` da
 * alohida qotirilgan edi va yangi buyruqlar u yerga yetmay qolgan.
 */
export const CUSTOMER_BOT_COMMANDS: Record<
  'uz' | 'ru',
  { command: string; description: string }[]
> = {
  uz: [
    { command: 'start', description: 'Botni boshlash / bog‘lash' },
    { command: 'buyurtma_berish', description: 'Buyurtma berish' },
    { command: 'buyurtmalar', description: 'Buyurtmalarim va so‘rovim' },
    { command: 'hisob', description: 'Qarz va to‘lov' },
    { command: 'narxlar', description: 'Xizmatlar va narxlar' },
    { command: 'aloqa', description: 'Telefon, manzil, ish vaqti' },
    { command: 'til', description: 'Tilni almashtirish · Язык' },
    { command: 'yordam', description: 'Yordam' },
    { command: 'bekor', description: 'Joriy amalni bekor qilish' },
  ],
  ru: [
    { command: 'start', description: 'Начать / подключиться' },
    { command: 'buyurtma_berish', description: 'Оформить заказ' },
    { command: 'buyurtmalar', description: 'Мои заказы и заявка' },
    { command: 'hisob', description: 'Долг и оплата' },
    { command: 'narxlar', description: 'Услуги и цены' },
    { command: 'aloqa', description: 'Телефон, адрес, часы работы' },
    { command: 'til', description: 'Сменить язык · Til' },
    { command: 'yordam', description: 'Помощь' },
    { command: 'bekor', description: 'Отменить действие' },
  ],
};

export function contactOnlyKeyboard() {
  return {
    keyboard: [
      [{ text: cbtn('SHARE_CONTACT'), request_contact: true }],
      [{ text: cbtn('CANCEL') }],
    ],
    resize_keyboard: true,
    one_time_keyboard: true,
    input_field_placeholder: L(
      'Telefon raqamingizni ulashing…',
      'Поделитесь номером телефона…',
    ),
  };
}

export function orderLocationKeyboard(hasSaved: boolean) {
  const rows: ReplyButton[][] = [
    [{ text: cbtn('SEND_LOCATION'), request_location: true }],
  ];
  if (hasSaved) rows.push([{ text: cbtn('SAVED_LOCATION') }]);
  rows.push([{ text: cbtn('SKIP') }, { text: cbtn('CANCEL') }]);
  return {
    keyboard: rows,
    resize_keyboard: true,
    one_time_keyboard: true,
    input_field_placeholder: L(
      'Joylashuv yuboring yoki manzilni yozing…',
      'Отправьте геолокацию или напишите адрес…',
    ),
  };
}

/** Faqat «O'tkazish» — bekor qilish ma'nosiz bo'lgan joyda (baho izohi). */
export function skipOnlyKeyboard() {
  return {
    keyboard: [[{ text: cbtn('SKIP') }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  };
}

export function flowTextKeyboard() {
  return {
    keyboard: [[{ text: cbtn('SKIP') }, { text: cbtn('CANCEL') }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  };
}

// ─── Ish vaqti ─────────────────────────────────────────────────────────

const WEEKDAYS: Record<'uz' | 'ru', string[]> = {
  uz: ['Du', 'Se', 'Chor', 'Pay', 'Ju', 'Sha', 'Yak'],
  ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
};

/** «Du–Sha · 09:00–18:00»; uzilgan kunlar vergul bilan («Du, Chor, Ju»). */
export function hoursText(hours: CustomerBotHours): string {
  const names = WEEKDAYS[getBotLocale()];
  const days = [...hours.days].sort((a, b) => a - b);
  const contiguous = days.every((d, i) => i === 0 || d === days[i - 1] + 1);
  const dayPart =
    days.length === 7
      ? L('Har kuni', 'Ежедневно')
      : contiguous && days.length > 2
        ? `${names[days[0] - 1]}–${names[days[days.length - 1] - 1]}`
        : days.map((d) => names[d - 1]).join(', ');
  return `${dayPart} · ${clockText(hours.open)}–${clockText(hours.close)}`;
}

// ─── Umumiy bloklar ────────────────────────────────────────────────────

export type ContactBits = {
  phone?: string | null;
  address?: string | null;
  hours?: CustomerBotHours | null;
};

function contactLines(companyName: string, c?: ContactBits): string[] {
  const phone = c?.phone?.trim();
  const address = c?.address?.trim();
  if (!phone && !address && !c?.hours) return [];
  const lines = [
    '',
    title('📞', L('Aloqa', 'Контакты')),
    iconLine('🏢', L('Korxona', 'Компания'), companyName),
  ];
  if (phone) lines.push(iconLine('📱', L('Telefon', 'Телефон'), phone));
  if (address) lines.push(iconLine('📍', L('Manzil', 'Адрес'), address));
  if (c?.hours)
    lines.push(
      iconLine('🕘', L('Ish vaqti', 'Часы работы'), hoursText(c.hours)),
    );
  return lines;
}

function menuBullets(ordering: boolean): string[] {
  return [
    ...(ordering
      ? [
          iconBullet(
            '🧺',
            L(
              '«Buyurtma berish» — gilam yuvishga so‘rov',
              '«Оформить заказ» — заявка на стирку',
            ),
          ),
        ]
      : []),
    iconBullet(
      '📦',
      L(
        '«Buyurtmalarim» — holat, summa, so‘rovingiz',
        '«Мои заказы» — статус, сумма, ваша заявка',
      ),
    ),
    iconBullet(
      '💳',
      L('«Hisobim» — qarz va to‘lov', '«Мой счёт» — долг и оплата'),
    ),
    iconBullet(
      '💰',
      L('«Narxlar» — xizmatlar va narxlar', '«Цены» — услуги и цены'),
    ),
    iconBullet(
      '📞',
      L(
        '«Aloqa» — telefon, manzil, xarita',
        '«Контакты» — телефон, адрес, карта',
      ),
    ),
  ];
}

// ─── Matnlar ───────────────────────────────────────────────────────────

export const CUSTOMER_COPY = {
  welcome: (
    brandName: string,
    companyBot: boolean,
    opts: { ordering: boolean; contact?: ContactBits },
  ) =>
    [
      title('🧺', brandName),
      '',
      companyBot
        ? L(
            `<b>${esc(brandName)}</b> mijozlari uchun rasmiy yordamchi.`,
            `Официальный помощник для клиентов <b>${esc(brandName)}</b>.`,
          )
        : L(
            'Gilam va parda yuvish xizmati uchun rasmiy yordamchi.',
            'Официальный помощник службы стирки ковров и штор.',
          ),
      '',
      title('🔗', L('Bog‘lanish', 'Подключение')),
      iconBullet(
        '📱',
        L('Telefon raqamingizni ulashing', 'Поделитесь номером телефона'),
      ),
      iconBullet('⌨️', L('Yoki raqamni yozib yuboring', 'Или напишите номер')),
      ...(companyBot
        ? [
            '',
            muted(
              opts.ordering
                ? L(
                    'Bog‘lanmasdan ham buyurtma berishingiz, «Narxlar» va «Aloqa» ni ko‘rishingiz mumkin.',
                    'Без подключения можно оформить заказ и посмотреть «Цены» и «Контакты».',
                  )
                : L(
                    'Bog‘lanmasdan ham «Narxlar» va «Aloqa» ni ko‘rishingiz mumkin.',
                    'Без подключения доступны «Цены» и «Контакты».',
                  ),
            ),
            ...contactLines(brandName, opts.contact),
          ]
        : ['', muted(L('Pastdagi tugmani bosing.', 'Нажмите кнопку ниже.'))]),
    ].join('\n'),

  linked: (fullName: string, companyName: string, ordering: boolean) =>
    [
      title('🧺', companyName),
      '',
      title('✅', L('Muvaffaqiyatli bog‘landi', 'Успешно подключено')),
      '',
      iconLine('👤', L('Mijoz', 'Клиент'), fullName),
      iconLine('🏢', L('Korxona', 'Компания'), companyName),
      '',
      title('✨', L('Nima qilishingiz mumkin', 'Что можно сделать')),
      ...menuBullets(ordering),
      '',
      muted(L('Pastdagi menyudan foydalaning.', 'Пользуйтесь меню ниже.')),
    ].join('\n'),

  alreadyLinked: (
    companyName: string,
    ordering: boolean,
    contact?: ContactBits,
  ) =>
    [
      title('🧺', companyName),
      '',
      title('👋', L('Xush kelibsiz', 'Добро пожаловать')),
      '',
      L(
        `Siz <b>${esc(companyName)}</b> mijozisiz.`,
        `Вы клиент <b>${esc(companyName)}</b>.`,
      ),
      '',
      title('✨', L('Tezkor amallar', 'Быстрые действия')),
      ...menuBullets(ordering),
      ...contactLines(companyName, contact),
    ].join('\n'),

  help: (
    linked: boolean,
    opts: {
      companyName?: string | null;
      ordering: boolean;
      contact?: ContactBits;
    },
  ) =>
    [
      title('📖', L('Mijoz uchun yo‘riqnoma', 'Справка для клиента')),
      '',
      ...(linked
        ? [
            ...menuBullets(opts.ordering),
            bullet(
              L(
                'Joylashuvni yangilang — manzil saqlanadi',
                'Обновите геолокацию — адрес сохранится',
              ),
            ),
            bullet(
              L(
                '«Til · Язык» — tilni almashtirish',
                '«Til · Язык» — сменить язык',
              ),
            ),
            bullet(
              L('/start — bog‘lanish holati', '/start — статус подключения'),
            ),
          ]
        : [
            bullet(
              L(
                '/start — bog‘lanishni boshlash',
                '/start — начать подключение',
              ),
            ),
            bullet(
              L(
                'Kontaktni ulashing yoki telefon yozing',
                'Поделитесь контактом или напишите номер',
              ),
            ),
            bullet(
              L(
                '«Narxlar» va «Aloqa» — bog‘lanmasdan ham ochiladi',
                '«Цены» и «Контакты» доступны без подключения',
              ),
            ),
          ]),
      ...contactLines(
        opts.companyName?.trim() || L('Korxona', 'Компания'),
        opts.contact,
      ),
      '',
      muted(
        opts.contact?.phone?.trim()
          ? L(
              'Savollar bo‘lsa, telefon orqali bog‘laning.',
              'Если есть вопросы — позвоните нам.',
            )
          : L(
              'Savollar bo‘lsa, korxonaga murojaat qiling.',
              'Если есть вопросы — обратитесь в компанию.',
            ),
      ),
    ].join('\n'),

  ordersEmpty: () =>
    [
      title('📦', L('Buyurtmalar', 'Заказы')),
      '',
      L('Hozircha buyurtma topilmadi.', 'Заказов пока нет.'),
      muted(
        L(
          'Yangi buyurtma ochilganda shu yerdan kuzatasiz.',
          'Новый заказ можно будет отслеживать здесь.',
        ),
      ),
    ].join('\n'),

  ordersList: (lines: string[]) =>
    [
      title('📦', L('Buyurtmalarim', 'Мои заказы')),
      '',
      ...lines.map((l) => bullet(l)),
      '',
      muted(
        L(
          'Batafsil uchun quyidagi tugmani bosing.',
          'Нажмите кнопку для подробностей.',
        ),
      ),
    ].join('\n'),

  orderNotFound: (num: number) =>
    [
      title('🔍', L('Topilmadi', 'Не найдено')),
      '',
      L(
        `<b>#${num}</b> buyurtma siznikiga tegishli emas yoki yo‘q.`,
        `Заказ <b>#${num}</b> не найден или не принадлежит вам.`,
      ),
    ].join('\n'),

  needLink: () =>
    [
      title('🔗', L('Avval bog‘laning', 'Сначала подключитесь')),
      '',
      L(
        'Bu bo‘lim uchun telefon orqali mijoz sifatida bog‘laning.',
        'Для этого раздела подключитесь как клиент по номеру телефона.',
      ),
      muted(L('/start — bog‘lanishni boshlash', '/start — начать подключение')),
    ].join('\n'),

  locationSaved: () =>
    [
      title('✅', L('Lokatsiya saqlandi', 'Геолокация сохранена')),
      '',
      L('Rahmat! Manzilingiz yangilandi.', 'Спасибо! Адрес обновлён.'),
    ].join('\n'),

  phoneInvalid: () =>
    [
      title('📱', L('Telefon aniqlanmadi', 'Номер не распознан')),
      '',
      L('Format:', 'Формат:') + ' <code>+998 XX XXX XX XX</code>',
    ].join('\n'),

  phoneNotFound: (
    phone: string,
    opts?: {
      companyName?: string | null;
      ordering?: boolean;
      contact?: ContactBits;
    },
  ) =>
    [
      title('🔍', L('Mijoz topilmadi', 'Клиент не найден')),
      '',
      L(
        `<code>${esc(phone)}</code> raqami bazada yo‘q.`,
        `Номер <code>${esc(phone)}</code> не найден в базе.`,
      ),
      '',
      ...(opts?.ordering
        ? [
            L(
              'Birinchi buyurtmani shu yerdan berishingiz mumkin — «Buyurtma berish» tugmasini bosing.',
              'Первый заказ можно оформить прямо здесь — нажмите «Оформить заказ».',
            ),
          ]
        : [
            muted(
              L(
                'Birinchi buyurtmangizda operator sizni ro‘yxatga oladi — shundan keyin shu raqam bilan bog‘lanasiz.',
                'При первом заказе оператор внесёт вас в базу — после этого подключитесь по этому номеру.',
              ),
            ),
          ]),
      ...(opts?.companyName
        ? contactLines(opts.companyName, opts.contact)
        : []),
    ].join('\n'),

  useCompanyBot: (
    companyName: string,
    botUsername: string | null | undefined,
    deepLink: string | null,
  ) =>
    [
      title('🏢', companyName),
      '',
      L(
        'Bu korxona o‘z Telegram botidan foydalanadi.',
        'У этой компании свой Telegram-бот.',
      ),
      botUsername
        ? iconLine('🤖', L('Bot', 'Бот'), `@${botUsername.replace(/^@/, '')}`)
        : '',
      deepLink
        ? `\n<a href="${esc(deepLink)}">${L('Botni ochish', 'Открыть бота')}</a>`
        : '',
    ]
      .filter(Boolean)
      .join('\n'),

  useCompanyBotsList: (lines: string[]) =>
    [
      title('🏢', L('Korxona botlari', 'Боты компаний')),
      '',
      L(
        'Bu raqam korxonalarda topildi — ular o‘z botidan foydalanadi:',
        'Номер найден в компаниях, у которых свой бот:',
      ),
      '',
      ...lines.map((l) => bullet(l)),
      '',
      muted(
        L(
          'Kerakli botni ochib /start qiling.',
          'Откройте нужного бота и нажмите /start.',
        ),
      ),
    ].join('\n'),

  pickCompany: () =>
    [
      title('🏢', L('Korxonani tanlang', 'Выберите компанию')),
      '',
      L(
        'Bir nechta korxonada topildingiz. Qaysi biriga bog‘laysiz?',
        'Вы найдены в нескольких компаниях. К какой подключиться?',
      ),
    ].join('\n'),

  accountTaken: () =>
    [
      title('⚠️', L('Band akkaunt', 'Аккаунт занят')),
      '',
      L(
        'Bu Telegram akkaunt boshqa mijozga bog‘langan.',
        'Этот Telegram-аккаунт привязан к другому клиенту.',
      ),
    ].join('\n'),

  customerMissing: () =>
    [
      title('🔍', L('Mijoz topilmadi', 'Клиент не найден')),
      '',
      muted(L('Qayta urinib ko‘ring.', 'Попробуйте ещё раз.')),
    ].join('\n'),

  wrongCompany: () =>
    [
      title('🔍', L('Mijoz topilmadi', 'Клиент не найден')),
      '',
      muted(
        L(
          'Boshqa korxonaga tegishli yoki o‘chirilgan.',
          'Относится к другой компании или удалён.',
        ),
      ),
    ].join('\n'),

  cancelled: () =>
    [
      title('↩️', L('Bekor qilindi', 'Отменено')),
      '',
      muted(
        L('Yangi amalni menyudan boshlang.', 'Начните новое действие из меню.'),
      ),
    ].join('\n'),

  unknown: () =>
    [
      title('🤔', L('Tushunmadim', 'Не понял')),
      '',
      L(
        'Menyudan tanlang yoki /yordam yuboring.',
        'Выберите в меню или отправьте /help.',
      ),
    ].join('\n'),

  // ─── Til ───
  languagePick: () =>
    [title('🌐', 'Til · Язык'), '', 'Tilni tanlang:', 'Выберите язык:'].join(
      '\n',
    ),

  languageSet: () => L('✅ Til: o‘zbekcha', '✅ Язык: русский'),

  // ─── Buyurtma so'rovi ───
  orderingDisabled: (phone: string | null) =>
    [
      title('🧺', L('Buyurtma berish', 'Оформить заказ')),
      '',
      L(
        'Buyurtmani telefon orqali qabul qilamiz.',
        'Заказы принимаем по телефону.',
      ),
      ...(phone ? [iconLine('📱', L('Telefon', 'Телефон'), phone)] : []),
    ].join('\n'),

  orderAskContact: () =>
    [
      title('🧺', L('Buyurtma berish', 'Оформить заказ')),
      '',
      L(
        'Operator siz bilan bog‘lanishi uchun telefon raqamingizni pastdagi tugma bilan ulashing.',
        'Чтобы оператор связался с вами, поделитесь номером кнопкой ниже.',
      ),
    ].join('\n'),

  orderContactNotOwn: () =>
    [
      title('📱', L('O‘z raqamingiz kerak', 'Нужен ваш номер')),
      '',
      L(
        'Iltimos, raqamni yozmasdan, pastdagi «Kontaktni ulashish» tugmasini bosing — shunda raqam haqiqatan sizniki ekani tasdiqlanadi.',
        'Пожалуйста, не вводите номер вручную — нажмите «Поделиться контактом», так номер подтвердится.',
      ),
    ].join('\n'),

  orderAskName: (suggestion: string | null) =>
    [
      title('👤', L('Ismingiz', 'Ваше имя')),
      '',
      L(
        'Sizga qanday murojaat qilaylik? Ismingizni yozing.',
        'Как к вам обращаться? Напишите имя.',
      ),
      ...(suggestion
        ? [
            '',
            muted(
              L(
                `Yoki pastdagi «${suggestion}» tugmasini bosing.`,
                `Или нажмите «${suggestion}» ниже.`,
              ),
            ),
          ]
        : []),
    ].join('\n'),

  orderAlreadyPending: (at: string) =>
    [
      title('⏳', L('So‘rovingiz qabul qilingan', 'Ваша заявка уже принята')),
      '',
      L(
        `${at} da yuborgan so‘rovingiz operator navbatida. Tez orada qo‘ng‘iroq qilamiz.`,
        `Заявка от ${at} уже в очереди оператора. Скоро позвоним.`,
      ),
      muted(
        L(
          'Shoshilinch bo‘lsa — «Aloqa» dagi raqamga qo‘ng‘iroq qiling.',
          'Если срочно — позвоните по номеру из «Контакты».',
        ),
      ),
    ].join('\n'),

  orderAskMode: () =>
    [
      title('🧺', L('Qayerda yuvamiz?', 'Где стираем?')),
      '',
      iconBullet(
        '🏭',
        L(
          'Sexda — gilamni olib ketamiz va yuvib qaytaramiz',
          'В цехе — заберём ковёр и вернём чистым',
        ),
      ),
      iconBullet(
        '🏠',
        L(
          'Joyida — yuvuvchi manzilingizga keladi',
          'На месте — мастер приедет к вам',
        ),
      ),
    ].join('\n'),

  modeWorkshop: () => L('🏭 Sexda yuvish', '🏭 Стирка в цехе'),
  modeOnSite: () => L('🏠 Joyida yuvish', '🏠 Стирка на месте'),

  orderAskServices: (selected: number) =>
    [
      title('🧾', L('Nimani yuvamiz?', 'Что стираем?')),
      '',
      L(
        'Bir yoki bir nechtasini belgilang, so‘ng «Davom etish».',
        'Отметьте одно или несколько, затем «Далее».',
      ),
      muted(
        selected > 0
          ? L(`Tanlandi: ${selected} ta`, `Выбрано: ${selected}`)
          : L(
              'Bilmasangiz — operator aniqlaydi, shunchaki davom eting.',
              'Не знаете — оператор уточнит, просто продолжайте.',
            ),
      ),
    ].join('\n'),

  continueBtn: () => L('➡️ Davom etish', '➡️ Далее'),

  orderAskLocation: (hasSaved: boolean) =>
    [
      title('📍', L('Manzil', 'Адрес')),
      '',
      L(
        'Joylashuvingizni yuboring yoki manzilni yozing.',
        'Отправьте геолокацию или напишите адрес.',
      ),
      ...(hasSaved
        ? [
            muted(
              L(
                'Avvalgi manzilingiz saqlangan — uni tanlashingiz mumkin.',
                'Ваш прошлый адрес сохранён — можно выбрать его.',
              ),
            ),
          ]
        : []),
    ].join('\n'),

  orderAskWhen: () =>
    [
      title('🕘', L('Qachon qulay?', 'Когда удобно?')),
      '',
      L(
        'Operator aniq vaqtni siz bilan kelishadi.',
        'Точное время оператор согласует с вами.',
      ),
    ].join('\n'),

  whenToday: () => L('Bugun', 'Сегодня'),
  whenTomorrow: () => L('Ertaga', 'Завтра'),
  whenAgree: () => L('Operator bilan kelishaman', 'Договорюсь с оператором'),

  orderAskComment: () =>
    [
      title('✍️', L('Izoh', 'Комментарий')),
      '',
      L(
        'Qo‘shimcha ma’lumot yozing (masalan: 2 ta gilam, 3×4 m) yoki o‘tkazib yuboring.',
        'Добавьте детали (например: 2 ковра, 3×4 м) или пропустите.',
      ),
    ].join('\n'),

  orderSummary: (s: {
    name: string;
    phone: string;
    mode: string | null;
    services: string[];
    location: string | null;
    when: string;
    comment: string | null;
  }) =>
    [
      title('📝', L('So‘rovni tekshiring', 'Проверьте заявку')),
      '',
      iconLine('👤', L('Ism', 'Имя'), s.name),
      iconLine('📱', L('Telefon', 'Телефон'), s.phone),
      ...(s.mode ? [iconLine('🧺', L('Yuvish', 'Стирка'), s.mode)] : []),
      iconLine(
        '🧾',
        L('Xizmatlar', 'Услуги'),
        s.services.length
          ? s.services.join(', ')
          : L('operator aniqlaydi', 'уточнит оператор'),
      ),
      iconLine(
        '📍',
        L('Manzil', 'Адрес'),
        s.location ?? L('operator so‘raydi', 'уточнит оператор'),
      ),
      iconLine('🕘', L('Qulay vaqt', 'Удобное время'), s.when),
      ...(s.comment
        ? [iconLine('✍️', L('Izoh', 'Комментарий'), s.comment)]
        : []),
    ].join('\n'),

  sendBtn: () => L('✅ Yuborish', '✅ Отправить'),
  cancelBtn: () => L('✖️ Bekor qilish', '✖️ Отмена'),

  orderSent: (opts: {
    openNow: boolean | null;
    hours: CustomerBotHours | null;
  }) =>
    [
      title('✅', L('So‘rovingiz qabul qilindi', 'Заявка принята')),
      '',
      opts.openNow === false && opts.hours
        ? L(
            `Hozir ish vaqti emas (${hoursText(opts.hours)}). Operator ish vaqtida qo‘ng‘iroq qiladi.`,
            `Сейчас нерабочее время (${hoursText(opts.hours)}). Оператор позвонит в рабочее время.`,
          )
        : L(
            'Operator tez orada qo‘ng‘iroq qilib, vaqt va narxni kelishadi.',
            'Оператор скоро позвонит и согласует время и цену.',
          ),
      '',
      muted(
        L(
          'So‘rovingizni «Buyurtmalarim» da ko‘rasiz va kerak bo‘lsa bekor qilasiz.',
          'Заявка видна в «Мои заказы» — там же её можно отменить.',
        ),
      ),
    ].join('\n'),

  flowExpired: () =>
    [
      title('⏱', L('Vaqt tugadi', 'Время истекло')),
      '',
      L('Qaytadan boshlang.', 'Начните заново.'),
    ].join('\n'),

  // ─── Yuborilgan so'rov ───
  myRequest: (sentAt: string) =>
    [
      title('⏳', L('Yuborgan so‘rovingiz', 'Ваша заявка')),
      iconLine('🕘', L('Yuborilgan', 'Отправлена'), sentAt),
      iconLine(
        '📌',
        L('Holat', 'Статус'),
        L('operator qo‘ng‘iroq qilishini kutmoqda', 'ждёт звонка оператора'),
      ),
      muted(
        L(
          'Operator vaqt va narxni kelishgach, buyurtma shu yerda chiqadi.',
          'После звонка оператора заказ появится здесь.',
        ),
      ),
    ].join('\n'),

  cancelRequestBtn: () => L('✖️ So‘rovni bekor qilish', '✖️ Отменить заявку'),

  requestCancelled: () =>
    [
      title('↩️', L('So‘rov bekor qilindi', 'Заявка отменена')),
      '',
      L(
        'Kerak bo‘lsa, «Buyurtma berish» orqali qayta yuborishingiz mumkin.',
        'При необходимости отправьте новую через «Оформить заказ».',
      ),
    ].join('\n'),

  requestNotFound: () =>
    L(
      'So‘rov topilmadi — u allaqachon ko‘rib chiqilgan bo‘lishi mumkin.',
      'Заявка не найдена — возможно, её уже обработали.',
    ),

  // ─── Baho ───
  ratePrompt: () => L('⭐ Xizmatimizni baholang:', '⭐ Оцените наш сервис:'),

  rateThanks: () =>
    [
      title('💚', L('Rahmat!', 'Спасибо!')),
      '',
      L('Bahoyingiz biz uchun muhim.', 'Ваша оценка очень важна для нас.'),
    ].join('\n'),

  rateAskComment: () =>
    [
      title('😔', L('Uzr so‘raymiz', 'Нам очень жаль')),
      '',
      L(
        'Nima yoqmadi? Yozib qoldiring — rahbariyat albatta ko‘rib chiqadi.',
        'Что не понравилось? Напишите — руководство обязательно разберётся.',
      ),
    ].join('\n'),

  rateCommentThanks: () =>
    [
      title('🙏', L('Rahmat', 'Спасибо')),
      '',
      L('Fikringiz rahbariyatga yetkazildi.', 'Ваш отзыв передан руководству.'),
    ].join('\n'),

  rateNotFound: () =>
    L(
      'Bu buyurtmani baholab bo‘lmaydi — u topilmadi yoki hali yopilmagan.',
      'Этот заказ нельзя оценить — он не найден или ещё не закрыт.',
    ),

  rateAlready: () =>
    L('Bu buyurtmaga baho allaqachon qo‘yilgan.', 'Этот заказ уже оценён.'),

  // ─── To'lov ───

  payLink: (amount: string) =>
    [
      title('💳', L('To‘lov', 'Оплата')),
      '',
      iconLine('💰', L('Summa', 'Сумма'), amount),
      '',
      L(
        'Pastdagi tugma Click sahifasini ochadi.',
        'Кнопка ниже откроет страницу Click.',
      ),
      muted(
        L(
          'To‘lov tushgach, hisobingiz o‘zi yangilanadi.',
          'После оплаты счёт обновится автоматически.',
        ),
      ),
    ].join('\n'),

  payOpen: () => L('💳 Click’da to‘lash', '💳 Оплатить в Click'),

  payUnavailable: () =>
    [
      title('💳', L('To‘lov', 'Оплата')),
      '',
      L('Hozircha to‘lanadigan summa yo‘q.', 'Сейчас нечего оплачивать.'),
    ].join('\n'),
};

/** `rate:<orderId>:<n>` — 64 baytdan oshmaydi (uuid 36 + 7). */
export const RATE_CALLBACK_PREFIX = 'rate:';

/**
 * Buyurtma yopilganda mijozga ketadigan xabar ostidagi yulduzchalar.
 * Notifications moduli ham ishlatadi — shuning uchun sof funksiya.
 */
export function ratingKeyboard(orderId: string) {
  return {
    inline_keyboard: [
      [1, 2, 3, 4, 5].map((n) => ({
        text: `${n}⭐`,
        callback_data: `${RATE_CALLBACK_PREFIX}${orderId}:${n}`,
      })),
    ],
  };
}

export function parseRateCallback(
  data: string,
): { orderId: string; stars: number } | null {
  if (!data.startsWith(RATE_CALLBACK_PREFIX)) return null;
  const [orderId, n] = data.slice(RATE_CALLBACK_PREFIX.length).split(':');
  const stars = Number(n);
  if (!orderId || !Number.isInteger(stars) || stars < 1 || stars > 5)
    return null;
  return { orderId, stars };
}
