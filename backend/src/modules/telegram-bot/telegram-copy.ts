/** Telegram HTML uchun matnni xavfsiz qilish. */
import { UserRole } from '../../common/enums';
import { ROLE_LABEL_UZ, staffBotCaps } from './telegram-role';

/** Web bildirishnomalari bilan bir xil segment ajratgich. */
export const NOTIFY_SEP = ' · ';

export function esc(text: string | null | undefined): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function title(emoji: string, text: string): string {
  return `${emoji} <b>${esc(text)}</b>`;
}

export function line(label: string, value: string): string {
  return `<b>${esc(label)}:</b> ${esc(value)}`;
}

/** Ikonkali maydon qatori (Ism / Lavozim / Korxona…). */
export function iconLine(emoji: string, label: string, value: string): string {
  return `${emoji} <b>${esc(label)}:</b> ${esc(value)}`;
}

/**
 * Hisob / muddat qatori — `:` o‘rniga `=` (qiymat tengligi aniqroq o‘qiladi).
 * Masalan: `🧾 Xizmatlar jami = 228 250 so‘m`
 */
export function iconEq(emoji: string, label: string, value: string): string {
  return `${emoji} <b>${esc(label)}</b> = ${esc(value)}`;
}

/**
 * Bo‘lim oralig‘i. Telegram ketma-ket `\n\n` ni yutadi; Hangul filler
 * (`ㅤ`) qator sifatida qoladi va chiziq/emoji shovqinisiz joy ochadi.
 */
export function sectionPad(): string {
  return '\u3164';
}

export function muted(text: string): string {
  return `<i>${esc(text)}</i>`;
}

export function bullet(text: string): string {
  return `• ${esc(text)}`;
}

/** Oddiy nuqta o‘rniga emoji bilan boyitilgan qator. */
export function iconBullet(emoji: string, text: string): string {
  return `${emoji} ${esc(text)}`;
}

/** Cleanet brendi sarlavhasi — chiziqsiz, faqat ikonka + nom. */
export function brandHeader(subtitle?: string | null): string[] {
  const lines = [title('🧺', 'Cleanet')];
  if (subtitle?.trim()) {
    lines.push(muted(subtitle.trim()));
  }
  return lines;
}

/** Segment matniga mos emoji (Mijoz:, Qarz:, Joy: …). */
export function emojiForFact(part: string): string {
  const p = part.trim().toLowerCase();
  if (p.startsWith('mijoz')) return '👤';
  if (p.startsWith('yaratgan') || p.startsWith('tayinladi') || p.startsWith('belgiladi'))
    return '✍️';
  if (p.startsWith('qarz') || p.startsWith('summa') || p.startsWith('to‘lov') || p.startsWith("to'lov"))
    return '💰';
  if (p.startsWith('tel') || p.startsWith('telefon')) return '📞';
  if (p.startsWith('joy') || p.startsWith('manzil') || p.startsWith('lokatsiya'))
    return '📍';
  if (p.startsWith('buyum')) return '🧺';
  if (p.startsWith('vaqt') || p.startsWith('muddat') || p.startsWith('sana'))
    return '📅';
  if (p.startsWith('haydovchi')) return '🚚';
  if (p.includes('oling') || p.includes('tayyorlang') || p.includes('qiling'))
    return '➡️';
  return '🔹';
}

/**
 * Tana matnini web’dagi ` · ` segmentlari bo‘yicha ikonkali qatorlarga ajratadi.
 */
export function formatNotifyBody(body: string): string {
  const trimmed = body.trim();
  if (!trimmed) return '';
  const parts = trimmed
    .split(/\s*·\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 1) return `${emojiForFact(trimmed)} ${esc(trimmed)}`;
  return parts.map((p) => iconBullet(emojiForFact(p), p)).join('\n');
}

export type StaffIdentityOpts = {
  fullName: string;
  role: UserRole;
  companyName?: string | null;
};

