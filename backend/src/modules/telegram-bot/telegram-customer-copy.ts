/**
 * Mijoz botining BARCHA matni va tugmalari — ikki tilda (`L(uz, ru)`).
 *
 * Xodim matni `telegram-copy.ts` da qoladi (o'zbekcha). Bu yerda faqat
 * mijoz ko'radigan narsa: aralashtirilsa yangi mijoz matni o'zbekcha
 * qolib ketardi va ruscha tanlagan odam yarim tarjima ko'rardi.
 */
import type { CustomerBotHours } from '../../common/settings/customer-bot';
import { clockText } from '../../common/settings/customer-bot';
import { card, esc, fact, muted, title } from './telegram-copy';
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
  WORKS: { emoji: '🖼', uz: 'Ishlarimiz', ru: 'Наши работы' },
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
  | 'WORKS'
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

/**
 * Telegram tugma rangi (Bot API: `style`). Ataylab KAM ishlatiladi —
 * ekranda bitta asosiy harakat yashil, bekor qilish qizil; qolgani odatiy.
 * Hamma tugma rangli bo'lsa hech biri ajralib turmaydi.
 */
export type ButtonStyle = 'success' | 'danger' | 'primary';

type ReplyButton = {
  text: string;
  request_contact?: boolean;
  request_location?: boolean;
  style?: ButtonStyle;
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
/**
 * `works` — korxonada nashr qilingan portfolio bor: «🖼 Ishlarimiz»
 * narxlar yonida (ikkalasi «nima qilasiz, qancha turadi?» savoli). Bo'sh
 * portfolioda tugma chiqmaydi — bosilsa hech narsa ko'rsatolmasdi.
 */
/**
 * Yozish maydonidagi xira yozuv. AI yoqilgan korxonada mijozga «oddiy yozish
 * mumkin» deb aytadigan ENG ko'rinadigan joy — har safar yozishga qo'l
 * cho'zganda ko'radi (salomlashuvni hamma ham o'qimaydi).
 */
function aiPlaceholder(): string {
  return L('Savolingizni yozing…', 'Напишите свой вопрос…');
}

export function customerKeyboard(opts: {
  ordering: boolean;
  works?: boolean;
  ai?: boolean;
}) {
  const rows: ReplyButton[][] = [];
  if (opts.ordering) rows.push([{ text: cbtn('ORDER'), style: 'success' }]);
  rows.push([{ text: cbtn('MY_ORDERS') }, { text: cbtn('ACCOUNT') }]);
  if (opts.works) {
    rows.push(
      [{ text: cbtn('PRICES') }, { text: cbtn('WORKS') }],
      [{ text: cbtn('CONTACT') }, { text: cbtn('HELP') }],
      [{ text: cbtn('LOCATION'), request_location: true }],
    );
  } else {
    rows.push(
      [{ text: cbtn('PRICES') }, { text: cbtn('CONTACT') }],
      [
        { text: cbtn('LOCATION'), request_location: true },
        { text: cbtn('HELP') },
      ],
    );
  }
  return replyKeyboard(
    rows,
    opts.ai ? aiPlaceholder() : L('Menyudan tanlang…', 'Выберите в меню…'),
  );
}

/**
 * Korxona botida hali bog'lanmagan mehmon: kontakt + ochiq ma'lumot.
 * Bo'lajak mijoz narxni bog'lanishdan OLDIN ko'rishi kerak.
 */
export function prospectKeyboard(opts: {
  ordering: boolean;
  works?: boolean;
  ai?: boolean;
}) {
  const rows: ReplyButton[][] = [];
  if (opts.ordering) rows.push([{ text: cbtn('ORDER'), style: 'success' }]);
  rows.push([{ text: cbtn('SHARE_CONTACT'), request_contact: true }]);
  if (opts.works) {
    rows.push(
      [{ text: cbtn('PRICES') }, { text: cbtn('WORKS') }],
      [{ text: cbtn('CONTACT') }, { text: cbtn('LANGUAGE') }],
    );
  } else {
    rows.push(
      [{ text: cbtn('PRICES') }, { text: cbtn('CONTACT') }],
      [{ text: cbtn('LANGUAGE') }],
    );
  }
  return replyKeyboard(
    rows,
    opts.ai
      ? aiPlaceholder()
      : L('Telefon raqamingizni ulashing…', 'Поделитесь номером телефона…'),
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
 * Korxona mijoz botining buyruqlar menyusi — SHU ro'yxatdan (platforma
 * boti xodimlar uchun, mijoz buyruqlari unda yo'q). Ilgari korxona botiga ro'yxat `companies.service` da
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

/** Aloqa — karta ichida, emojisiz qatorlar. */
function contactCard(c?: ContactBits): string {
  const phone = c?.phone?.trim();
  const address = c?.address?.trim();
  return card([
    phone ? fact(L('Telefon', 'Телефон'), phone) : '',
    address ? fact(L('Manzil', 'Адрес'), address) : '',
    c?.hours ? fact(L('Ish vaqti', 'Часы работы'), hoursText(c.hours)) : '',
  ]);
}

/**
 * Menyu tugmalari nima qilishi — FAQAT «Yordam» da. Salomlashuvda
 * takrorlanmaydi: tugmalar ekranda allaqachon turibdi.
 */
function menuGuide(ordering: boolean): string[] {
  return [
    ...(ordering
      ? [
          `${cbtn('ORDER')} — ${esc(L('yuvishga so‘rov', 'заявка на стирку'))}`,
        ]
      : []),
    `${cbtn('MY_ORDERS')} — ${esc(L('holat va summa', 'статус и сумма'))}`,
    `${cbtn('ACCOUNT')} — ${esc(L('qarz va to‘lov', 'долг и оплата'))}`,
    `${cbtn('PRICES')} — ${esc(L('xizmatlar narxi', 'цены на услуги'))}`,
    `${cbtn('CONTACT')} — ${esc(L('telefon, manzil, xarita', 'телефон, адрес, карта'))}`,
    `${cbtn('LOCATION')} — ${esc(L('manzilni saqlash', 'сохранить адрес'))}`,
  ];
}

/**
 * «Oddiy yozish mumkin» qatori — salomlashuv va yordamda, faqat AI yoqilgan
 * korxonada. MISOL bilan: odam nima so'rash mumkinligini ko'radi.
 */
function aiHintLine(): string {
  return L(
    'Savolingiz bo‘lsa, oddiy yozing — darhol javob beraman. Masalan: <i>«3×4 gilam qancha?»</i>, <i>«Ertaga gilamlarimni olib keting»</i>.',
    'Есть вопрос — просто напишите, отвечу сразу. Например: <i>«Сколько стоит ковёр 3×4?»</i>, <i>«Заберите завтра мои ковры»</i>.',
  );
}

// ─── Matnlar ───────────────────────────────────────────────────────────

export const CUSTOMER_COPY = {
  /**
   * `/start` — tuzilma qat'iy (nom, ulashish chaqirig'i, izoh), o'rtadagi
   * matn KORXONANIKI (`customer_bot_settings.welcome`). Ilgari bu yerda
   * «Gilam va parda yuvish» qotirilgan edi — parda yuvmaydigan korxona boti
   * mijozga yo'q xizmatni va'da qilardi. Standart qator xizmat nomlamaydi.
   */
  welcome: (
    brandName: string,
    opts: {
      ordering: boolean;
      contact?: ContactBits;
      intro?: string | null;
      ai?: boolean;
    },
  ) =>
    [
      title('🧺', brandName),
      esc(
        opts.intro?.trim() ||
          L('Rasmiy mijoz boti.', 'Официальный бот для клиентов.'),
      ),
      '',
      L(
        'Telefon raqamingizni ulashing — buyurtmalaringiz, hisobingiz va to‘lov shu yerda bo‘ladi.',
        'Поделитесь номером телефона — здесь будут ваши заказы, счёт и оплата.',
      ),
      '',
      muted(
        opts.ordering
          ? L(
              'Ulashmasdan ham buyurtma berish va narxlarni ko‘rish mumkin.',
              'Без номера тоже можно оформить заказ и посмотреть цены.',
            )
          : L(
              'Ulashmasdan ham narxlar va aloqani ko‘rish mumkin.',
              'Без номера доступны цены и контакты.',
            ),
      ),
      ...(opts.ai ? ['', aiHintLine()] : []),
    ].join('\n'),

  linked: (
    fullName: string,
    companyName: string,
    _ordering: boolean,
    ai?: boolean,
  ) =>
    [
      title('✅', L('Bog‘landingiz', 'Вы подключены')),
      L(
        `${esc(fullName)}, endi <b>${esc(companyName)}</b> dagi buyurtmalaringiz va hisobingiz shu yerda.`,
        `${esc(fullName)}, теперь ваши заказы и счёт в <b>${esc(companyName)}</b> — здесь.`,
      ),
      '',
      ai
        ? aiHintLine()
        : muted(L('Pastdagi menyudan tanlang.', 'Выберите в меню ниже.')),
    ].join('\n'),

  alreadyLinked: (
    companyName: string,
    _ordering: boolean,
    _contact?: ContactBits,
    intro?: string | null,
    ai?: boolean,
  ) =>
    [
      title('👋', L('Xush kelibsiz!', 'С возвращением!')),
      L(
        `Siz <b>${esc(companyName)}</b> mijozisiz.`,
        `Вы клиент <b>${esc(companyName)}</b>.`,
      ),
      // Korxona matni (aksiya, yangilik) — bog'langan mijozga ham.
      ...(intro?.trim() ? ['', esc(intro.trim())] : []),
      '',
      ai
        ? aiHintLine()
        : muted(L('Pastdagi menyudan tanlang.', 'Выберите в меню ниже.')),
    ].join('\n'),

  help: (
    linked: boolean,
    opts: {
      companyName?: string | null;
      ordering: boolean;
      contact?: ContactBits;
      ai?: boolean;
    },
  ) => {
    const phone = opts.contact?.phone?.trim();
    return [
      title('📖', L('Yordam', 'Помощь')),
      '',
      ...(opts.ai ? [aiHintLine(), ''] : []),
      ...(linked
        ? [card(menuGuide(opts.ordering))]
        : [
            card([
              esc(
                L(
                  '1. Telefon raqamingizni ulashing yoki yozing',
                  '1. Поделитесь номером или напишите его',
                ),
              ),
              esc(
                L(
                  '2. Buyurtmalaringiz va hisobingiz shu yerda chiqadi',
                  '2. Здесь появятся ваши заказы и счёт',
                ),
              ),
            ]),
            muted(
              L(
                'Narxlar va aloqa ulashmasdan ham ochiladi.',
                'Цены и контакты доступны и без номера.',
              ),
            ),
          ]),
      '',
      phone
        ? L(
            `Savol bo‘lsa: <b>${esc(phone)}</b>`,
            `Вопросы: <b>${esc(phone)}</b>`,
          )
        : muted(
            L(
              'Savol bo‘lsa — korxonaga murojaat qiling.',
              'Вопросы — обратитесь в компанию.',
            ),
          ),
      muted(L('Tilni almashtirish — pastda.', 'Сменить язык — ниже.')),
    ].join('\n');
  },

  ordersEmpty: () =>
    [
      title('📦', L('Buyurtmalarim', 'Мои заказы')),
      L('Hozircha buyurtma yo‘q.', 'Заказов пока нет.'),
      muted(
        L(
          'Buyurtma ochilganda holatini shu yerdan kuzatasiz.',
          'Когда заказ откроется, статус будет здесь.',
        ),
      ),
    ].join('\n'),

  ordersList: (lines: string[]) =>
    [
      title('📦', L('Buyurtmalarim', 'Мои заказы')),
      '',
      card(lines),
      muted(
        L('Batafsil — pastdagi tugmani bosing.', 'Подробнее — кнопки ниже.'),
      ),
    ].join('\n'),

  orderNotFound: (num: number) =>
    [
      title('🔍', L('Topilmadi', 'Не найдено')),
      L(
        `<b>#${num}</b> buyurtma topilmadi.`,
        `Заказ <b>#${num}</b> не найден.`,
      ),
    ].join('\n'),

  needLink: () =>
    [
      title('📱', L('Raqamingizni ulashing', 'Поделитесь номером')),
      L(
        'Bu bo‘lim uchun telefon raqamingiz kerak — pastdagi tugmani bosing.',
        'Для этого раздела нужен ваш номер — нажмите кнопку ниже.',
      ),
    ].join('\n'),

  locationSaved: () =>
    [
      title('✅', L('Manzil saqlandi', 'Адрес сохранён')),
      muted(
        L(
          'Keyingi buyurtmada uni bir bosishda tanlaysiz.',
          'В следующем заказе выберете его одним нажатием.',
        ),
      ),
    ].join('\n'),

  phoneInvalid: () =>
    [
      title('📱', L('Raqam aniqlanmadi', 'Номер не распознан')),
      L(
        'Shu ko‘rinishda yozing: <code>+998 90 123 45 67</code>',
        'Напишите в формате: <code>+998 90 123 45 67</code>',
      ),
      muted(
        L(
          'Yoki pastdagi «Raqamni ulashish» tugmasini bosing.',
          'Или нажмите «Отправить номер» ниже.',
        ),
      ),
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
      title('👋', L('Siz hali mijozimiz emassiz', 'Вы ещё не наш клиент')),
      L(
        `<code>${esc(phone)}</code> raqami bazada yo‘q.`,
        `Номера <code>${esc(phone)}</code> нет в базе.`,
      ),
      '',
      opts?.ordering
        ? L(
            'Birinchi buyurtmani shu yerdan bering — «Buyurtma berish» tugmasi.',
            'Оформите первый заказ прямо здесь — кнопка «Оформить заказ».',
          )
        : muted(
            L(
              'Birinchi buyurtmada operator sizni ro‘yxatga oladi — keyin shu raqam bilan bog‘lanasiz.',
              'При первом заказе оператор внесёт вас в базу — затем подключитесь по этому номеру.',
            ),
          ),
    ].join('\n'),

  accountTaken: () =>
    [
      title('⚠️', L('Akkaunt band', 'Аккаунт занят')),
      L(
        'Bu Telegram akkaunt boshqa mijozga bog‘langan. Korxonaga murojaat qiling.',
        'Этот Telegram-аккаунт привязан к другому клиенту. Обратитесь в компанию.',
      ),
    ].join('\n'),

  cancelled: () =>
    [
      title('↩️', L('Bekor qilindi', 'Отменено')),
      muted(L('Menyudan davom eting.', 'Продолжайте из меню.')),
    ].join('\n'),

  unknown: () =>
    [
      title('🤔', L('Tushunmadim', 'Не понял')),
      L(
        'Pastdagi menyudan tanlang yoki /yordam yuboring.',
        'Выберите в меню ниже или отправьте /help.',
      ),
    ].join('\n'),

  // ─── AI javobi (`customer-bot-ai.reply.ts`) ───
  /** Taxminiy narx kartasi: hisob server qilgan, yakuniy emasligi aytiladi. */
  aiEstimate: (serviceName: string, calc: string) =>
    card([
      fact(L('Taxminiy narx', 'Примерная цена'), serviceName),
      esc(calc),
      muted(
        L(
          'Yakuniy summa buyum o‘lchangandan keyin aniqlanadi.',
          'Итоговая сумма — после замера изделия.',
        ),
      ),
    ]),
  /** Odam kerak bo'lgan savol — aloqa tugmasi bilan. */
  aiOperatorHint: () =>
    muted(
      L(
        'Bu savolni operator aniqlab beradi — pastdagi «Aloqa» orqali bog‘laning.',
        'Этот вопрос уточнит оператор — свяжитесь через «Контакты» ниже.',
      ),
    ),
  /** Kunlik chegara tugadi — AI'siz, menyuga yo'naltiradi. */
  aiLimit: () =>
    [
      title('🙏', L('Bugun savollar ko‘p bo‘ldi', 'Сегодня было много вопросов')),
      L(
        'Pastdagi menyudan tanlang yoki «Aloqa» orqali operatorga murojaat qiling.',
        'Выберите в меню ниже или свяжитесь с оператором через «Контакты».',
      ),
    ].join('\n'),
  aiMyAccountBtn: () => `💳 ${L('Hisobim', 'Мой счёт')}`,

  // ─── Til ───
  languagePick: () =>
    [title('🌐', 'Til · Язык'), 'Tilni tanlang · Выберите язык'].join('\n'),

  languageSet: () => L('✅ Til: o‘zbekcha', '✅ Язык: русский'),

  // ─── Portfolio ───
  /** Albom ostidagi xabar: nechta ish va hammasini ko'rish yo'li. */
  worksFooter: (shown: number, total: number) =>
    [
      title('🖼', L('Ishlarimiz', 'Наши работы')),
      total > shown
        ? L(
            `So‘nggi ${shown} ta ish. Hammasi (${total} ta) — pastdagi tugmada.`,
            `Последние ${shown} работ. Все (${total}) — по кнопке ниже.`,
          )
        : L('Chapda — oldin, o‘ngda — keyin.', 'Слева — до, справа — после.'),
    ].join('\n'),
  worksAllBtn: () => L('Hammasini ko‘rish', 'Смотреть все'),
  worksEmpty: () =>
    L('Hozircha ishlar joylanmagan.', 'Работы пока не добавлены.'),

  // ─── Buyurtma so'rovi ───
  orderingDisabled: (phone: string | null) =>
    [
      title('🧺', L('Buyurtma berish', 'Оформить заказ')),
      L(
        'Buyurtmani telefon orqali qabul qilamiz.',
        'Заказы принимаем по телефону.',
      ),
      ...(phone ? ['', fact(L('Telefon', 'Телефон'), phone)] : []),
    ].join('\n'),

  /** Joy xizmat hududidan tashqarida — korxona bunday so'rovni olmaydi. */
  orderOutsideArea: (phone: string | null) =>
    [
      title('📍', L('Xizmat hududidan tashqarida', 'Вне зоны обслуживания')),
      L(
        'Afsuski, yuborgan joyingizga hozircha xizmat ko‘rsatmaymiz.',
        'К сожалению, по отправленному адресу мы пока не работаем.',
      ),
      ...(phone
        ? [
            '',
            L('Savolingiz bo‘lsa, qo‘ng‘iroq qiling:', 'Если есть вопросы — позвоните:'),
            fact(L('Telefon', 'Телефон'), phone),
          ]
        : []),
    ].join('\n'),

  orderAskContact: () =>
    [
      title('🧺', L('Buyurtma berish', 'Оформить заказ')),
      L(
        'Operator siz bilan bog‘lanishi uchun raqamingizni pastdagi tugma bilan ulashing.',
        'Чтобы оператор связался с вами, поделитесь номером кнопкой ниже.',
      ),
    ].join('\n'),

  orderContactNotOwn: () =>
    [
      title('📱', L('O‘z raqamingiz kerak', 'Нужен ваш номер')),
      L(
        'Raqamni yozmang — pastdagi «Raqamni ulashish» tugmasini bosing. Shunda raqam sizniki ekani tasdiqlanadi.',
        'Не вводите номер вручную — нажмите «Отправить номер» ниже. Так номер подтвердится.',
      ),
    ].join('\n'),

  orderAskName: (suggestion: string | null) =>
    [
      title('👤', L('Ismingiz', 'Ваше имя')),
      L(
        'Sizga qanday murojaat qilaylik? Ismingizni yozing.',
        'Как к вам обращаться? Напишите имя.',
      ),
      ...(suggestion
        ? [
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
      title('⏳', L('So‘rovingiz navbatda', 'Ваша заявка в очереди')),
      L(
        `${at} da yuborgan so‘rovingizni operator ko‘radi va tez orada qo‘ng‘iroq qiladi.`,
        `Заявку от ${at} оператор увидит и скоро позвонит.`,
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
      card([
        `<b>${esc(L('Sexda', 'В цехе'))}</b> — ${esc(L('olib ketamiz, yuvib qaytaramiz', 'заберём и вернём чистым'))}`,
        `<b>${esc(L('Joyida', 'На месте'))}</b> — ${esc(L('usta manzilingizga keladi', 'мастер приедет к вам'))}`,
      ]),
    ].join('\n'),

  modeWorkshop: () => L('🏭 Sexda', '🏭 В цехе'),
  modeOnSite: () => L('🏠 Joyida', '🏠 На месте'),

  orderAskServices: (selected: number) =>
    [
      title('🧾', L('Nimani yuvamiz?', 'Что стираем?')),
      L(
        'Belgilang va «Davom etish» ni bosing.',
        'Отметьте и нажмите «Далее».',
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

  continueBtn: () => L('Davom etish →', 'Далее →'),

  orderAskLocation: (hasSaved: boolean) =>
    [
      title('📍', L('Manzil', 'Адрес')),
      L(
        'Joylashuvni yuboring yoki manzilni yozing.',
        'Отправьте геолокацию или напишите адрес.',
      ),
      muted(
        L(
          'Matn yozsangiz — xaritadan mos nuqtani tanlashingiz so‘raladi.',
          'Если напишете текст — предложим точку на карте.',
        ),
      ),
      ...(hasSaved
        ? [
            muted(
              L(
                'Saqlangan manzilingizni bir bosishda tanlashingiz mumkin.',
                'Сохранённый адрес можно выбрать одним нажатием.',
              ),
            ),
          ]
        : []),
    ].join('\n'),

  orderAskGeocodePick: (query: string) =>
    [
      title('🗺', L('Xaritada qayer?', 'Где на карте?')),
      L(
        'Quyidagilardan birini tanlang — haydovchi shu nuqtaga boradi.',
        'Выберите один вариант — водитель поедет к этой точке.',
      ),
      fact(L('Yozganingiz', 'Вы написали'), query),
    ].join('\n'),

  orderGeocodeSkipBtn: () =>
    L('Faqat matn (xarita keyin)', 'Только текст (карта позже)'),

  orderGeocodeNotFound: () =>
    muted(
      L(
        'Xaritadan aniq nuqta topilmadi — manzil matn sifatida saqlandi, operator aniqlaydi.',
        'Точную точку на карте не нашли — адрес сохранён текстом, оператор уточнит.',
      ),
    ),

  /**
   * «Qachon?» — NIMA vaqti so'ralayotgani aniq aytiladi. Ilgari «Qachon
   * qulay?» deyilardi va mijoz ham, operator ham nimaning vaqti ekanini
   * tushunmasdi (foydalanuvchi ko'rsatgan): sexda — gilamni olib ketish,
   * joyida — usta kelishi.
   */
  orderAskWhen: (mode: 'workshop' | 'on_site' | null) =>
    [
      title(
        '🕘',
        mode === 'on_site'
          ? L('Usta qachon kelsin?', 'Когда приехать мастеру?')
          : mode === 'workshop'
            ? L('Gilamni qachon olib ketaylik?', 'Когда забрать ковёр?')
            : L('Qachon kelaylik?', 'Когда приехать?'),
      ),
      muted(
        L(
          'Aniq soatni operator qo‘ng‘iroqda siz bilan kelishadi.',
          'Точный час оператор согласует с вами по телефону.',
        ),
      ),
    ].join('\n'),

  /** So'rov xulosasidagi yorliq — savol bilan bir xil ma'noda. */
  whenLabel: (mode: 'workshop' | 'on_site' | null) =>
    mode === 'on_site'
      ? L('Usta kelishi', 'Приезд мастера')
      : mode === 'workshop'
        ? L('Olib ketish', 'Забрать')
        : L('Vaqt', 'Время'),

  whenToday: () => L('Bugun', 'Сегодня'),
  whenTomorrow: () => L('Ertaga', 'Завтра'),
  whenAgree: () => L('Qo‘ng‘iroqda kelishamiz', 'Обсудим по телефону'),

  orderAskComment: () =>
    [
      title('✍️', L('Izoh', 'Комментарий')),
      L(
        'Qo‘shimcha ma’lumot yozing yoki o‘tkazib yuboring.',
        'Добавьте детали или пропустите.',
      ),
      muted(L('Masalan: 2 ta gilam, 3×4 m', 'Например: 2 ковра, 3×4 м')),
    ].join('\n'),

  orderSummary: (s: {
    name: string;
    phone: string;
    mode: string | null;
    services: string[];
    location: string | null;
    when: string;
    whenLabel: string;
    comment: string | null;
  }) =>
    [
      title('📝', L('So‘rovni tekshiring', 'Проверьте заявку')),
      '',
      card([
        fact(L('Ism', 'Имя'), s.name),
        fact(L('Telefon', 'Телефон'), s.phone),
        s.mode ? fact(L('Yuvish', 'Стирка'), s.mode) : '',
        fact(
          L('Xizmatlar', 'Услуги'),
          s.services.length
            ? s.services.join(', ')
            : L('operator aniqlaydi', 'уточнит оператор'),
        ),
        fact(
          L('Manzil', 'Адрес'),
          s.location ?? L('operator so‘raydi', 'уточнит оператор'),
        ),
        fact(s.whenLabel, s.when),
        s.comment ? fact(L('Izoh', 'Комментарий'), s.comment) : '',
      ]),
      muted(
        L(
          'Hammasi to‘g‘ri bo‘lsa — «Yuborish».',
          'Если всё верно — «Отправить».',
        ),
      ),
    ].join('\n'),

  sendBtn: () => L('✅ Yuborish', '✅ Отправить'),
  cancelBtn: () => L('Bekor qilish', 'Отмена'),

  orderSent: (opts: {
    openNow: boolean | null;
    hours: CustomerBotHours | null;
  }) =>
    [
      title('✅', L('So‘rovingiz qabul qilindi', 'Заявка принята')),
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
          'So‘rov «Buyurtmalarim» da turadi — u yerdan bekor qilish ham mumkin.',
          'Заявка в «Мои заказы» — там же её можно отменить.',
        ),
      ),
    ].join('\n'),

  flowExpired: () =>
    [
      title('⏱', L('Vaqt tugadi', 'Время истекло')),
      L('Qaytadan boshlang.', 'Начните заново.'),
    ].join('\n'),

  // ─── Yuborilgan so'rov ───
  myRequest: (sentAt: string) =>
    [
      title('⏳', L('Yuborgan so‘rovingiz', 'Ваша заявка')),
      card([
        fact(L('Yuborilgan', 'Отправлена'), sentAt),
        fact(
          L('Holat', 'Статус'),
          L('operator qo‘ng‘irog‘ini kuting', 'ждите звонка оператора'),
        ),
      ]),
      muted(
        L(
          'Vaqt va narx kelishilgach, buyurtma shu yerda chiqadi.',
          'После согласования заказ появится здесь.',
        ),
      ),
    ].join('\n'),

  cancelRequestBtn: () => L('So‘rovni bekor qilish', 'Отменить заявку'),

  requestCancelled: () =>
    [
      title('↩️', L('So‘rov bekor qilindi', 'Заявка отменена')),
      muted(
        L(
          'Kerak bo‘lsa, «Buyurtma berish» orqali yangisini yuboring.',
          'При необходимости отправьте новую через «Оформить заказ».',
        ),
      ),
    ].join('\n'),

  requestNotFound: () =>
    L(
      'So‘rov topilmadi — u allaqachon ko‘rib chiqilgan bo‘lishi mumkin.',
      'Заявка не найдена — возможно, её уже обработали.',
    ),

  // ─── Baho ───
  ratePrompt: () =>
    L('⭐ <b>Xizmatimizni baholang</b>', '⭐ <b>Оцените наш сервис</b>'),

  rateThanks: () =>
    [
      title('💚', L('Rahmat!', 'Спасибо!')),
      L('Bahoingiz biz uchun muhim.', 'Ваша оценка очень важна для нас.'),
    ].join('\n'),

  /** Yuqori bahodan keyin — izoh IXTIYORIY (maqtov, taklif). */
  rateCommentBtn: () => L('✍️ Izoh qoldirish', '✍️ Оставить отзыв'),

  rateAskOptionalComment: () =>
    [
      title('✍️', L('Fikringiz', 'Ваш отзыв')),
      L(
        'Nima yoqdi yoki nimani yaxshilashimiz mumkin? Yozib qoldiring.',
        'Что понравилось или что можно улучшить? Напишите нам.',
      ),
    ].join('\n'),

  rateAskComment: () =>
    [
      title('😔', L('Uzr so‘raymiz', 'Нам очень жаль')),
      L(
        'Nima yoqmadi? Yozib qoldiring — rahbariyat albatta ko‘rib chiqadi.',
        'Что не понравилось? Напишите — руководство обязательно разберётся.',
      ),
    ].join('\n'),

  rateCommentThanks: () =>
    [
      title('🙏', L('Rahmat', 'Спасибо')),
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

  /**
   * `orderRemaining` faqat havola qoldiqdan KAM bo'lsa beriladi: xodim
   * mijoz bilan qismini Click'da kelishgan (qolgani naqd) — mijoz nega
   * butun summa emasligini ko'rsin.
   */
  payLink: (amount: string, orderRemaining?: string | null) =>
    [
      title('💳', L('To‘lov', 'Оплата')),
      '',
      card([
        fact(L('Summa', 'Сумма'), amount),
        orderRemaining
          ? fact(L('Buyurtma qoldig‘i', 'Остаток по заказу'), orderRemaining)
          : '',
      ]),
      muted(
        orderRemaining
          ? L(
              'Bu summani xodim siz bilan kelishgan. Hammasini bir to‘lovda to‘lamoqchi bo‘lsangiz — pastdagi ikkinchi tugma.',
              'Эту сумму согласовал с вами сотрудник. Чтобы оплатить всё сразу — вторая кнопка ниже.',
            )
          : L(
              'Pastdagi tugma Click sahifasini ochadi. To‘lov tushgach hisobingiz o‘zi yangilanadi.',
              'Кнопка ниже откроет Click. После оплаты счёт обновится сам.',
            ),
      ),
    ].join('\n'),

  payOpen: () => L('💳 Click’da to‘lash', '💳 Оплатить в Click'),

  /** Xodim kelishgan qism — «💳 20 000 so'm to'lash». */
  payPartBtn: (amount: string) =>
    L(`💳 ${amount} to‘lash`, `💳 Оплатить ${amount}`),

  /** Butun qoldiq bitta to'lovda — xodimning qismli havolasi almashtiriladi. */
  payAllBtn: (amount: string) =>
    L(`Hammasini to‘lash · ${amount}`, `Оплатить всё · ${amount}`),

  /**
   * Xodim (haydovchi) Click havolasini botga yubordi. Tugma havolaning
   * O'ZINI emas, buyurtmani olib yuradi: summa o'zgarsa yoki havola bekor
   * qilinsa ham bosilganda AMALDAGI havola beriladi.
   */
  payRequest: (opts: {
    orderNumber: number;
    amount: string;
    advance: boolean;
    from: string | null;
  }) =>
    [
      title(
        '💳',
        opts.advance
          ? L('Avans to‘lovi', 'Предоплата')
          : L('To‘lov so‘rovi', 'Запрос на оплату'),
      ),
      '',
      card([
        fact(L('Buyurtma', 'Заказ'), `#${opts.orderNumber}`),
        fact(L('Summa', 'Сумма'), opts.amount),
        opts.from ? fact(L('So‘radi', 'Запросил'), opts.from) : '',
      ]),
      muted(
        L(
          'Pastdagi tugma Click to‘lov sahifasini ochadi.',
          'Кнопка ниже откроет страницу оплаты Click.',
        ),
      ),
    ].join('\n'),

  payRequestBtn: () => L('💳 To‘lash', '💳 Оплатить'),

  /** Bosilganda amaldagi havola yo'q: to'langan yoki bekor/muddati o'tgan. */
  payRequestGone: (paid: boolean) =>
    paid
      ? [
          title('✅', L('To‘langan', 'Оплачено')),
          L(
            'Bu buyurtma bo‘yicha to‘lov allaqachon qabul qilingan.',
            'Оплата по этому заказу уже получена.',
          ),
        ].join('\n')
      : [
          title('⏱', L('So‘rov amalda emas', 'Запрос неактуален')),
          L(
            'Bu to‘lov so‘rovi bekor qilingan yoki muddati o‘tgan. Kerak bo‘lsa, xodim yangisini yuboradi.',
            'Запрос отменён или истёк. При необходимости сотрудник пришлёт новый.',
          ),
        ].join('\n'),

  /** Mijoz to'lovni Click'da AYNAN HOZIR tasdiqlayapti — yangi havola yo'q. */
  payInProgress: (amount: string) =>
    [
      title('⏳', L('To‘lov jarayonda', 'Оплата в процессе')),
      '',
      card([fact(L('Summa', 'Сумма'), amount)]),
      muted(
        L(
          'Click’da to‘lov tasdiqlanmoqda. Tugagach hisobingiz o‘zi yangilanadi.',
          'Оплата подтверждается в Click. После завершения счёт обновится сам.',
        ),
      ),
    ].join('\n'),

  payUnavailable: () =>
    [
      title('💳', L('To‘lov', 'Оплата')),
      L('Hozircha to‘lanadigan summa yo‘q.', 'Сейчас нечего оплачивать.'),
    ].join('\n'),
};

/** `rcm:<orderId>` — yuqori bahodan keyin ixtiyoriy izoh. */
export const RATE_COMMENT_CALLBACK_PREFIX = 'rcm:';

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
