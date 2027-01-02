/**
 * Mijoz botining BARCHA matni va tugmalari — ikki tilda (`L(uz, ru)`).
 *
 * Xodim matni `telegram-copy.ts` da qoladi (o'zbekcha). Bu yerda faqat
 * mijoz ko'radigan narsa: aralashtirilsa yangi mijoz matni o'zbekcha
 * qolib ketardi va ruscha tanlagan odam yarim tarjima ko'rardi.
 */
import type { OnlinePayProvider } from '../../common/payments/online-provider';
import type { CustomerBotHours } from '../../common/settings/customer-bot';
import {
  clockText,
  type RatingReason,
} from '../../common/settings/customer-bot';
import {
  closedReasonText,
  operatorCallText,
  pickupLimitText,
  weekdayName,
  type CustomerSchedule,
} from '../../common/settings/customer-schedule';
import {
  CUSTOMER_CANCEL_REASONS,
  type CustomerCancelReason,
} from '../../entities/customer-order-request.entity';
import { prettyPhone } from '../../common/settings/contact-links';
import type { PromotionRejection } from '../promotions/promotion-rules';
import { formatSom } from './telegram-order-format';
import { card, esc, fact, head, muted } from './telegram-copy';
import { getBotLocale, L, getAppLocale } from './telegram-locale';
import { orderWaysText } from './button-hints';
import { kabinetOn, kabinetText, type KabinetPlace } from './kabinet-links';
import type { TgMediaKind, VoiceMiss } from './telegram-media';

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
  LANGUAGE: {
    emoji: '🌐',
    uz: 'Til / Язык',
    ru: 'Til / Язык',
    aliases: ['Til · Язык'],
  },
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
}): Record<string, unknown> {
  // Kabinet bor — pastki menyu yo'q (`kabinet-links.ts`); eski mijozda
  // qolgan klaviatura ham shu bilan yig'iladi.
  if (kabinetOn()) return { remove_keyboard: true };
  const rows: ReplyButton[][] = [];
  if (opts.ordering) rows.push([{ text: cbtn('ORDER'), style: 'success' }]);
  rows.push([{ text: cbtn('MY_ORDERS') }, { text: cbtn('ACCOUNT') }]);
  // «Ishlarimiz» menyuda EMAS — «Narxlar» xabari ostida (`opts.works`
  // eski chaqiruvlar uchun qoladi). 8 tugma ekranning yarmini egallardi,
  // portfolio bor-yo'qligiga qarab menyu shakli ham o'zgarardi.
  rows.push(
    [{ text: cbtn('PRICES') }, { text: cbtn('CONTACT') }],
    [
      { text: cbtn('LOCATION'), request_location: true },
      { text: cbtn('HELP') },
    ],
  );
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
}): Record<string, unknown> {
  if (kabinetOn()) return { remove_keyboard: true };
  const rows: ReplyButton[][] = [];
  if (opts.ordering) rows.push([{ text: cbtn('ORDER'), style: 'success' }]);
  rows.push([{ text: cbtn('SHARE_CONTACT'), request_contact: true }]);
  // «Ishlarimiz» — «Narxlar» xabari ostida (bog'langan menyu bilan bir xil).
  rows.push(
    [{ text: cbtn('PRICES') }, { text: cbtn('CONTACT') }],
    [{ text: cbtn('LANGUAGE') }],
  );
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
    { command: 'til', description: 'Tilni almashtirish / Язык' },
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
    { command: 'til', description: 'Сменить язык / Til' },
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

/** «Manzillarim» dagi manzil nomi — Kabinet bilan bir xil (Uy, Ishxona, o'z nomi). */
export function savedAddressTitle(a: {
  label: string;
  name: string | null;
}): string {
  if (a.label === 'home') return L('Uy', 'Дом');
  if (a.label === 'work') return L('Ishxona', 'Работа');
  return a.name?.trim() || L('Manzil', 'Адрес');
}

/**
 * Buyurtmadagi manzil tugmalari — «Manzillarim» dan. Nom takrorlansa
 * (ikkita «Manzil») manzil boshi qo'shiladi: tugma matni bo'yicha tanlanadi.
 */
export function savedAddressButtons(
  list: { id: string; label: string; name: string | null; address: string }[],
): { id: string; text: string }[] {
  const icon = (l: string) =>
    l === 'home' ? '🏠' : l === 'work' ? '💼' : '📍';
  const titles = list.map((a) => savedAddressTitle(a));
  return list.map((a, i) => {
    const dup = titles.filter((t) => t === titles[i]).length > 1;
    const text = dup ? `${titles[i]}: ${a.address.slice(0, 24)}` : titles[i];
    return { id: a.id, text: `${icon(a.label)} ${text}`.slice(0, 60) };
  });
}

export function orderLocationKeyboard(
  hasSaved: boolean,
  saved: { text: string }[] = [],
) {
  const rows: ReplyButton[][] = [];
  for (let i = 0; i < saved.length; i += 2) {
    rows.push(saved.slice(i, i + 2).map((b) => ({ text: b.text })));
  }
  rows.push([{ text: cbtn('SEND_LOCATION'), request_location: true }]);
  if (hasSaved && !saved.length) rows.push([{ text: cbtn('SAVED_LOCATION') }]);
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

/** «Du–Sha 09:00–18:00»; uzilgan kunlar vergul bilan («Du, Chor, Ju»). */
const WEEKDAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function hoursText(hours: CustomerBotHours): string {
  const names =
    getAppLocale() === 'en' ? WEEKDAYS_EN : WEEKDAYS[getBotLocale()];
  const days = [...hours.days].sort((a, b) => a - b);
  const contiguous = days.every((d, i) => i === 0 || d === days[i - 1] + 1);
  const dayPart =
    days.length === 7
      ? L('Har kuni', 'Ежедневно', 'Every day')
      : contiguous && days.length > 2
        ? `${names[days[0] - 1]}–${names[days[days.length - 1] - 1]}`
        : days.map((d) => names[d - 1]).join(', ');
  return `${dayPart} ${clockText(hours.open)}–${clockText(hours.close)}`;
}

/**
 * Yopiq paytda: «Bugun yakshanba — dam olish kuni. Operator dushanba,
 * 24-noyabr, 09:00 dan keyin qo'ng'iroq qiladi.» Sabab va keyingi
 * ochilish `customerSchedule` dan — AI javobi bilan bir qoida.
 */
export function operatorLaterText(schedule: CustomerSchedule): string {
  const locale = getBotLocale();
  const reason = closedReasonText(schedule, locale);
  const call = schedule.next
    ? operatorCallText(schedule.next, locale)
    : L(
        'Operator ish vaqtida qo‘ng‘iroq qiladi.',
        'Оператор позвонит в рабочее время.',
      );
  return reason ? `${esc(reason)}. ${esc(call)}` : esc(call);
}

/**
 * Vaqt tanlash qadamidagi izoh — «Bugun» yoki «Ertaga» taklif
 * qilinmaganda nega va eng erta qachon (sex kalendari bo'yicha).
 */
function closedWhenLine(schedule: CustomerSchedule): string {
  const text = pickupLimitText(schedule, getBotLocale());
  return text ? esc(text) : '';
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
      ? [`${cbtn('ORDER')} — ${esc(L('yuvishga so‘rov', 'заявка на стирку'))}`]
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
  if (kabinetOn())
    return L('Savolingizni shu yerga yozing.', 'Напишите ваш вопрос сюда.');
  return L(
    'Savolingizni shu yerga yozing yoki pastdagi menyudan tanlang.',
    'Напишите вопрос сюда или выберите в меню ниже.',
  );
}

/**
 * Salom: buyurtmaning IKKI yo'li (egasi, 2026-12-26). Ilgari faqat «savolingizni
 * yozing» deyilardi — chatning o'zida buyurtma berish mumkinligini mijoz bilmasdi.
 */
function orderWaysIntro(): string {
  return [
    L(
      'Buyurtmani ikki xil yo‘l bilan berasiz:',
      'Заказать можно двумя способами:',
    ),
    L(
      '1. Shu yerga yozing: nima yuvdirasiz va manzilingiz. Qolganini biz rasmiylashtiramiz.',
      '1. Напишите сюда, что почистить и адрес. Остальное оформим мы.',
    ),
    L(
      '2. Yoki «Buyurtma berish» tugmasini bosib, o‘zingiz to‘ldiring.',
      '2. Или нажмите «Оформить заказ» и заполните сами.',
    ),
    '',
    L(
      'Narx yoki boshqa savolingiz bo‘lsa, shu yerga yozavering.',
      'Вопросы о цене и любые другие тоже пишите сюда.',
    ),
  ].join('\n');
}

/** Menyu qayerda: Kabinet bo'lsa — yozish maydoni yonida, aks holda pastda. */
function menuHintLine(): string {
  return muted(
    kabinetOn()
      ? L(
          'Buyurtma, narxlar va hisob — yozish maydoni yonidagi «Kabinet» tugmasida.',
          'Заказ, цены и счёт — в кнопке «Kabinet» рядом с полем ввода.',
        )
      : L('Pastdagi menyudan tanlang.', 'Выберите в меню ниже.'),
  );
}

/** Misollar — faqat «Yordam» da (salomlashuvda uzun ko'rsatma bo'lib qolardi). */
function aiExamplesLine(): string {
  return muted(
    L(
      'Masalan: «3×4 gilam qancha?», «Gilamim qachon tayyor?», «Ertaga gilamlarimni olib keting».',
      'Например: «Сколько стоит ковёр 3×4?», «Когда будет готов мой ковёр?», «Заберите завтра мои ковры».',
    ),
  );
}

// ─── Matnlar ───────────────────────────────────────────────────────────

/**
 * AI javob bera olmadi (chegara, oylik hisob, model band). Savol operatorga
 * HAQIQATAN ketgan (`handOff`), lekin mijozga «keyinroq yozing» deyilardi —
 * u ketib qolardi. Buyurtma esa AI siz ham beriladi.
 */
function aiPassedOn(order: boolean): string {
  return [
    head(L('Savolingiz operatorga yuborildi', 'Ваш вопрос передан оператору')),
    L('Javobini shu yerga yozadi.', 'Он ответит здесь.'),
    order
      ? L(
          'Kutmasdan buyurtma berish uchun pastdagi «Buyurtma berish» tugmasini bosing.',
          'Чтобы оформить заказ не дожидаясь, нажмите «Оформить заказ» ниже.',
        )
      : '',
    muted(
      L(
        'Shoshilinch bo‘lsa, telefon va manzilimiz: /aloqa',
        'Если срочно, телефон и адрес: /aloqa',
      ),
    ),
  ]
    .filter(Boolean)
    .join('\n');
}

export const CUSTOMER_COPY = {
  /**
   * `/start`, Kabinet bor korxonada: qisqa salom, ostida ikki tugma. Buyum
   * nomlari KATALOGDAN — yo'q xizmat va'da qilinmasin.
   */
  welcomeKabinet: (
    brandName: string,
    opts: {
      items: string[];
      ordering: boolean;
      intro?: string | null;
      ai?: boolean;
      fullName?: string | null;
    },
  ) => {
    const name = opts.fullName?.trim();
    const some = opts.items.slice(0, 4).map((x) => x.toLowerCase());
    const more = opts.items.length > some.length;
    const about = !some.length
      ? L(
          `${brandName} — mijozlar uchun bot.`,
          `${brandName} — бот для клиентов.`,
        )
      : L(
          `${brandName} ${some.join(', ')}${more ? ' va boshqa buyumlarni' : 'ni'} yuvadi.`,
          `${brandName} принимает в чистку: ${some.join(', ')}${more ? ' и другое' : ''}.`,
        );
    return [
      head(
        name
          ? L(`Assalomu alaykum, ${name}!`, `Здравствуйте, ${name}!`)
          : L('Assalomu alaykum!', 'Здравствуйте!'),
      ),
      '',
      esc(opts.intro?.trim() || about),
      '',
      opts.ai
        ? opts.ordering
          ? orderWaysIntro()
          : aiHintLine()
        : opts.ordering
          ? L(
              'Buyurtma berish uchun pastdagi tugmani bosing.',
              'Чтобы оформить заказ, нажмите кнопку ниже.',
            )
          : L('Narxlarni pastdagi tugmada ko‘rasiz.', 'Цены — по кнопке ниже.'),
    ].join('\n');
  },

  /** Eski pastki tugma bosildi — u shu xabar bilan yig'iladi. */
  menuMoved: () =>
    [
      head(L('Menyu Kabinetga ko‘chdi', 'Меню теперь в Кабинете')),
      L(
        'Uni yozish maydoni yonidagi «Kabinet» tugmasi ochadi.',
        'Его открывает кнопка «Kabinet» рядом с полем ввода.',
      ),
    ].join('\n'),

  /** Bo'lim Kabinetda ochiladi — ostida tugmasi. */
  opensInKabinet: (place: KabinetPlace, chatOrder = false) =>
    ({
      order: chatOrder
        ? orderWaysText(kabinetText('order'), false)
        : L(
            'Buyurtmani Kabinetda berasiz: buyum, manzil va vaqtni tanlaysiz.',
            'Заказ оформляется в Кабинете: вещи, адрес и время.',
          ),
      orders: L(
        'Buyurtmalaringiz holati va summasi Kabinetda.',
        'Статус и сумма заказов — в Кабинете.',
      ),
      account: L(
        'Qarzingiz va to‘lovlaringiz Kabinetda.',
        'Долг и оплаты — в Кабинете.',
      ),
      prices: L('Hamma narxlar Kabinetda.', 'Все цены — в Кабинете.'),
      bonus: L('Bonusingiz Kabinetda.', 'Ваши бонусы — в Кабинете.'),
    })[place],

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
      head(L('Assalomu alaykum!', 'Здравствуйте!')),
      esc(
        opts.intro?.trim() ||
          L(
            `${brandName} — mijozlar uchun bot.`,
            `${brandName} — бот для клиентов.`,
          ),
      ),
      '',
      // Yangi odam uchun asosiysi — BUYURTMA. Ilgari birinchi gap «buyurtma
      // va hisobingizni ko'rish uchun raqam ulashing» edi: yangi odamda
      // na buyurtma, na hisob bor.
      ...(opts.ordering
        ? [
            L(
              `Buyurtma berish uchun pastdagi «${cbtn('ORDER')}» tugmasini bosing — operator qo‘ng‘iroq qilib vaqtni kelishadi.`,
              `Чтобы оформить заказ, нажмите «${cbtn('ORDER')}» ниже — оператор перезвонит и согласует время.`,
            ),
            muted(
              L(
                'Avval buyurtma bergan bo‘lsangiz — raqamingizni ulashing, buyurtmalaringiz shu yerda chiqadi.',
                'Если вы уже заказывали у нас — поделитесь номером, ваши заказы появятся здесь.',
              ),
            ),
          ]
        : [
            L(
              'Buyurtmalaringizni shu yerda ko‘rish uchun telefon raqamingizni ulashing.',
              'Чтобы видеть здесь свои заказы, поделитесь номером телефона.',
            ),
            muted(
              L(
                'Raqamsiz ham narxlar va aloqani ko‘rish mumkin.',
                'Без номера доступны цены и контакты.',
              ),
            ),
          ]),
      ...(opts.ai ? ['', aiHintLine()] : []),
    ].join('\n'),

  linked: (
    fullName: string,
    companyName: string,
    ordering: boolean,
    ai?: boolean,
    /** Hali buyurtmasi yo'q odam — «buyurtmalaringiz shu yerda» yolg'on. */
    fresh = false,
  ) =>
    [
      head(L('Raqamingiz ulandi', 'Номер подключён')),
      fresh
        ? ordering
          ? kabinetOn()
            ? L(
                `${esc(fullName)}, xush kelibsiz! Buyurtma berish uchun yozish maydoni yonidagi «Kabinet» tugmasini bosing.`,
                `${esc(fullName)}, добро пожаловать! Чтобы оформить заказ, нажмите «Kabinet» рядом с полем ввода.`,
              )
            : L(
                `${esc(fullName)}, xush kelibsiz! Buyurtma berish uchun pastdagi «${esc(cbtn('ORDER'))}» tugmasini bosing — operator qo‘ng‘iroq qilib vaqtni kelishadi.`,
                `${esc(fullName)}, добро пожаловать! Чтобы оформить заказ, нажмите «${esc(cbtn('ORDER'))}» ниже — оператор перезвонит и согласует время.`,
              )
          : L(
              `${esc(fullName)}, xush kelibsiz! Buyurtma bersangiz, uning holati shu yerda ko‘rinadi.`,
              `${esc(fullName)}, добро пожаловать! Когда оформите заказ, его статус будет здесь.`,
            )
        : kabinetOn()
          ? L(
              `${esc(fullName)}, endi <b>${esc(companyName)}</b> dagi buyurtmalaringiz va hisobingiz Kabinetda ko‘rinadi.`,
              `${esc(fullName)}, теперь ваши заказы и счёт в <b>${esc(companyName)}</b> видны в Кабинете.`,
            )
          : L(
              `${esc(fullName)}, endi <b>${esc(companyName)}</b> dagi buyurtmalaringiz va hisobingiz shu yerda.`,
              `${esc(fullName)}, теперь ваши заказы и счёт в <b>${esc(companyName)}</b> — здесь.`,
            ),
      // Yangi mijozga yo'riqnoma yuqorida bor — «menyudan tanlang» takror.
      ...(fresh && ordering && !ai
        ? []
        : ['', ai ? aiHintLine() : menuHintLine()]),
    ].join('\n'),

  alreadyLinked: (
    companyName: string,
    _ordering: boolean,
    _contact?: ContactBits,
    intro?: string | null,
    ai?: boolean,
    /** Mijoz ismi — «Siz X mijozisiz» robot gapi o'rniga salom ism bilan. */
    fullName?: string | null,
  ) =>
    [
      head(
        fullName?.trim()
          ? L(
              `Assalomu alaykum, ${fullName.trim()}!`,
              `Здравствуйте, ${fullName.trim()}!`,
            )
          : L('Assalomu alaykum!', 'Здравствуйте!'),
      ),
      // Korxona matni (aksiya, yangilik) — bog'langan mijozga ham.
      esc(
        intro?.trim() ||
          L(
            `${companyName} — mijozlar uchun bot.`,
            `${companyName} — бот для клиентов.`,
          ),
      ),
      '',
      ai ? aiHintLine() : menuHintLine(),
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
      head(L('Yordam', 'Помощь')),
      '',
      ...(opts.ai ? [aiHintLine(), aiExamplesLine(), ''] : []),
      ...(kabinetOn()
        ? [
            card([
              `«Kabinet» — ${esc(L('buyurtma berish, holati, narxlar, qarz va to‘lov', 'заказ, его статус, цены, долг и оплата'))}`,
              `/aloqa — ${esc(L('telefon, manzil, xarita', 'телефон, адрес, карта'))}`,
            ]),
            muted(
              L(
                '«Kabinet» tugmasi — yozish maydoni yonida.',
                'Кнопка «Kabinet» — рядом с полем ввода.',
              ),
            ),
          ]
        : linked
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

  /** Buyurtmasini so'rab raqamini berdi, bu raqamda esa yo'q. */
  ordersNotFound: () =>
    [
      head(L('Bu raqamda buyurtma topilmadi', 'По этому номеру заказов нет')),
      L(
        'Buyurtmani boshqa raqam bilan bergan bo‘lsangiz, o‘sha raqamni shu yerga yozing, operatorimiz topib beradi.',
        'Если заказ оформлен на другой номер, напишите его сюда, оператор найдёт.',
      ),
    ].join('\n'),

  ordersEmpty: () =>
    [
      head(L('Buyurtmalarim', 'Мои заказы')),
      L('Hozircha buyurtma yo‘q.', 'Заказов пока нет.'),
      muted(
        L(
          'Buyurtma bersangiz, uning holatini shu yerdan kuzatasiz.',
          'Когда оформите заказ, его статус будет здесь.',
        ),
      ),
    ].join('\n'),

  /** «Hisobim» — hali buyurtma bermagan odamga qarz haqida gap yo'q. */
  accountFresh: (ordering: boolean) =>
    [
      head(L('Hisobim', 'Мой счёт')),
      L('Siz hali buyurtma bermagansiz.', 'Вы ещё не оформляли заказ.'),
      muted(
        ordering
          ? L(
              'Birinchi buyurtmadan keyin to‘lovlar va qoldiq shu yerda ko‘rinadi.',
              'После первого заказа здесь будут оплаты и остаток.',
            )
          : L(
              'Buyurtma bersangiz, to‘lovlar va qoldiq shu yerda ko‘rinadi.',
              'Когда оформите заказ, здесь будут оплаты и остаток.',
            ),
      ),
    ].join('\n'),

  ordersList: (lines: string[]) =>
    [
      head(L('Buyurtmalarim', 'Мои заказы')),
      '',
      card(lines),
      muted(
        L('Batafsil — pastdagi tugmani bosing.', 'Подробнее — кнопки ниже.'),
      ),
    ].join('\n'),

  orderNotFound: (num: number) =>
    [
      head(L(`№ ${num} buyurtma topilmadi`, `Заказ № ${num} не найден`)),
      L(
        'Raqamni tekshiring yoki «Buyurtmalarim» ni oching.',
        'Проверьте номер или откройте «Мои заказы».',
      ),
    ].join('\n'),

  /**
   * Kabinet kodi BOTDA — SMS matni emas: SMS'dagi qisqartirilgan nom va
   * «@domen #kod» qatori (telefon uchun) Telegram'da keraksiz. Kod
   * `<code>` ichida — bosilsa nusxa olinadi.
   */
  kabinetLoginCode: (code: string) =>
    [
      head(L('Kabinetga kirish kodi', 'Код для входа в кабинет')),
      `<code>${esc(code)}</code>`,
      L(
        'Kodni hech kimga bermang. Siz so‘ramagan bo‘lsangiz — e’tibor bermang.',
        'Никому не сообщайте код. Если вы его не запрашивали — просто игнорируйте.',
      ),
    ].join('\n\n'),
  kabinetPhoneChanged: (newTail: string, contactPhone?: string | null) =>
    [
      head(
        L('Hisobingiz raqami almashtirildi', 'Номер вашего аккаунта изменён'),
      ),
      contactPhone
        ? L(
            `Kabinetda asosiy raqam ${newTail} ga almashtirildi. Bu siz bo‘lmasangiz, darhol ${esc(contactPhone)} raqamiga qo‘ng‘iroq qiling.`,
            `В Кабинете основной номер изменён на ${newTail}. Если это были не вы — сразу позвоните по номеру ${esc(contactPhone)}.`,
          )
        : L(
            `Kabinetda asosiy raqam ${newTail} ga almashtirildi. Bu siz bo‘lmasangiz, korxonaga darhol qo‘ng‘iroq qiling.`,
            `В Кабинете основной номер изменён на ${newTail}. Если это были не вы — сразу позвоните в компанию.`,
          ),
    ].join('\n\n'),
  kabinetFamilyCode: (requesterTail: string, code: string) =>
    [
      head(
        L(
          'Buyurtmalaringizni kuzatish so‘rovi',
          'Запрос на просмотр ваших заказов',
        ),
      ),
      L(
        `${requesterTail} raqamli mijoz buyurtmalaringizni Kabinetdan kuzatmoqchi. Rozi bo‘lsangiz, unga shu kodni ayting:`,
        `Клиент с номером ${requesterTail} хочет видеть ваши заказы в Кабинете. Если согласны — сообщите ему этот код:`,
      ),
      `<code>${esc(code)}</code>`,
      L(
        'Rozi bo‘lmasangiz — hech narsa qilmang.',
        'Если не согласны — ничего не делайте.',
      ),
    ].join('\n\n'),

  /** Brauzerdagi Kabinetga Telegram orqali kirish (`/start wl_…`). */
  webLoginAsk: () =>
    [
      head(L('Kabinetga kirish', 'Вход в кабинет')),
      L(
        'Kirish uchun pastdagi tugma bilan telefon raqamingizni ulashing. Raqam bizda bo‘lmasa, hisobingiz ochiladi.',
        'Чтобы войти, поделитесь номером кнопкой ниже. Если номера у нас нет — откроем для вас аккаунт.',
      ),
    ].join('\n'),
  webLoginDone: () =>
    [
      head(L('Kabinetga kirdingiz', 'Вы вошли в кабинет')),
      L(
        'Brauzerga qayting — sahifa o‘zi ochiladi.',
        'Вернитесь в браузер — страница откроется сама.',
      ),
    ].join('\n'),
  webLoginExpired: () =>
    [
      head(L('Havola eskirgan', 'Ссылка устарела')),
      L(
        'Brauzerda «Telegram orqali kirish» ni qayta bosing.',
        'Нажмите «Войти через Telegram» в браузере ещё раз.',
      ),
    ].join('\n'),

  needLink: () =>
    [
      head(L('Raqamingizni ulashing', 'Поделитесь номером')),
      L(
        'Bu bo‘lim uchun telefon raqamingiz kerak — pastdagi tugmani bosing.',
        'Для этого раздела нужен ваш номер — нажмите кнопку ниже.',
      ),
    ].join('\n'),

  /** «📍» — yuborilgan joy qaysi manzil? (Kabinetdagi «Manzillarim» ga tushadi.) */
  addressAskLabel: (address: string) =>
    [
      head(L('Bu qaysi manzil?', 'Что это за адрес?')),
      esc(address),
      '',
      muted(
        L(
          'Nom bersangiz, keyingi buyurtmada bir bosishda tanlaysiz.',
          'С названием его можно выбрать одним нажатием в следующем заказе.',
        ),
      ),
    ].join('\n'),

  addressAskName: () =>
    [
      head(L('Manzil nomi', 'Название адреса')),
      L(
        'Nomini yozing — masalan: Onamnikida, Dacha.',
        'Напишите название — например: У мамы, Дача.',
      ),
    ].join('\n'),

  addressSavedNamed: (title: string, address: string) =>
    [
      head(L(`«${title}» saqlandi`, `«${title}» сохранён`)),
      esc(address),
      '',
      muted(
        L(
          'Keyingi buyurtmada bir bosishda tanlaysiz. Kabinetdagi «Manzillarim» da ham turadi.',
          'В следующем заказе выберете его одним нажатием. Он есть и в «Мои адреса» в кабинете.',
        ),
      ),
    ].join('\n'),

  locationSaved: () =>
    [
      head(L('Manzil saqlandi', 'Адрес сохранён')),
      muted(
        L(
          'Keyingi buyurtmada uni bir bosishda tanlaysiz.',
          'В следующем заказе выберете его одним нажатием.',
        ),
      ),
    ].join('\n'),

  phoneInvalid: () =>
    [
      head(L('Raqam aniqlanmadi', 'Номер не распознан')),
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
      head(L('Raqamingiz hali bizda yo‘q', 'Вашего номера у нас пока нет')),
      L(
        `<code>${esc(phone)}</code> — bu raqam bilan hali buyurtma bermagansiz.`,
        `<code>${esc(phone)}</code> — с этим номером заказов ещё не было.`,
      ),
      '',
      opts?.ordering && kabinetOn()
        ? L(
            'Birinchi buyurtmani Kabinetda bering — tugmasi yozish maydoni yonida.',
            'Оформите первый заказ в Кабинете — кнопка рядом с полем ввода.',
          )
        : opts?.ordering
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
      head(
        L(
          'Bu Telegram boshqa raqamga ulangan',
          'Этот Telegram привязан к другому номеру',
        ),
      ),
      L(
        `Raqamni almashtirish uchun ${kabinetOn() ? '/aloqa' : '«Aloqa»'} dagi telefonga qo‘ng‘iroq qiling.`,
        `Чтобы сменить номер, позвоните по телефону из ${kabinetOn() ? '/aloqa' : '«Контакты»'}.`,
      ),
    ].join('\n'),

  cancelled: () =>
    [
      head(L('Bekor qilindi', 'Отменено')),
      kabinetOn()
        ? menuHintLine()
        : muted(L('Menyudan davom eting.', 'Продолжайте из меню.')),
    ].join('\n'),

  unknown: () =>
    [
      head(L('Buni tushuna olmadim', 'Не удалось понять сообщение')),
      kabinetOn()
        ? menuHintLine()
        : L(
            'Kerakli bo‘limni pastdagi menyudan tanlang.',
            'Выберите нужный раздел в меню ниже.',
          ),
    ].join('\n'),

  // ─── AI javobi (`customer-bot-ai.reply.ts`) ───
  /** Taxminiy narx kartasi: hisob server qilgan, yakuniy emasligi aytiladi. */
  aiEstimate: (
    serviceName: string,
    total: string,
    calc: string,
    note: string,
  ) =>
    card([
      // Yorliq — xizmat, qiymat — summa. Ilgari «Taxminiy narx: Gilam
      // yuvish» edi: yorliq narx deydi, qiymat esa xizmat nomi.
      `${esc(serviceName)} — ${esc(L('taxminan', 'примерно'))} <b>${esc(total)}</b>`,
      `<i>${esc(calc)}</i>`,
      muted(note),
    ]),
  aiAgreed: () =>
    L(
      'Zo‘r, olib ketishni o‘zimiz tashkil qilamiz!',
      'Отлично, мы всё организуем!',
    ),
  /** Rozi bo'ldi, raqami yo'q — bitta tugma qoldi. */
  aiOrderNeedsPhone: () =>
    L(
      `Bir qadam qoldi: pastdagi «${cbtn('SHARE_CONTACT')}» tugmasini bosing. Yozganlaringiz tayyor turibdi, qayta kiritmaysiz.`,
      `Остался один шаг: нажмите «${cbtn('SHARE_CONTACT')}» ниже. Всё, что вы написали, уже готово, вводить заново не нужно.`,
    ),
  /** Raqam keldi — ostidan darhol so'rov kartasi chiqadi. */
  phoneThanks: (fullName: string) =>
    L(
      `Rahmat, ${esc(fullName)}! So‘rovingizni tekshirib, yuborsangiz bo‘ldi.`,
      `Спасибо, ${esc(fullName)}! Проверьте заявку и отправьте.`,
    ),
  /** Telefon so'raldi — raqam shu javobning o'zida, yana tugma bosilmaydi. */
  aiPhones: (phones: string[]) =>
    `${L('Telefon', 'Телефон')}: ${phones.map((p) => `<b>${esc(p)}</b>`).join(', ')}`,
  /** Buyurtmasi yoki hisobini so'radi, raqami yo'q. */
  aiNeedsPhone: (what: 'orders' | 'account') =>
    what === 'orders'
      ? L(
          `Buyurtmangizni raqamingiz orqali topaman. Pastdagi «${cbtn('SHARE_CONTACT')}» tugmasini bosing, holatini shu yerda ko‘rsataman.`,
          `Найду ваш заказ по номеру. Нажмите «${cbtn('SHARE_CONTACT')}» ниже, и я покажу его статус здесь.`,
        )
      : L(
          `Hisobingizni raqamingiz orqali topaman. Pastdagi «${cbtn('SHARE_CONTACT')}» tugmasini bosing, qoldiqni shu yerda ko‘rsataman.`,
          `Найду ваш счёт по номеру. Нажмите «${cbtn('SHARE_CONTACT')}» ниже, и я покажу остаток здесь.`,
        ),
  phoneThanksShort: (fullName: string) =>
    L(`Rahmat, ${esc(fullName)}!`, `Спасибо, ${esc(fullName)}!`),
  /**
   * Kunlik chegara tugadi — ichki «chegara» haqida gapirilmaydi (mijozga
   * ma'nosiz), faqat davom etish yo'li: menyu va operator.
   */
  aiLimit: (order = false) => aiPassedOn(order),
  /**
   * AI yoqilgan, lekin javob bo'lmadi (model band, javob tekshiruvdan
   * o'tmadi). «Tushunmadim» EMAS — mijoz aniq yozgan, gap bizda.
   */
  /** E'lon ostidagi «Bunday xabarlar kerak emas» — faqat e'lonlar to'xtaydi. */
  promoOptedOut: () =>
    [
      head(
        L(
          'Yaxshi, endi e’lonlar yuborilmaydi',
          'Хорошо, объявления больше не будут приходить',
        ),
      ),
      L(
        'Aksiya va yangiliklar kelmaydi. Buyurtmangiz haqidagi xabarlar kelaveradi.',
        'Акции и новости приходить не будут. Сообщения о ваших заказах будут приходить как обычно.',
      ),
    ].join('\n'),
  promoOptedIn: () =>
    head(L('E’lonlar yana yuboriladi', 'Объявления снова будут приходить')),
  promoOptInButton: () => L('Qayta yoqish', 'Включить снова'),
  /** AI o'chiq korxonada erkin matn — operatorga yetkazildi. */
  forwardedToOperator: () =>
    [
      head(
        L('Xabaringiz operatorga yetkazildi', 'Сообщение передано оператору'),
      ),
      kabinetOn()
        ? [
            L('Tez orada shu yerda javob beramiz.', 'Скоро ответим здесь.'),
            menuHintLine(),
          ].join('\n')
        : L(
            'Tez orada shu yerda javob beramiz. Buyurtma bermoqchi bo‘lsangiz — menyudagi «Buyurtma berish».',
            'Скоро ответим здесь. Если хотите оформить заказ — «Оформить заказ» в меню.',
          ),
    ].join('\n'),
  /**
   * Ovozli xabar qanday eshitilgani — javobdan OLDIN. Undagi o'lcham narx
   * taxminiga kiradi, shuning uchun mijoz xatoni ko'rib tuzata olsin.
   */
  voiceHeard: (heard: string) =>
    `🎤 ${L('Siz aytdingiz', 'Вы сказали')}: <i>«${esc(heard)}»</i>`,
  /**
   * Mijoz matnsiz media yubordi (`mediaKindOf`). Bot uni tinglay / ko'ra
   * olmaydi — buni halol aytamiz va matn so'raymiz; operator xabardor.
   * «Operator ko'rib chiqadi» DEYILMAYDI: fayl Cleanet'ga tushmaydi.
   */
  mediaForwarded: (kind: TgMediaKind, miss: VoiceMiss = 'off') =>
    [
      head(
        {
          voice: L('Ovozli xabaringiz keldi', 'Голосовое сообщение получено'),
          photo: L('Rasmingiz keldi', 'Фото получено'),
          video: L('Videongiz keldi', 'Видео получено'),
          document: L('Faylingiz keldi', 'Файл получен'),
        }[kind],
      ),
      {
        voice: {
          off: L(
            'Bot ovozli xabarni tinglay olmaydi — savolingizni matn bilan yozsangiz, tezroq javob beramiz.',
            'Бот не может прослушать голосовое — напишите вопрос текстом, так мы ответим быстрее.',
          ),
          long: L(
            'Ovozli xabar juda uzun, bot 2 daqiqagacha tinglaydi. Qisqaroq qilib qayta yuboring yoki savolingizni matn bilan yozing.',
            'Голосовое слишком длинное, бот слушает до 2 минут. Отправьте покороче или напишите вопрос текстом.',
          ),
          failed: L(
            'Bu safar ovozingizni tushunib bo‘lmadi — savolingizni matn bilan yozsangiz, tezroq javob beramiz.',
            'В этот раз не удалось разобрать голосовое — напишите вопрос текстом, так мы ответим быстрее.',
          ),
        }[miss],
        photo: L(
          'Bot rasmni ko‘ra olmaydi — savolingizni matn bilan yozsangiz, tezroq javob beramiz.',
          'Бот не может посмотреть фото — напишите вопрос текстом, так мы ответим быстрее.',
        ),
        video: L(
          'Bot videoni ko‘ra olmaydi — savolingizni matn bilan yozsangiz, tezroq javob beramiz.',
          'Бот не может посмотреть видео — напишите вопрос текстом, так мы ответим быстрее.',
        ),
        document: L(
          'Bot faylni ocha olmaydi — savolingizni matn bilan yozsangiz, tezroq javob beramiz.',
          'Бот не может открыть файл — напишите вопрос текстом, так мы ответим быстрее.',
        ),
      }[kind],
      muted(
        L(
          'Operatorga xabar berdik — u shu yerda javob beradi yoki qo‘ng‘iroq qiladi.',
          'Мы сообщили оператору — ответим здесь или позвоним.',
        ),
      ),
    ].join('\n'),
  aiUnavailable: (order = false) => aiPassedOn(order),
  /**
   * Qarz xabaridagi yo'l — menyu nomisiz: Kabinet bor korxonada tugmasi shu
   * xabar ostida, yo'g'ida pastki «Hisobim». Ikkalasida ham rost gap.
   */
  debtWhere: () =>
    L(
      'Qarz holatini istalgan paytda shu botda ko‘rasiz.',
      'Состояние долга всегда можно посмотреть в этом боте.',
    ),
  pricesCalcBtn: () => L('Narxlar va hisoblash', 'Цены и расчёт'),
  aiMyAccountBtn: () => `💳 ${L('Hisobim', 'Мой счёт')}`,

  // ─── Til ───
  languagePick: () =>
    [head('Til / Язык'), 'Tilni tanlang / Выберите язык'].join('\n'),

  languageSet: () => L('✅ Til: o‘zbekcha', '✅ Язык: русский'),

  // ─── Portfolio ───
  /** Albom ostidagi xabar: nechta ish va hammasini ko'rish yo'li. */
  worksFooter: (shown: number, total: number) =>
    [
      head(L('Ishlarimiz', 'Наши работы')),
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
      head(L('Buyurtma berish', 'Оформить заказ')),
      L(
        'Buyurtmani telefon orqali qabul qilamiz.',
        'Заказы принимаем по телефону.',
      ),
      ...(phone ? ['', fact(L('Telefon', 'Телефон'), phone)] : []),
    ].join('\n'),

  /** Joy xizmat hududidan tashqarida — korxona bunday so'rovni olmaydi. */
  orderOutsideArea: (phone: string | null) =>
    [
      head(L('Xizmat hududidan tashqarida', 'Вне зоны обслуживания')),
      L(
        'Afsuski, yuborgan joyingizga hozircha xizmat ko‘rsatmaymiz.',
        'К сожалению, по отправленному адресу мы пока не работаем.',
      ),
      ...(phone
        ? [
            '',
            L(
              'Savolingiz bo‘lsa, qo‘ng‘iroq qiling:',
              'Если есть вопросы — позвоните:',
            ),
            fact(L('Telefon', 'Телефон'), phone),
          ]
        : []),
    ].join('\n'),

  orderAskContact: () =>
    [
      head(L('Buyurtma berish', 'Оформить заказ')),
      L(
        'Operator siz bilan bog‘lanishi uchun raqamingizni pastdagi tugma bilan ulashing.',
        'Чтобы оператор связался с вами, поделитесь номером кнопкой ниже.',
      ),
    ].join('\n'),

  orderContactNotOwn: () =>
    [
      head(L('O‘z raqamingiz kerak', 'Нужен ваш номер')),
      L(
        'Raqamni yozmang — pastdagi «Raqamni ulashish» tugmasini bosing. Shunda raqam sizniki ekani tasdiqlanadi.',
        'Не вводите номер вручную — нажмите «Отправить номер» ниже. Так номер подтвердится.',
      ),
    ].join('\n'),

  orderAskName: (suggestion: string | null) =>
    [
      head(L('Ismingiz', 'Ваше имя')),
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
      head(L('So‘rovingiz navbatda', 'Ваша заявка в очереди')),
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
      head(L('Qanday yuvamiz?', 'Где стираем?')),
      '',
      card([
        `<b>${esc(L('Olib ketib yuvish', 'В цехе'))}</b> — ${esc(L('olib ketamiz, yuvib qaytaramiz', 'заберём и вернём чистым'))}`,
        `<b>${esc(L('Joyida', 'На месте'))}</b> — ${esc(L('yuvuvchi manzilingizga keladi', 'мойщик приедет к вам'))}`,
      ]),
    ].join('\n'),

  /** Tugmada emoji bilan, xulosa kartasida (`icon: false`) — oddiy so'z. */
  modeWorkshop: (icon = true) =>
    `${icon ? '🏭 ' : ''}${L('Olib ketib yuvish', 'В цехе')}`,
  modeOnSite: (icon = true) => `${icon ? '🏠 ' : ''}${L('Joyida', 'На месте')}`,

  orderAskServices: (selected: number) =>
    [
      head(L('Nimani yuvamiz?', 'Что стираем?')),
      L('Belgilang va «Davom etish» ni bosing.', 'Отметьте и нажмите «Далее».'),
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

  orderAskLocation: (hasSaved: boolean, savedCount = 0) =>
    [
      head(L('Manzil', 'Адрес')),
      savedCount
        ? L(
            'Saqlangan manzilingizni tanlang, joylashuvni yuboring yoki manzilni yozing.',
            'Выберите сохранённый адрес, отправьте геолокацию или напишите адрес.',
          )
        : L(
            'Joylashuvni yuboring yoki manzilni yozing.',
            'Отправьте геолокацию или напишите адрес.',
          ),
      muted(
        L(
          'Matn yozsangiz — xaritadan mos nuqtani tanlashingiz so‘raladi.',
          'Если напишете текст — предложим точку на карте.',
        ),
      ),
      ...(hasSaved && !savedCount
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
      head(L('Xaritada qayer?', 'Где на карте?')),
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
  orderAskWhen: (
    mode: 'workshop' | 'on_site' | null,
    schedule?: CustomerSchedule,
  ) =>
    [
      head(
        mode === 'on_site'
          ? L('Yuvuvchi qachon kelsin?', 'Когда приехать мойщику?')
          : mode === 'workshop'
            ? L('Gilamni qachon olib ketaylik?', 'Когда забрать ковёр?')
            : L('Qachon kelaylik?', 'Когда приехать?'),
      ),
      // Dam olish kuni / ish vaqti tugagan: nega «Bugun» yo'q va eng erta
      // qachon — mijoz tugma yo'qligidan o'zi taxmin qilmasin.
      ...(schedule ? [closedWhenLine(schedule)].filter(Boolean) : []),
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
      ? L('Yuvuvchi kelishi', 'Приезд мойщика')
      : mode === 'workshop'
        ? L('Olib ketish', 'Забрать')
        : L('Vaqt', 'Время'),

  whenToday: () => L('Bugun', 'Сегодня'),
  /** «Ertaga (dushanba)» — dam olish kunidan keyin qaysi kun ekani bilinsin. */
  whenTomorrow: (schedule?: CustomerSchedule) => {
    const base = L('Ertaga', 'Завтра');
    if (!schedule || schedule.today.workshopDay) return base;
    const wd = weekdayName(schedule.tomorrow.weekday, getBotLocale());
    return `${base} (${wd})`;
  },
  whenAgree: () => L('Qo‘ng‘iroqda kelishamiz', 'Обсудим по телефону'),

  orderAskComment: () =>
    [
      head(L('Izoh', 'Комментарий')),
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
    /**
     * AI suhbatidan: sarlavha o'rnida AI javobi (va taxminiy narx) — AI
     * javobi va karta BITTA xabar (ilgari ikki xabar edi va «Yuborish»
     * ikki marta aytilardi). HTML tayyor.
     */
    lead?: string | null;
    /** Kanal bonusi — shu kanaldan birinchi buyurtma bo'lsa. */
    bonus?: string | null;
    /** Mijoz kiritgan, tekshirilgan promokod: «BAHOR20 — 20% chegirma». */
    promo?: string | null;
    /** «Do'st taklifi» — havola bilan kelgan yangi mijoz. */
    referral?: string | null;
  }) =>
    [
      s.lead?.trim() || head(L('So‘rovni tekshiring', 'Проверьте заявку')),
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
        // «Bonus» emas: Kabinetda bu so'z mijozning balansi (2026-12-24).
        s.bonus
          ? fact(L('Birinchi buyurtma uchun', 'За первый заказ'), s.bonus)
          : '',
        s.promo ? fact(L('Promokod', 'Промокод'), s.promo) : '',
        s.referral
          ? fact(L('Do‘st taklifi', 'Приглашение друга'), s.referral)
          : '',
      ]),
      // Ikkalasi bo'lsa — qaysi biri ekani o'lchovgacha noma'lum (qarori 5).
      ...([s.bonus, s.promo, s.referral].filter(Boolean).length > 1
        ? [
            muted(
              L(
                'Chegirmalar qo‘shilmaydi — narx aniqlangach sizga foydalirog‘i qo‘llanadi.',
                'Скидки не суммируются — когда цена будет известна, применим более выгодную.',
              ),
            ),
          ]
        : []),
      muted(
        L(
          'Hammasi to‘g‘ri bo‘lsa — «Yuborish».',
          'Если всё верно — «Отправить».',
        ),
      ),
    ].join('\n'),

  /** Aksiya mukofoti so'z bilan: «20% chegirma (ko‘pi bilan 100 000 so‘m)». */
  promoReward: (p: {
    rewardType: string;
    rewardValue: string | number;
    maxDiscount: string | number | null;
  }) => {
    const value = Number(p.rewardValue) || 0;
    if (p.rewardType === 'amount') {
      return L(`${formatSom(value)} chegirma`, `скидка ${formatSom(value)}`);
    }
    const pct = `${Number(value.toFixed(2))}%`;
    const base = L(`${pct} chegirma`, `скидка ${pct}`);
    return p.maxDiscount
      ? L(
          `${base} (ko‘pi bilan ${formatSom(p.maxDiscount)})`,
          `${base} (не более ${formatSom(p.maxDiscount)})`,
        )
      : base;
  },
  /**
   * Do'st havola orqali keldi. Taklif qilganning faqat ISMI — familiya va
   * raqam begonaga aytilmaydi. Chegirma o'zi qo'llanadi — mijoz hech narsa
   * kiritmaydi; narx o'lchovdan keyin aniq bo'lgani uchun «aniqlangach».
   */
  referralInvite: (s: {
    referrer: string;
    company: string | null;
    reward: string;
  }) =>
    [
      head(
        s.company
          ? L(
              `${s.referrer} sizni ${s.company}’ga taklif qildi 🎁`,
              `${s.referrer} приглашает вас в ${s.company} 🎁`,
            )
          : L(
              `${s.referrer} sizni taklif qildi 🎁`,
              `${s.referrer} приглашает вас 🎁`,
            ),
      ),
      L(
        `Birinchi buyurtmangizga <b>${esc(s.reward)}</b> — hech narsa kiritish shart emas.`,
        `На первый заказ — <b>${esc(s.reward)}</b>, ничего вводить не нужно.`,
      ),
      muted(
        L(
          'Chegirma narx aniqlangach qo‘llanadi.',
          'Скидка применится, когда цена будет известна.',
        ),
      ),
    ].join('\n'),
  promoEnterBtn: () => L('🎟 Promokod kiritish', '🎟 Ввести промокод'),
  promoRemoveBtn: () => L('Kodni olib tashlash', 'Убрать код'),
  promoSkipBtn: () => L('Kodsiz davom etish', 'Продолжить без кода'),
  promoAsk: (error: string | null = null) =>
    [
      head(L('Promokod', 'Промокод')),
      error ? esc(error) : L('Kodni yozib yuboring.', 'Напишите код.'),
      muted(L('Masalan: BAHOR20', 'Например: BAHOR20')),
    ].join('\n'),
  /** Kod nega yaramadi — mijoz tushunadigan so'z bilan. */
  promoRejectedReason: (reason: PromotionRejection) => {
    switch (reason) {
      case 'not_found':
      case 'other_customer':
        return L('Bunday promokod topilmadi.', 'Такой промокод не найден.');
      case 'not_started':
        return L(
          'Bu promokod hali boshlanmagan.',
          'Этот промокод ещё не действует.',
        );
      case 'expired':
      case 'inactive':
        return L(
          'Bu promokodning muddati tugagan.',
          'Срок этого промокода истёк.',
        );
      case 'limit_reached':
        return L('Bu promokod tugab qolgan.', 'Этот промокод закончился.');
      case 'customer_limit':
        return L(
          'Siz bu promokoddan foydalanib bo‘lgansiz.',
          'Вы уже использовали этот промокод.',
        );
      case 'not_new_customer':
        return L(
          'Bu promokod faqat birinchi buyurtma uchun.',
          'Этот промокод только для первого заказа.',
        );
      default:
        return L(
          'Bu promokodni qo‘llab bo‘lmadi.',
          'Не удалось применить промокод.',
        );
    }
  },
  /** Yuborish paytida kod yaramay qoldi (oraliqda aksiya tugagan). */
  promoRejected: (reason: PromotionRejection) =>
    [
      head(L('So‘rov yuborilmadi', 'Заявка не отправлена')),
      esc(CUSTOMER_COPY.promoRejectedReason(reason)),
      L(
        'So‘rovni qaytadan yuboring — kodsiz yoki boshqa kod bilan.',
        'Отправьте заявку заново — без кода или с другим кодом.',
      ),
    ].join('\n'),

  sendBtn: () => L('Yuborish', 'Отправить'),
  cancelBtn: () => L('Bekor qilish', 'Отмена'),

  orderSent: (schedule: CustomerSchedule) =>
    [
      // «Qabul qilindi» emas: so'rovni hali hech kim ko'rmagan — rost holat.
      head(L('So‘rovingiz yuborildi', 'Заявка отправлена')),
      schedule.openNow === false
        ? operatorLaterText(schedule)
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
      head(L('So‘rov to‘ldirilmay qoldi', 'Заявка не была заполнена')),
      L(
        'Davom etish uchun «Buyurtma berish» ni qayta bosing.',
        'Чтобы продолжить, снова нажмите «Оформить заказ».',
      ),
    ].join('\n'),

  // ─── Yuborilgan so'rov ───
  myRequest: (sentAt: string) =>
    [
      head(L('Yuborgan so‘rovingiz', 'Ваша заявка')),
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
      head(L('So‘rov bekor qilindi', 'Заявка отменена')),
      muted(
        L(
          'Kerak bo‘lsa, «Buyurtma berish» orqali yangisini yuboring.',
          'При необходимости отправьте новую через «Оформить заказ».',
        ),
      ),
    ].join('\n'),

  // Bekor qilingandan KEYIN, ixtiyoriy: bekor qilish to'silmaydi.
  cancelReasonAsk: () =>
    [
      head(L('Nega bekor qildingiz?', 'Почему отменили?')),
      muted(
        L(
          'Javob ixtiyoriy — xizmatimizni yaxshilashga yordam beradi.',
          'Ответ необязателен — он поможет нам стать лучше.',
        ),
      ),
    ].join('\n'),

  cancelReason: (r: CustomerCancelReason) =>
    ({
      price: L('Narx to‘g‘ri kelmadi', 'Не подошла цена'),
      schedule: L('Vaqt to‘g‘ri kelmadi', 'Не подошло время'),
      went_elsewhere: L('Boshqa joyga berdim', 'Отдал в другое место'),
      not_needed: L('Hozir kerak emas', 'Сейчас не нужно'),
      mistake: L('Xato yubordim', 'Отправил по ошибке'),
    })[r],

  cancelReasonThanks: () =>
    L('Rahmat, javobingiz qayd etildi.', 'Спасибо, ответ записан.'),

  phoneChanged: (phone: string) =>
    [
      head(L('Raqamingiz yangilandi', 'Номер обновлён')),
      muted(
        L(
          `Endi asosiy raqam: ${esc(prettyPhone(phone))}`,
          `Теперь основной номер: ${esc(prettyPhone(phone))}`,
        ),
      ),
    ].join('\n'),
  phoneChangeSame: () =>
    L('Bu raqam allaqachon asosiy raqamingiz.', 'Это уже ваш основной номер.'),
  phoneChangeTaken: () =>
    L(
      'Bu raqam boshqa mijozga bog‘langan — almashtirish uchun operator bilan bog‘laning.',
      'Этот номер привязан к другому клиенту — свяжитесь с оператором.',
    ),
  phoneChangeNotOwn: () =>
    L(
      'Faqat o‘z Telegram raqamingizni ulashing — Kabinetdagi «Telegram raqamini qo‘yish» tugmasi orqali.',
      'Поделитесь только своим номером Telegram — через кнопку «Указать номер Telegram» в Кабинете.',
    ),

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
      head(L('Rahmat!', 'Спасибо!')),
      L('Bahoingiz biz uchun muhim.', 'Ваша оценка очень важна для нас.'),
    ].join('\n'),

  /**
   * Yuqori bahodan keyin BIR MARTA: aksiya SMS'iga rozilik. Reklama faqat
   * rozi odamga (Eskiz shartnomasi), shuning uchun alohida so'raladi.
   */
  promoSmsAsk: () =>
    [
      head(
        L('Aksiyalardan xabardor bo‘lasizmi?', 'Хотите узнавать об акциях?'),
      ),
      L(
        'Chegirma va yangiliklar haqida vaqti-vaqti bilan SMS yuboramiz — oyiga ko‘pi bilan 2 ta.',
        'Иногда будем присылать SMS о скидках и новостях — не больше 2 в месяц.',
      ),
    ].join('\n'),
  promoSmsYesBtn: () => L('Ha, yuboring', 'Да, присылайте'),
  promoSmsNoBtn: () => L('Kerak emas', 'Не нужно'),
  promoSmsYes: () =>
    L(
      'Yaxshi — aksiyalar haqida SMS yuboramiz. Istalgan payt Kabinetdagi «Profil» da o‘chirib qo‘yishingiz mumkin.',
      'Хорошо — будем присылать SMS об акциях. Отключить можно в любой момент в Кабинете, раздел «Профиль».',
    ),
  promoSmsNo: () =>
    L(
      'Tushunarli — aksiya SMS’ini yubormaymiz.',
      'Понятно — рекламные SMS присылать не будем.',
    ),

  /** Yuqori bahodan keyin — izoh IXTIYORIY (maqtov, taklif). */
  rateCommentBtn: () => L('✍️ Izoh qoldirish', '✍️ Оставить отзыв'),

  rateAskOptionalComment: () =>
    [
      head(L('Fikringiz', 'Ваш отзыв')),
      L(
        'Nima yoqdi yoki nimani yaxshilashimiz mumkin? Yozib qoldiring.',
        'Что понравилось или что можно улучшить? Напишите нам.',
      ),
    ].join('\n'),

  rateAskComment: () =>
    [
      head(L('Uzr so‘raymiz', 'Нам очень жаль')),
      L(
        'Nima yoqmadi? Yozib qoldiring — rahbariyat albatta ko‘rib chiqadi.',
        'Что не понравилось? Напишите — руководство обязательно разберётся.',
      ),
    ].join('\n'),

  /** Past bahodan keyin — sabab TUGMA bilan (yozish ham mumkin). */
  rateAskReason: () =>
    [
      head(L('Uzr so‘raymiz', 'Нам очень жаль')),
      L(
        'Nima yoqmadi? Tanlang yoki o‘zingiz yozing — rahbariyat albatta ko‘rib chiqadi.',
        'Что не понравилось? Выберите или напишите сами — руководство обязательно разберётся.',
      ),
    ].join('\n'),

  /** Sabab tanlangach — izoh ixtiyoriy. */
  rateAskReasonComment: () =>
    [
      head(L('Qabul qildik', 'Приняли')),
      L(
        'Qo‘shimcha yozmoqchi bo‘lsangiz — yozing. Bo‘lmasa «O‘tkazish» ni bosing.',
        'Хотите добавить подробности — напишите. Если нет — нажмите «Пропустить».',
      ),
    ].join('\n'),

  /** Past bahodan keyin — buyurtmada bir nechta buyum bo'lsa. */
  rateAskItem: () =>
    [
      head(L('Qaysi buyumda muammo?', 'В каком изделии проблема?')),
      L(
        'Tanlang — shu buyumni yuvgan xodim bilan aniqlaymiz.',
        'Выберите — разберёмся с тем, кто его стирал.',
      ),
    ].join('\n'),
  rateItemAll: () => L('Hammasida', 'Во всех'),

  /** «Shikoyat qilish» — qaysi buyurtma? */
  complaintPickOrder: () =>
    [
      head(L('Shikoyat', 'Жалоба')),
      L('Qaysi buyurtma bo‘yicha?', 'По какому заказу?'),
    ].join('\n'),
  complaintNoOrders: () =>
    L(
      'Oxirgi 30 kunda yakunlangan buyurtma yo‘q. Savolingiz bo‘lsa — «Aloqa» bo‘limidan qo‘ng‘iroq qiling.',
      'За последние 30 дней нет завершённых заказов. Если есть вопрос — позвоните, раздел «Контакты».',
    ),
  complaintBtn: () => L('⚠️ Shikoyat qilish', '⚠️ Пожаловаться'),
  complaintCancelled: () =>
    L(
      'Shikoyat yuborilmadi. Kerak bo‘lsa — qaytadan yozing.',
      'Жалоба не отправлена. Если нужно — напишите снова.',
    ),

  /** Tugmadagi baho nomi — eng yaxshisi tepada. */
  rateLabel: (stars: number) =>
    [
      '',
      L('Shikoyatim bor', 'Хочу пожаловаться'),
      L('Yoqmadi', 'Не понравилось'),
      L('Qoniqarli', 'Нормально'),
      L('Yaxshi', 'Хорошо'),
      L('Hammasi a’lo', 'Всё отлично'),
    ][stars] ?? '',

  rateReason: (reason: RatingReason) =>
    ({
      late: L('Kech olib kelishdi', 'Привезли с опозданием'),
      stain: L('Dog‘ yoki hid ketmagan', 'Не ушли пятна или запах'),
      damaged: L('Buyum shikastlangan', 'Вещь повреждена'),
      service: L('Muomala yoqmadi', 'Не понравилось обслуживание'),
      price: L('Narx qimmat', 'Дорого'),
      other: L('Boshqa sabab — yozaman', 'Другое — напишу'),
    })[reason],

  rateCommentThanks: () =>
    [
      head(L('Rahmat', 'Спасибо')),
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
  payLink: (
    amount: string,
    orderRemaining?: string | null,
    provider: OnlinePayProvider = 'click',
  ) =>
    [
      head(L('To‘lov', 'Оплата')),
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
          : provider === 'rahmat'
            ? L(
                'Pastdagi tugma to‘lov sahifasini ochadi. U yerda karta yoki to‘lov ilovangizni tanlaysiz. To‘lov tushgach hisobingiz o‘zi yangilanadi.',
                'Кнопка ниже откроет страницу оплаты. Там вы выберете карту или платёжное приложение. После оплаты счёт обновится сам.',
              )
            : L(
              'Pastdagi tugma Click sahifasini ochadi. To‘lov tushgach hisobingiz o‘zi yangilanadi.',
              'Кнопка ниже откроет Click. После оплаты счёт обновится сам.',
            ),
      ),
    ].join('\n'),

  payOpen: (provider: OnlinePayProvider = 'click') =>
    provider === 'rahmat'
      ? L('💳 Onlayn to‘lash', '💳 Оплатить онлайн')
      : L('💳 Click’da to‘lash', '💳 Оплатить в Click'),

  /** Xodim kelishgan qism — «💳 20 000 so'm to'lash». */
  payPartBtn: (amount: string) =>
    L(`💳 ${amount} to‘lash`, `💳 Оплатить ${amount}`),

  /** Butun qoldiq bitta to'lovda — xodimning qismli havolasi almashtiriladi. */
  payAllBtn: (amount: string) =>
    L(`Hammasini to‘lash: ${amount}`, `Оплатить всё: ${amount}`),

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
    provider?: OnlinePayProvider;
  }) =>
    [
      head(
        opts.advance
          ? L('Avans to‘lovi', 'Предоплата')
          : L('To‘lov so‘rovi', 'Запрос на оплату'),
      ),
      '',
      card([
        fact(L('Buyurtma', 'Заказ'), `№ ${opts.orderNumber}`),
        fact(L('Summa', 'Сумма'), opts.amount),
        opts.from ? fact(L('So‘radi', 'Запросил'), opts.from) : '',
      ]),
      muted(
        opts.provider === 'rahmat'
          ? L(
              'Pastdagi tugma to‘lov sahifasini ochadi. U yerda karta yoki to‘lov ilovangizni tanlaysiz.',
              'Кнопка ниже откроет страницу оплаты. Там вы выберете карту или платёжное приложение.',
            )
          : L(
              'Pastdagi tugma Click to‘lov sahifasini ochadi.',
              'Кнопка ниже откроет страницу оплаты Click.',
            ),
      ),
    ].join('\n'),

  /** Xodim (haydovchi, operator…) AI yordamchi orqali yozgan bir gap. */
  staffMessage: (opts: {
    role: string;
    name: string | null;
    text: string;
    orderNumber: number | null;
  }) => {
    const role =
      opts.role === 'driver'
        ? L('Haydovchi', 'Водитель')
        : opts.role === 'on_site_washer'
          ? L('Yuvuvchi', 'Мойщик')
          : opts.role === 'operator'
            ? L('Operator', 'Оператор')
            : L('Xodimimiz', 'Наш сотрудник');
    return [
      head(L('Sizga xabar', 'Сообщение для вас')),
      '',
      card([
        fact(role, opts.name ?? L('korxonadan', 'от компании')),
        opts.orderNumber
          ? fact(L('Buyurtma', 'Заказ'), `№ ${opts.orderNumber}`)
          : '',
      ]),
      '',
      esc(opts.text),
    ].join('\n');
  },

  payRequestBtn: () => L('💳 To‘lash', '💳 Оплатить'),

  /** Bosilganda amaldagi havola yo'q: to'langan yoki bekor/muddati o'tgan. */
  payRequestGone: (paid: boolean) =>
    paid
      ? [
          head(L('To‘langan', 'Оплачено')),
          L(
            'Bu buyurtma bo‘yicha to‘lov allaqachon qabul qilingan.',
            'Оплата по этому заказу уже получена.',
          ),
        ].join('\n')
      : [
          head(L('So‘rov amalda emas', 'Запрос неактуален')),
          L(
            'Bu to‘lov so‘rovi bekor qilingan yoki muddati o‘tgan. Kerak bo‘lsa, xodim yangisini yuboradi.',
            'Запрос отменён или истёк. При необходимости сотрудник пришлёт новый.',
          ),
        ].join('\n'),

  /** Mijoz to'lovni Click'da AYNAN HOZIR tasdiqlayapti — yangi havola yo'q. */
  payInProgress: (amount: string) =>
    [
      head(L('To‘lov jarayonda', 'Оплата в процессе')),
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
      head(L('To‘lov', 'Оплата')),
      L('Hozircha to‘lanadigan summa yo‘q.', 'Сейчас нечего оплачивать.'),
    ].join('\n'),
};

/** `rcx:<requestId>:<sabab|skip>` — mijoz bekor qilgan so'rov sababi. */
export const REQUEST_CANCEL_REASON_PREFIX = 'rcx:';

/** Bekor qilish sababi — har biri alohida qatorda, oxirida «O'tkazish». */
export function requestCancelReasonKeyboard(requestId: string) {
  return {
    inline_keyboard: [
      ...CUSTOMER_CANCEL_REASONS.map((r) => [
        {
          text: CUSTOMER_COPY.cancelReason(r),
          callback_data: `${REQUEST_CANCEL_REASON_PREFIX}${requestId}:${r}`,
        },
      ]),
      [
        {
          text: L('O‘tkazish', 'Пропустить'),
          callback_data: `${REQUEST_CANCEL_REASON_PREFIX}${requestId}:skip`,
        },
      ],
    ],
  };
}

export function parseRequestCancelReason(
  data: string,
): { requestId: string; reason: string } | null {
  if (!data.startsWith(REQUEST_CANCEL_REASON_PREFIX)) return null;
  const [requestId, reason] = data
    .slice(REQUEST_CANCEL_REASON_PREFIX.length)
    .split(':');
  return requestId && reason ? { requestId, reason } : null;
}

/** `rrs:<orderId>:<sabab>` — past baho sababi tugmasi. */
export const RATE_REASON_CALLBACK_PREFIX = 'rrs:';

/** Sabab tugmalari — har biri alohida qatorda (telefonda katta, aniq). */
export function ratingReasonKeyboard(
  orderId: string,
  reasons: readonly RatingReason[],
) {
  return {
    inline_keyboard: reasons.map((r) => [
      {
        text: CUSTOMER_COPY.rateReason(r),
        callback_data: `${RATE_REASON_CALLBACK_PREFIX}${orderId}:${r}`,
      },
    ]),
  };
}

export function parseRateReasonCallback(
  data: string,
): { orderId: string; reason: string } | null {
  if (!data.startsWith(RATE_REASON_CALLBACK_PREFIX)) return null;
  const [orderId, reason] = data
    .slice(RATE_REASON_CALLBACK_PREFIX.length)
    .split(':');
  return orderId && reason ? { orderId, reason } : null;
}

/** `rit:<orderId>:<n|all>` — past bahoda muammoli buyum (n — tartib raqami, 1 dan). */
export const RATE_ITEM_CALLBACK_PREFIX = 'rit:';

export function rateItemKeyboard(orderId: string, names: string[]) {
  const rows = names.map((name, i) => [
    {
      text: name,
      callback_data: `${RATE_ITEM_CALLBACK_PREFIX}${orderId}:${i + 1}`,
    },
  ]);
  rows.push([
    {
      text: CUSTOMER_COPY.rateItemAll(),
      callback_data: `${RATE_ITEM_CALLBACK_PREFIX}${orderId}:all`,
    },
  ]);
  return { inline_keyboard: rows };
}

export function parseRateItemCallback(
  data: string,
): { orderId: string; pick: number | 'all' } | null {
  if (!data.startsWith(RATE_ITEM_CALLBACK_PREFIX)) return null;
  const [orderId, raw] = data
    .slice(RATE_ITEM_CALLBACK_PREFIX.length)
    .split(':');
  if (!orderId || !raw) return null;
  if (raw === 'all') return { orderId, pick: 'all' };
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? { orderId, pick: n } : null;
}

/** `cmp:<orderId>` — «Shikoyat qilish» shu buyurtma bo'yicha; `cmpl` — buyurtma tanlash. */
export const COMPLAINT_CALLBACK_PREFIX = 'cmp:';
export const COMPLAINT_PICK_CALLBACK = 'cmpl';

/** `rcm:<orderId>` — yuqori bahodan keyin ixtiyoriy izoh. */
export const RATE_COMMENT_CALLBACK_PREFIX = 'rcm:';

/** `psc:y` / `psc:n` — aksiya SMS'iga rozilik savoli (bir marta). */
export const PROMO_SMS_CALLBACK_PREFIX = 'psc:';

/** `rate:<orderId>:<n>` — 64 baytdan oshmaydi (uuid 36 + 7). */
export const RATE_CALLBACK_PREFIX = 'rate:';

/**
 * Buyurtma yopilganda mijozga ketadigan xabar ostidagi yulduzchalar.
 * Notifications moduli ham ishlatadi — shuning uchun sof funksiya.
 */
export function ratingKeyboard(orderId: string) {
  // Har baho alohida qatorda, ma'nosi yozilgan, eng yaxshisi tepada
  // (2026-11-21; ilgari bitta qatorda «1⭐ … 5⭐» — «3» nimani bildirishi
  // noma'lum edi, tugmalar telefonda kichik edi). Bazada baho 1–5 qoladi;
  // «Shikoyatim bor» = 1.
  return {
    inline_keyboard: [5, 4, 3, 2, 1].map((n) => [
      {
        text:
          n > 1
            ? `${CUSTOMER_COPY.rateLabel(n)} ${'⭐'.repeat(n)}`
            : CUSTOMER_COPY.rateLabel(n),
        callback_data: `${RATE_CALLBACK_PREFIX}${orderId}:${n}`,
      },
    ]),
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