export const BTN = {
  HELP: 'Yordam',
  STATUS: 'Buyurtma holati',
  MY_ORDERS: 'Mening buyurtmalarim',
  SEARCH: 'Mijoz qidirish',
  CANCEL: 'Bekor qilish',
  SHARE_CONTACT: 'Kontaktni ulashish',
  SHARE_LOCATION: 'Joylashuvni yangilash',
  COMPANY_INFO: 'Aloqa',
  /** Xodim: mijoz lokatsiyasini yangilash oqimini boshlash */
  STAFF_LOCATION: 'Mijoz lokatsiyasi',
  SEND_LOCATION: 'Hozirgi joylashuv',
  /** Joyida yuvuvchi */
  ON_SITE_POOL: 'Ochiq navbat',
  ON_SITE_MY_TASKS: 'Mening vazifalarim',
} as const;

function staffCapabilityBullets(role: UserRole, mode: 'linked' | 'welcome'): string[] {
  const caps = staffBotCaps(role);
  const bullets: string[] = [];
  if (caps.notify) {
    bullets.push(
      iconBullet(
        '🔔',
        mode === 'linked'
          ? 'Ish bildirishnomalari shu chatga keladi'
          : 'Bildirishnomalar shu yerga keladi',
      ),
    );
  }
  if (caps.platform) {
    bullets.push(iconBullet('🛠', 'Platforma test xabari shu chatga keladi'));
    bullets.push(
      iconBullet('📡', 'Bot va webhook holati — Sozlamalar → Platforma'),
    );
  }
  if (caps.onSiteTasks) {
    bullets.push(
      iconBullet('🧽', '«Ochiq navbat» / «Mening vazifalarim» — joyida ish'),
    );
    bullets.push(
      iconBullet('➡️', 'Olish → yo‘lda → tugatish (yoki web /tasks)'),
    );
  }
  if (caps.location) {
    bullets.push(iconBullet('📍', '«Mijoz lokatsiyasi» — manzilni yangilash'));
  }
  if (caps.status) {
    bullets.push(iconBullet('📦', '«Buyurtma holati» — /status'));
  }
  if (caps.search) {
    bullets.push(
      iconBullet('🔎', '«Mijoz qidirish» — joriy lokatsiya / yangilash'),
    );
  }
  return bullets;
}

function staffIdentityBlock(opts: StaffIdentityOpts): string[] {
  const company = opts.companyName?.trim();
  return [
    title('👤', 'Sizning profilingiz'),
    '',
    iconLine('🧑', 'Ism', opts.fullName),
    iconLine('💼', 'Lavozim', ROLE_LABEL_UZ[opts.role]),
    ...(company ? [iconLine('🏢', 'Korxona', company)] : []),
  ];
}

export const COPY = {
  staffLinked: (fullName: string, role: UserRole, companyName?: string | null) => {
    const bullets = staffCapabilityBullets(role, 'linked');
    return [
      ...brandHeader('Gilam yuvish biznesini boshqarish'),
      '',
      title('✅', 'Akkaunt bog‘landi'),
      '',
      `Salom, <b>${esc(fullName)}</b>! Telegram hisobingiz Cleanet bilan ulandi.`,
      '',
      ...staffIdentityBlock({ fullName, role, companyName }),
      '',
      title('✨', 'Sizning imkoniyatlaringiz'),
      ...bullets,
      '',
      muted('Pastdagi menyu yoki /yordam — to‘liq yo‘riqnoma.'),
    ].join('\n');
  },

  staffWelcome: (
    fullName: string,
    role: UserRole,
    companyName?: string | null,
  ) => {
    const bullets = staffCapabilityBullets(role, 'welcome');
    const caps = staffBotCaps(role);
    const shown =
      bullets.length > 0
        ? bullets
        : caps.notify
          ? [iconBullet('🔔', 'Bildirishnomalar shu yerga keladi')]
          : [];
    return [
      ...brandHeader('Gilam yuvish biznesini boshqarish'),
      '',
      title('👋', 'Xush kelibsiz'),
      '',
      ...staffIdentityBlock({ fullName, role, companyName }),
      '',
      ...(shown.length
        ? [title('✨', 'Tezkor amallar'), ...shown, '']
        : []),
      muted('/yordam — to‘liq yo‘riqnoma · /start — shu kartani yangilash'),
    ].join('\n');
  },

  customerLinked: (fullName: string, companyName: string) =>
    [
      title('🧺', companyName),
      '',
      title('✅', 'Muvaffaqiyatli bog‘landi'),
      '',
      iconLine('👤', 'Mijoz', fullName),
      iconLine('🏢', 'Korxona', companyName),
      '',
      title('✨', 'Nima qilishingiz mumkin'),
      iconBullet('📦', '«Mening buyurtmalarim» — holat, summa, buyumlar'),
      iconBullet('📍', '«Joylashuvni yangilash» — manzilni yangilash'),
      iconBullet('📞', '«Aloqa» — telefon va manzil'),
      '',
      muted('Pastdagi menyudan foydalaning.'),
    ].join('\n'),

  customerAlreadyLinked: (
    companyName: string,
    opts?: { phone?: string | null; address?: string | null },
  ) =>
    [
      title('🧺', companyName),
      '',
      title('👋', 'Xush kelibsiz'),
      '',
      `Siz <b>${esc(companyName)}</b> mijozisiz.`,
      '',
      title('✨', 'Tezkor amallar'),
      iconBullet('📦', '«Mening buyurtmalarim» — joriy holat'),
      iconBullet('📍', '«Joylashuvni yangilash» — manzil'),
      iconBullet('📞', '«Aloqa» — telefon va manzil'),
      ...COPY.companyContactLines(companyName, opts?.phone, opts?.address),
    ].join('\n'),

  /**
   * Platforma: Cleanet brendi.
   * Korxona boti: korxona nomi (masalan «Abbos korxonasi»).
   */
  customerWelcome: (
    brandName: string,
    companyBot = false,
    opts?: { phone?: string | null; address?: string | null },
  ) =>
    [
      title('🧺', brandName),
      '',
      companyBot
        ? `<b>${esc(brandName)}</b> mijozlari uchun rasmiy yordamchi.`
        : 'Gilam va parda yuvish xizmati uchun rasmiy yordamchi.',
      '',
      title('🔗', 'Bog‘lanish'),
      iconBullet('📱', 'Telefon raqamingizni ulashing'),
      iconBullet('⌨️', 'Yoki raqamni yozib yuboring'),
      '',
      muted('Pastdagi tugmani bosing.'),
      ...(companyBot
        ? COPY.companyContactLines(brandName, opts?.phone, opts?.address)
        : []),
    ].join('\n'),

  /** Korxona telefon + manzil bloki (bo‘sh bo‘lsa hech narsa). */
  companyContactLines: (
    companyName: string,
    phone?: string | null,
    address?: string | null,
  ): string[] => {
    const phoneTrim = phone?.trim();
    const addressTrim = address?.trim();
    if (!phoneTrim && !addressTrim) return [];
    const lines = [
      '',
      title('📞', 'Aloqa'),
      iconLine('🏢', 'Korxona', companyName),
    ];
    if (phoneTrim) lines.push(iconLine('📱', 'Telefon', phoneTrim));
    if (addressTrim) lines.push(iconLine('📍', 'Manzil', addressTrim));
    return lines;
  },

  companyContactCard: (
    companyName: string,
    opts?: { phone?: string | null; address?: string | null },
  ) => {
    const phoneTrim = opts?.phone?.trim();
    const addressTrim = opts?.address?.trim();
    if (!phoneTrim && !addressTrim) {
      return [
        title('📞', 'Aloqa'),
        '',
        muted('Korxona telefoni yoki manzili hali kiritilmagan.'),
      ].join('\n');
    }
    return [
      title('📞', 'Aloqa'),
      '',
      iconLine('🏢', 'Korxona', companyName),
      ...(phoneTrim ? [iconLine('📱', 'Telefon', phoneTrim)] : []),
      ...(addressTrim ? [iconLine('📍', 'Manzil', addressTrim)] : []),
    ].join('\n');
  },

  staffHelp: (role: UserRole, companyName?: string | null) => {
    const caps = staffBotCaps(role);
    const company = companyName?.trim();
    const sections: string[] = [
      ...brandHeader(company ? `${company} · xodim yo‘riqnomasi` : 'Xodim yo‘riqnomasi'),
      '',
      title('📖', `${ROLE_LABEL_UZ[role]} — yo‘riqnoma`),
      '',
    ];
    if (caps.onSiteTasks) {
      sections.push(
        title('🧽', 'Joyida vazifalar'),
        iconBullet('📋', '«Ochiq navbat» — tayinlanmagan buyurtmalar'),
        iconBullet('🧺', '«Mening vazifalarim» — sizniki'),
        iconBullet('➡️', 'Olish → Yo‘ldaman → (webda ishni boshlash) → Tugatish'),
        iconBullet('💻', 'To‘liq forma (o‘lcham/to‘lov) — web /tasks'),
        '',
      );
    }
    if (caps.location) {
      sections.push(
        title('📍', 'Lokatsiya'),
        iconBullet('▶️', '«Mijoz lokatsiyasi» tugmasini bosing'),
        iconBullet('📌', 'Joylashuv yuboring yoki mijoznikini forward qiling'),
        iconBullet('🔎', 'Telefon/ism bilan mijozni tanlang'),
        '',
      );
    }
    if (caps.status) {
      sections.push(
        title('📦', 'Buyurtma'),
        iconBullet('🔢', '/status 1042 — holatni ko‘rish'),
        iconBullet('⌨️', 'Yoki «Buyurtma holati» tugmasi'),
        '',
      );
    }
    if (caps.search) {
      sections.push(
        title('🔎', 'Mijoz'),
        iconBullet('📱', '/mijoz +99890… yoki ism'),
        iconBullet('🗺️', 'Joriy lokatsiya — pin va Google Maps'),
        iconBullet('📍', 'Yangilash — yangi manzil yuborish'),
        '',
      );
    }
    if (caps.platform) {
      sections.push(
        title('🛠', 'Platforma'),
        iconBullet('✉️', 'Test xabar — Sozlamalar → Platforma → «Test xabar»'),
        iconBullet('📡', 'Bot va webhook holati o‘sha sahifada ko‘rinadi'),
        iconBullet('🏢', 'Buyurtma va mijoz so‘rovlari korxona xodimlari uchun'),
        '',
      );
    }
    if (caps.notify) {
      sections.push(
        iconBullet('🔔', 'Bildirishnomalar shu chatga keladi'),
        '',
      );
    }
    sections.push(muted('/bekor — joriy amalni to‘xtatish'));
    return sections.join('\n');
  },

  onSitePoolEmpty: () =>
    [
      title('📋', 'Ochiq navbat'),
      '',
      'Hozircha ochiq joyida buyurtma yo‘q.',
      muted('Yangi buyurtma chiqgach shu yerda ko‘rinadi.'),
    ].join('\n'),

  onSiteMyTasksEmpty: () =>
    [
      title('🧺', 'Mening vazifalarim'),
      '',
      'Hozircha sizga biriktirilgan faol vazifa yo‘q.',
      muted('Ochiq navbatdan yangi buyurtma oling.'),
    ].join('\n'),

  /** Tugma bosilgach — nima qilishni tushuntirish */
  staffAskLocation: () =>
    [
      title('📍', 'Mijoz lokatsiyasi'),
      '',
      'Endi joylashuvni yuboring:',
      '',
      bullet('«Hozirgi joylashuv» — o‘zingiz joyida bo‘lsangiz'),
      bullet('Yoki mijoz yuborgan lokatsiyani shu chatga forward qiling'),
      bullet('Yoki xaritadan pin tanlab yuboring'),
      '',
      muted('Keyin telefon yoki ism bilan mijozni tanlaysiz.'),
    ].join('\n'),

  customerHelp: (
    linked: boolean,
    opts?: {
      companyName?: string | null;
      companyPhone?: string | null;
      companyAddress?: string | null;
    },
  ) =>
    [
      title('📖', 'Mijoz uchun yo‘riqnoma'),
      '',
      linked
        ? [
            bullet('«Mening buyurtmalarim» — holat, summa, o‘lchamlar'),
            bullet('/buyurtmalar — xuddi shu'),
            bullet('Joylashuvni yangilang — manzil saqlanadi'),
            bullet('«Aloqa» — telefon va manzil'),
            bullet('/start — bog‘lanish holati'),
          ].join('\n')
        : [
            bullet('/start — bog‘lanishni boshlash'),
            bullet('Kontaktni ulashing yoki telefon yozing'),
          ].join('\n'),
      ...COPY.companyContactLines(
        opts?.companyName?.trim() || 'Korxona',
        opts?.companyPhone,
        opts?.companyAddress,
      ),
      '',
      muted(
        opts?.companyPhone?.trim()
          ? 'Savollar bo‘lsa, telefon orqali bog‘laning.'
          : 'Savollar bo‘lsa, korxonaning rasmiy Telegramiga yozing.',
      ),
    ].join('\n'),

  customerOrdersEmpty: () =>
    [
      title('📦', 'Buyurtmalar'),
      '',
      'Hozircha faol yoki yaqin buyurtma topilmadi.',
      muted('Yangi buyurtma ochilganda shu yerdan kuzatasiz.'),
    ].join('\n'),

  customerOrdersList: (lines: string[]) =>
    [
      title('📦', 'Mening buyurtmalarim'),
      '',
      ...lines.map((l) => bullet(l)),
      '',
      muted('Batafsil uchun quyidagi tugmani bosing.'),
    ].join('\n'),

  customerOrderNotFound: (num: number) =>
    [
      title('🔍', 'Topilmadi'),
      '',
      `<b>#${num}</b> buyurtma siznikiga tegishli emas yoki yo‘q.`,
    ].join('\n'),

  needCustomerLink: () =>
    [
      title('🔗', 'Avval bog‘laning'),
      '',
      'Buyurtmalarni ko‘rish uchun telefon orqali mijoz sifatida bog‘laning.',
      muted('/start — bog‘lanishni boshlash'),
    ].join('\n'),

  locationSavedCustomer: () =>
    [
      title('✅', 'Lokatsiya saqlandi'),
      '',
      'Rahmat! Manzilingiz yangilandi.',
      muted('Kerak bo‘lsa, istalgan vaqtda qayta yuborishingiz mumkin.'),
    ].join('\n'),

  locationAskCustomer: () =>
    [
      title('📍', 'Lokatsiya qabul qilindi'),
      '',
      'Endi mijozni toping: telefon raqami yoki ism yozing.',
      '',
      muted('Namuna: +998901234567 yoki Alisher'),
    ].join('\n'),

  locationUpdatedStaff: (fullName: string, phone: string) =>
    [
      title('✅', 'Lokatsiya yangilandi'),
      '',
      line('Mijoz', fullName),
      line('Telefon', phone),
    ].join('\n'),

  orderStatus: (
    orderNumber: number,
    status: string,
    customerName: string,
    phone: string,
  ) =>
    [
      ...brandHeader(),
      '',
      title('📦', `Buyurtma #${orderNumber}`),
      '',
      iconLine('📊', 'Holat', status),
      iconLine('👤', 'Mijoz', customerName),
      iconLine('📱', 'Telefon', phone),
      '',
      muted('Batafsil — web yoki mobil ilovada.'),
    ].join('\n'),

  orderNotFound: (num: number) =>
    [
      title('🔍', 'Topilmadi'),
      '',
      `<b>#${num}</b> buyurtma shu korxonada yo‘q.`,
      muted('Raqamni tekshirib, qayta urinib ko‘ring.'),
    ].join('\n'),

  askOrderNumber: () =>
    [
      title('📦', 'Buyurtma holati'),
      '',
      'Buyurtma raqamini yuboring.',
      muted('Namuna: 1042'),
    ].join('\n'),

  askCustomerQuery: () =>
    [
      title('🔎', 'Mijoz qidirish'),
      '',
      'Telefon raqami yoki ism yuboring.',
      muted('Namuna: +998901234567'),
    ].join('\n'),

  customersFound: (lines: string[]) =>
    [title('🔎', 'Natija'), '', ...lines.map((l) => bullet(l))].join('\n'),

  pickCustomer: () =>
    [
      title('👤', 'Mijozni tanlang'),
      '',
      muted('Quyidagi ro‘yxatdan birini bosing.'),
    ].join('\n'),

  pickCustomerForLocation: () =>
    [
      title('📍', 'Mijoz lokatsiyasi'),
      '',
      'Mijozni tanlang:',
      bullet('🗺️ Joriy — saqlangan pin va xarita'),
      bullet('📍 Yangilash — yangi lokatsiya yuborasiz'),
    ].join('\n'),

  customerLocationCard: (
    fullName: string,
    phone: string,
    hasLocation: boolean,
  ) =>
    [
      title('👤', fullName),
      line('Telefon', phone),
      line('Joylashuv', hasLocation ? 'Saqlangan' : 'Hali yo‘q'),
    ].join('\n'),

  customerLocationMissing: (fullName: string, phone: string) =>
    [
      title('📍', 'Joylashuv yo‘q'),
      '',
      line('Mijoz', fullName),
      line('Telefon', phone),
      '',
      muted('Yangilash tugmasi bilan manzilni qo‘shishingiz mumkin.'),
    ].join('\n'),

  customerCurrentLocation: (fullName: string, phone: string) =>
    [
      title('🗺️', 'Joriy joylashuv'),
      '',
      line('Mijoz', fullName),
      line('Telefon', phone),
      '',
      muted('Pastdagi pin — saqlangan manzil.'),
    ].join('\n'),

  staffAskLocationForCustomer: (fullName: string, phone: string) =>
    [
      title('📍', 'Joylashuv yuboring'),
      '',
      line('Mijoz', fullName),
      line('Telefon', phone),
      '',
      bullet('«Hozirgi joylashuv» — o‘zingiz joyida bo‘lsangiz'),
      bullet('Yoki mijoz lokatsiyasini forward qiling'),
      bullet('Yoki xaritadan pin tanlab yuboring'),
    ].join('\n'),

  pickCompany: () =>
    [
      title('🏢', 'Korxonani tanlang'),
      '',
      'Bir nechta korxonada topildingiz. Qaysi biriga bog‘laysiz?',
    ].join('\n'),

  cancelled: () =>
    [title('↩️', 'Bekor qilindi'), '', muted('Yangi amalni menyudan boshlang.')].join(
      '\n',
    ),

  unknown: () =>
    [
      title('🤔', 'Tushunmadim'),
      '',
      'Menyudan tanlang yoki /yordam yuboring.',
    ].join('\n'),

  needLink: () =>
    [
      title('🔗', 'Avval bog‘laning'),
      '',
      '/start buyrug‘ini yuboring, so‘ng lokatsiya yuboring.',
    ].join('\n'),

  staffUsePlatformBot: () =>
    [
      title('👷', 'Xodim boti'),
      '',
      'Xodim funksiyalari Cleanet platforma botida.',
      muted('Korxona boti faqat mijozlar uchun.'),
    ].join('\n'),

  useCompanyBot: (
    companyName: string,
    botUsername: string | null | undefined,
    deepLink: string | null,
  ) =>
    [
      title('🏢', companyName),
      '',
      'Bu korxona o‘z Telegram botidan foydalanadi.',
      botUsername
        ? line('Bot', `@${botUsername.replace(/^@/, '')}`)
        : '',
      deepLink ? `\n<a href="${esc(deepLink)}">Botni ochish</a>` : '',
      '',
      muted('Buyurtma holati va lokatsiya — shu botda.'),
    ]
      .filter(Boolean)
      .join('\n'),

  useCompanyBotsList: (lines: string[]) =>
    [
      title('🏢', 'Korxona botlari'),
      '',
      'Bu raqam korxonalarda topildi — ular o‘z botidan foydalanadi:',
      '',
      ...lines.map((l) => bullet(l)),
      '',
      muted('Kerakli botni ochib /start qiling.'),
    ].join('\n'),

  phoneInvalid: () =>
    [
      title('📱', 'Telefon aniqlanmadi'),
      '',
      'Format: <code>+998 XX XXX XX XX</code>',
    ].join('\n'),

  phoneNotFound: (
    phone: string,
    opts?: {
      companyName?: string | null;
      companyPhone?: string | null;
      companyAddress?: string | null;
    },
  ) =>
    [
      title('🔍', 'Mijoz topilmadi'),
      '',
      `<code>${esc(phone)}</code> raqami bazada yo‘q.`,
      '',
      muted('Avval korxonaga murojaat qiling — sizni ro‘yxatga olsinlar.'),
      ...COPY.companyContactLines(
        opts?.companyName?.trim() || 'Korxona',
        opts?.companyPhone,
        opts?.companyAddress,
      ),
    ].join('\n'),

  customerNotFoundSearch: () =>
    [
      title('🔍', 'Natija yo‘q'),
      '',
      'Boshqa telefon yoki ism bilan qayta urinib ko‘ring.',
    ].join('\n'),

  staffOnly: () =>
    [
      title('🔒', 'Faqat xodimlar'),
      '',
      muted('Bu amal korxona xodimlari uchun.'),
    ].join('\n'),

  featureDenied: () =>
    [
      title('🔒', 'Ruxsat yo‘q'),
      '',
      'Bu amal sizning rolingiz uchun ochilmagan.',
      muted('/yordam — mavjud buyruqlar.'),
    ].join('\n'),

  sessionExpired: () =>
    [
      title('⏱', 'Vaqt tugadi'),
      '',
      'Lokatsiyani qayta yuboring yoki menyudan boshlang.',
    ].join('\n'),

  testMessage: () =>
    [
      ...brandHeader('Platforma sog‘ligi'),
      '',
      title('✅', 'Test muvaffaqiyatli'),
      '',
      'Cleanet boti va webhook ishlayapti.',
      '',
      muted('Bu xabar Sozlamalar → Platforma → «Test xabar» dan yuborildi.'),
    ].join('\n'),

  keyboardClosed: () => muted('Klaviatura yopildi…'),

  accountTaken: () =>
    [
      title('⚠️', 'Band akkaunt'),
      '',
      'Bu Telegram akkaunt boshqa mijozga bog‘langan.',
    ].join('\n'),

  customerMissing: () =>
    [title('🔍', 'Mijoz topilmadi'), '', muted('Qayta urinib ko‘ring.')].join(
      '\n',
    ),

  locationDataMissing: () =>
    [
      title('📍', 'Lokatsiya yo‘q'),
      '',
      'Lokatsiyani qayta yuboring.',
    ].join('\n'),

  sessionMissing: () =>
    [
      title('⏱', 'Sessiya yo‘q'),
      '',
      'Lokatsiyani qayta yuboring yoki /mijoz dan boshlang.',
    ].join('\n'),

  forbidden: () =>
    [title('🔒', 'Ruxsat yo‘q'), '', muted('Bu amal uchun huquqingiz yo‘q.')].join(
      '\n',
    ),

  customerWrongCompany: () =>
    [
      title('🔍', 'Mijoz topilmadi'),
      '',
      muted('Boshqa korxonaga tegishli yoki o‘chirilgan.'),
    ].join('\n'),

  staffLinkInvalid: () =>
    [
      ...brandHeader(),
      '',
      title('🔗', 'Havola yaroqsiz'),
      '',
      'Bog‘lash havolasi muddati o‘tgan yoki ishlatilgan.',
      muted('Cleanet → Profil dan yangi Telegram havolasini oling.'),
    ].join('\n'),

  /** Parol tiklash OTP (Telegram HTML). */
  otpPasswordReset: (code: string, ttlMin: number, fullName?: string | null) =>
    [
      ...brandHeader('Hisob xavfsizligi'),
      '',
      title('🔐', 'Parolni tiklash'),
      '',
      ...(fullName?.trim()
        ? [iconBullet('👋', `Salom, ${fullName.trim()}!`), '']
        : []),
      iconBullet('🔑', 'Hisobingiz parolini tiklash uchun kod:'),
      '',
      `<code>${esc(code)}</code>`,
      '',
      iconBullet('⏱', `${ttlMin} daqiqa amal qiladi`),
      iconBullet('🛡', 'Kodni hech kimga bermang'),
    ].join('\n'),

  staffChatTaken: () =>
    [
      title('⚠️', 'Band akkaunt'),
      '',
      'Bu Telegram akkaunt boshqa xodimga bog‘langan.',
    ].join('\n'),

  staffUserMissing: () =>
    [
      title('🔍', 'Foydalanuvchi topilmadi'),
      '',
      muted('Hisob faol emas yoki o‘chirilgan.'),
    ].join('\n'),

  /**
   * Bildirishnoma kartasi (HTML).
   * Web’dagi ` · ` segmentlari Telegramda ikonkali qatorlarga ajraladi.
   */
  notify: (
    companyName: string | null,
    heading: string,
    body?: string | null,
    emoji = '🔔',
  ) => {
    const brand = companyName?.trim() || 'Cleanet';
    const bodyBlock = body?.trim() ? formatNotifyBody(body) : '';
    return [
      title('🧺', brand),
      '',
      title(emoji, heading),
      ...(bodyBlock ? ['', bodyBlock] : []),
    ].join('\n');
  },
} as const;
