/**
 * Mijozga SMS — faqat QAT'IY shablonlar.
 *
 * Eskiz har matnni moderatsiyadan o'tkazadi («Mening matnlarim»): ruxsat
 * berilgan shablondan farq qilgan SMS rad etiladi. Shuning uchun mijozga
 * SMS router yig'adigan erkin matn (sarlavha + faktlar + izoh) EMAS — shu
 * faylda yozilgan jumlalar, o'zgaradigani faqat korxona nomi, buyurtma
 * raqami, sana, telefon, summa. Ro'yxatda yo'q tur SMS bilan KETMAYDI
 * (`SmsChannel` `meta.smsKind` siz xabarni tashlaydi).
 *
 * Eskiz yo'riqnomasi: moderatsiyaga matn ASL ko'rinishida beriladi
 * (maska — `{raqam}`, `#NAME#` — EMAS; o'zgaruvchi joylarni moderator
 * o'zi belgilaydi), shuning uchun namunalar haqiqiy SMS'dek yoziladi.
 * Tasdiqlash kodli SMS'da resurs nomi va kod NIMA uchun ekani bo'lishi
 * SHART (operatorlar qabul qilmaydi).
 *
 * Buyurtma raqami SMS'da «#12434» va gap boshida (rahbar qarori,
 * 2026-11-25) — interfeysdagi «№ 12» qoidasidan ATAYLAB istisno: «№»
 * butun SMS'ni UCS-2 ga o'tkazib (70 belgi) narxni ikki baravar qilardi.
 * Xodim ismi yozilmaydi — «haydovchimiz», «yuvuvchimiz»; telefon faqat
 * «yo'lga chiqdi» xabarida (mijoz kelayotgan odam bilan gaplashsin).
 * Matn faqat GSM belgilari: lotin, tutuq ASCII `'`, chiziq `-`.
 */

export type CustomerSmsKind =
  | 'on_way'
  | 'ready'
  | 'pickup_reminder'
  | 'debt'
  /** Olib ketish / yuvuvchi kelishi / yetkazish VAQTI belgilandi yoki o'zgardi. */
  | 'schedule'
  /** Haydovchi manzilga borib mijozni topa olmadi. */
  | 'visit_failed'
  | 'cancelled'
  /** Buyurtma topshirildi — jami, to'langani, qarz. */
  | 'done'
  /** To'lov qabul qilindi (Click, oldindan to'lov, qarz to'lovi). */
  | 'paid'
  | 'refund'
  /** Kabinetga brauzerdan kirish kodi — mijozning O'Z so'rovi bilan. */
  | 'login_code'
  /** Kabinetda asosiy raqam almashtirildi — ESKI raqamga ogohlantirish. */
  | 'phone_changed';

export const CUSTOMER_SMS_KINDS: readonly CustomerSmsKind[] = [
  'on_way',
  'ready',
  'pickup_reminder',
  'debt',
  'schedule',
  'visit_failed',
  'cancelled',
  'done',
  'paid',
  'refund',
  'login_code',
  'phone_changed',
];

/**
 * SMS guruhlari — korxona ulardan tanlaydi (har SMS pul). Har tur BITTA
 * guruhda; guruhi tanlanmagan tur yuborilmaydi.
 */
export const CUSTOMER_SMS_GROUPS = {
  order: ['on_way', 'ready', 'pickup_reminder', 'visit_failed', 'cancelled', 'done'],
  schedule: ['schedule'],
  money: ['paid', 'refund', 'debt'],
  codes: ['login_code', 'phone_changed'],
} as const satisfies Record<string, readonly CustomerSmsKind[]>;

export type CustomerSmsGroup = keyof typeof CUSTOMER_SMS_GROUPS;

export const CUSTOMER_SMS_GROUP_KEYS = Object.keys(
  CUSTOMER_SMS_GROUPS,
) as CustomerSmsGroup[];

export function smsGroupOf(kind: CustomerSmsKind): CustomerSmsGroup {
  return CUSTOMER_SMS_GROUP_KEYS.find((g) =>
    (CUSTOMER_SMS_GROUPS[g] as readonly string[]).includes(kind),
  ) as CustomerSmsGroup;
}

/** Bazadagi qiymat → amaldagi guruhlar (`null` — hammasi). */
export function enabledSmsGroups(stored: unknown): CustomerSmsGroup[] {
  if (!Array.isArray(stored)) return [...CUSTOMER_SMS_GROUP_KEYS];
  return CUSTOMER_SMS_GROUP_KEYS.filter((g) => stored.includes(g));
}

export function isCustomerSmsKind(v: unknown): v is CustomerSmsKind {
  return typeof v === 'string' && (CUSTOMER_SMS_KINDS as string[]).includes(v);
}

/** Korxona nomi SMS'da ko'pi bilan shuncha belgi (SMS qisqa qolsin). */
export const SMS_COMPANY_MAX = 24;

/**
 * Har qanday qiymatni Eskiz lotin to'plamiga keltirish (Eskiz tavsiyasi:
 * «» → "", — → -, № → No, … → ...; tutuq → `'`, NBSP → bo'shliq). Bitta
 * shunday belgi butun SMS'ni Unicode (70 belgi) tarifiga o'tkazardi.
 */
export function smsPlain(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/[‘’ʻʼ`]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/[«»“”„]/g, '"')
    .replace(/…/g, '...')
    .replace(/№\s*/g, 'No ')
    .replace(/[~|]/g, '-')
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function smsCompanyName(name: string | null | undefined): string {
  const clean = smsPlain(name);
  if (!clean) return 'Cleanet';
  return clean.length > SMS_COMPANY_MAX
    ? clean.slice(0, SMS_COMPANY_MAX).trimEnd()
    : clean;
}

/**
 * SMS'dagi korxona nomi: korxona bergan qisqa nom (`companies.sms_name`),
 * bo'lmasa asosiy nom (u 24 belgidan uzun bo'lsa qirqiladi — «Cleanet gilam
 * yuvish kor»). Kod shabloni ham SHU nom bilan (Eskiz'da qotiriladi).
 */
export function smsSenderName(
  c: { name?: string | null; smsName?: string | null } | null | undefined,
): string | null {
  return c?.smsName?.trim() || c?.name || null;
}

/** Qisqa nom — faqat lotin harflari, raqam, bo'shliq va oddiy belgilar (1 SMS tarifi). */
export function isValidSmsName(name: string): boolean {
  const clean = smsPlain(name);
  return (
    clean.length >= 2 &&
    clean.length <= SMS_COMPANY_MAX &&
    /^[A-Za-z0-9][A-Za-z0-9 '.&-]*$/.test(clean)
  );
}

const head = (company: string | null | undefined) =>
  `${smsCompanyName(company)}:`;

/** Buyurtma raqami SMS'da: «#12434» (yuqoridagi izoh — ataylab «№» emas). */
export function smsOrderNo(n: number | string): string {
  return '#' + String(n);
}

const tel = (phone: string | null | undefined) =>
  phone?.trim() ? ` Tel: ${smsPlain(phone)}` : '';

/** Summa SMS uchun: «150 000» (oddiy bo'shliq, tiyinsiz, valyuta shablonda). */
export function smsAmount(value: number | string | null | undefined): string {
  const n = Math.round(Number(value ?? 0));
  return String(Number.isFinite(n) ? n : 0).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ' ',
  );
}

const som = (value: number | string | null | undefined) =>
  `${smsAmount(value)} so'm`;

/**
 * Xodim yo'lga chiqdi. Olib ketishda — gilamni olish uchun, joyida
 * yuvishda — manzilga, yetkazishda — to'lanadigan summa bilan (pulni
 * tayyorlasin).
 */
export function smsOnWay(p: {
  company: string | null;
  orderNumber: number | string;
  leg: 'pickup' | 'on_site' | 'delivery';
  phone?: string | null;
  due?: number | null;
}): string {
  const no = smsOrderNo(p.orderNumber);
  if (p.leg === 'on_site') {
    return `${head(p.company)} ${no} buyurtmangiz bo'yicha yuvuvchimiz manzilingizga yo'lga chiqdi.${tel(p.phone)}`;
  }
  if (p.leg === 'delivery') {
    const pay = p.due && p.due > 0 ? ` To'lov: ${som(p.due)}.` : '';
    return `${head(p.company)} ${no} buyurtmangiz yo'lda, haydovchimiz tez orada yetib boradi.${pay}${tel(p.phone)}`;
  }
  return `${head(p.company)} ${no} buyurtmangiz bo'yicha haydovchimiz buyumlaringizni olib ketish uchun yo'lga chiqdi.${tel(p.phone)}`;
}

export function smsReady(p: {
  company: string | null;
  orderNumber: number | string;
  selfPickup: boolean;
  due?: number | null;
}): string {
  const no = smsOrderNo(p.orderNumber);
  if (!p.selfPickup) {
    return `${head(p.company)} ${no} buyurtmangiz tayyor. Yetkazish vaqtini kelishish uchun siz bilan bog'lanamiz.`;
  }
  const pay =
    p.due && p.due > 0 ? ` To'lov: ${som(p.due)}.` : " To'lov qilingan.";
  return `${head(p.company)} ${no} buyurtmangiz tayyor, olib ketishingiz mumkin.${pay}`;
}

export function smsPickupReminder(p: {
  company: string | null;
  orderNumber: number | string;
  stage: 'prior' | 'today';
}): string {
  const day = p.stage === 'prior' ? 'Ertaga' : 'Bugun';
  return `${head(p.company)} ${smsOrderNo(p.orderNumber)} buyurtmangiz tayyor va sizni kutmoqda. ${day} olib ketishingiz mumkin.`;
}

/** `amount` — tayyor yozilgan son («150 000»), valyuta shablonda. */
export function smsDebt(p: {
  company: string | null;
  amount: string;
  stage: 'prior' | 'today';
}): string {
  const day = p.stage === 'prior' ? 'ertaga' : 'bugun';
  return `${head(p.company)} eslatma - qarzingiz ${p.amount} so'm, to'lash muddati ${day}.`;
}

/** Vaqt belgilandi / o'zgardi. `when` — tayyor matn («ertaga, 14:00-17:00»). */
export function smsSchedule(p: {
  company: string | null;
  orderNumber: number | string;
  what: 'pickup' | 'on_site' | 'delivery';
  changed: boolean;
  when: string;
}): string {
  const subject =
    p.what === 'pickup'
      ? 'olib ketish vaqti'
      : p.what === 'on_site'
        ? 'yuvuvchi kelish vaqti'
        : 'yetkazish vaqti';
  const verb = p.changed ? "o'zgardi" : 'belgilandi';
  return `${head(p.company)} ${smsOrderNo(p.orderNumber)} buyurtmangiz bo'yicha ${subject} ${verb}: ${smsPlain(p.when)}.`;
}

export function smsVisitFailed(p: {
  company: string | null;
  orderNumber: number | string;
}): string {
  return `${head(p.company)} ${smsOrderNo(p.orderNumber)} buyurtmangiz bo'yicha haydovchimiz sizni manzilda topa olmadi. Yangi vaqtni kelishish uchun siz bilan bog'lanamiz.`;
}

export function smsCancelled(p: {
  company: string | null;
  orderNumber: number | string;
}): string {
  return `${head(p.company)} ${smsOrderNo(p.orderNumber)} buyurtmangiz bekor qilindi. Savol bo'lsa, bizga qo'ng'iroq qiling.`;
}

/**
 * Buyurtma topshirildi. Qarz bo'lsa — jami, to'langani, qarz va muddat
 * (`due` — tayyor sana matni); qarzsiz — to'liq to'langani.
 */
export function smsDone(p: {
  company: string | null;
  orderNumber: number | string;
  total: number;
  paid: number;
  debt: number;
  due?: string | null;
}): string {
  const no = smsOrderNo(p.orderNumber);
  if (p.debt > 0) {
    const paid = p.paid > 0 ? `, to'landi ${som(p.paid)}` : '';
    const due = p.due ? `, to'lash muddati ${smsPlain(p.due)}` : '';
    return `${head(p.company)} ${no} buyurtmangiz topshirildi. Jami ${som(p.total)}${paid}, qarz ${som(p.debt)}${due}.`;
  }
  const total = p.total > 0 ? ` Jami ${som(p.total)}, to'liq to'langan.` : '';
  return `${head(p.company)} ${no} buyurtmangiz topshirildi.${total} Xizmatimizdan foydalanganingiz uchun rahmat.`;
}

export function smsPaid(p: {
  company: string | null;
  orderNumber: number | string;
  amount: number | string;
  paidFor: 'payment' | 'advance' | 'debt';
}): string {
  const what =
    p.paidFor === 'advance'
      ? "oldindan to'lov"
      : p.paidFor === 'debt'
        ? "qarz to'lovi"
        : "to'lov";
  return `${head(p.company)} ${smsOrderNo(p.orderNumber)} buyurtmangiz uchun ${som(p.amount)} ${what} qabul qilindi.`;
}

export function smsRefund(p: {
  company: string | null;
  orderNumber: number | string;
  amount: number | string;
}): string {
  return `${head(p.company)} ${smsOrderNo(p.orderNumber)} buyurtmangiz bo'yicha ${som(p.amount)} sizga qaytarildi.`;
}

/**
 * Kabinetga kirish kodi. Eskiz yo'riqnomasi (2-band): resurs nomi va kod
 * NIMA uchun ekani yozilishi shart. Matn Eskiz bilan kelishilgan
 * (2026-11-27): «<korxona> ilovasiga kirish uchun tasdiqlash kodi …» —
 * BITTA platforma shabloni, korxona nomi o'zgaruvchan qism (izohda
 * aytiladi). Ikki nuqta va WebOTP qatori YO'Q — kelishilgan matnga aynan
 * mos bo'lsin. Bu Cleanet'ning O'Z kodi (shartnoma 4.1.6), faqat GSM.
 */
export function smsLoginCode(p: { company: string | null; code: string }): string {
  return `${smsCompanyName(p.company)} ilovasiga kirish uchun tasdiqlash kodi ${p.code}. Kodni hech kimga bermang.`;
}

/** Raqamning oxiri SMS uchun: «**-45-67» (to'liq raqam begona odamga ketmaydi). */
export function smsPhoneTail(phone: string | null | undefined): string {
  const d = (phone ?? '').replace(/\D/g, '');
  if (d.length < 4) return '**';
  return `**-${d.slice(-4, -2)}-${d.slice(-2)}`;
}

/**
 * Kabinetda asosiy raqam almashtirildi — ESKI raqamga (hisob o'g'irlanishidan
 * himoya: egasi bilmagan almashtirishni darhol sezsin). Yangi raqam to'liq
 * emas, oxiri bilan.
 */
export function smsPhoneChanged(p: {
  company: string | null;
  newPhone: string | null;
  /** Korxonaning mijozlar uchun raqami (`smsContactPhone`). */
  contactPhone: string;
}): string {
  // «… ilovasidagi hisobingiz» — kirish kodi SMS'i bilan bir uslub (rahbar
  // tanlagan, 2026-11-30): yolg'iz «hisobingiz» qaysi hisob ekanini aytmasdi.
  // Qayerga qo'ng'iroq qilish — raqam bilan (rahbar, 2026-12-04): «bizga»
  // degan so'z raqamsiz bo'lib, mijoz kimga qo'ng'iroq qilishni bilmasdi.
  return `${smsCompanyName(p.company)} ilovasidagi hisobingiz raqami ${smsPhoneTail(p.newPhone)} ga almashtirildi. Bu siz bo'lmasangiz, ${smsPlain(p.contactPhone)} raqamiga qo'ng'iroq qiling.`;
}

/**
 * Korxonaning mijozlarga beriladigan raqami: bot «Aloqa» dagi raqam, u
 * bo'lmasa korxona asosiy raqami. Ikkalasi ham yo'q — `null`.
 */
export function smsContactPhone(
  c: { phone?: string | null; customerPhone?: string | null } | null | undefined,
): string | null {
  return c?.customerPhone?.trim() || c?.phone?.trim() || null;
}

/** O'zgaruvchan qism turi — ekranda rang, Eskiz izohida nom. */
export type SmsSampleVarKind =
  | 'company'
  | 'order'
  | 'phone'
  | 'phone_tail'
  | 'amount'
  | 'date'
  | 'code'
  | 'domain';

const VAR_LABEL_UZ: Record<SmsSampleVarKind, string> = {
  company: 'korxona nomi',
  order: 'buyurtma raqami',
  phone: 'telefon',
  phone_tail: 'raqam oxiri',
  amount: 'summa',
  date: 'sana va vaqt',
  code: 'kod',
  domain: 'sayt domeni',
};

export interface SmsSample {
  kind: CustomerSmsKind | 'password_reset';
  /** Bir turning qaysi holati (ekranda nom) — masalan `on_way.delivery_due`. */
  variant: string;
  text: string;
  /** Matnda uchragan o'zgaruvchan qismlar (uchrash tartibida). */
  vars: { kind: SmsSampleVarKind; value: string }[];
  /**
   * Eskiz kabinetidagi «Izoh kiritish» maydoni uchun tayyor jumla. Shablon
   * FAQAT kabinetdan qo'shiladi (2026-12-02): Eskiz API izohni jimgina
   * tashlaydi va moderator korxona nomini o'zgarmas deb tasdiqlaydi.
   */
  note: string;
}

/**
 * Namunaga o'zgaruvchan qismlarni belgilash. Eskiz'ga matn ASL holida
 * ketadi (maskasiz); bu ro'yxat faqat ekranda rang bilan ko'rsatish va
 * moderatorga izoh uchun.
 */
export function annotateSmsSample(
  kind: SmsSample['kind'],
  text: string,
  values: [SmsSampleVarKind, string][],
  variant: string = kind,
): SmsSample {
  const vars = values
    .filter(([, v]) => v && text.includes(v))
    // Har uchrash alohida («Jami 280 000 so'm, qarz 280 000 so'm»).
    .flatMap(([k, v]) => {
      const found: { kind: SmsSampleVarKind; value: string; at: number }[] = [];
      for (let at = text.indexOf(v); at >= 0; at = text.indexOf(v, at + v.length)) {
        found.push({ kind: k, value: v, at });
      }
      return found;
    })
    .sort((a, b) => a.at - b.at || b.value.length - a.value.length)
    // «50 000 so'm» «150 000 so'm» ichida ham topiladi — ustma-ust tushgani tashlanadi.
    .filter((v, i, all) => all.slice(0, i).every((p) => p.at + p.value.length <= v.at))
    .map(({ kind: k, value }) => ({ kind: k, value }));
  const named = [...new Set(vars.map((v) => `${VAR_LABEL_UZ[v.kind]} (${v.value})`))];
  // Korxona nomi bor matnda moderatorga NEGA o'zgarishi aytiladi (Eskiz
  // bilan kelishilgan, 2026-11-27): aks holda «bu joyni o'zgartirib bo'lmaydi»
  // deb rad etadi.
  const why = vars.some((v) => v.kind === 'company')
    ? " Cleanet — gilam yuvish korxonalari uchun SaaS platforma: har bir korxonaning o'z mijoz ilovasi bor, shuning uchun SMS shu korxona nomi bilan boshlanadi."
    : '';
  const note = named.length
    ? `O'zgaruvchan qismlar: ${named.join(', ')}. Qolgan matn o'zgarmaydi.${why}`
    : '';
  return { kind, variant, text, vars, note };
}

export function customerSmsTemplateSamples(): SmsSample[] {
  const company = 'EcoWash Navoiy';
  const orderNumber = 12434;
  const phone = '+998901234567';
  const values: [SmsSampleVarKind, string][] = [
    ['company', company],
    ['order', smsOrderNo(orderNumber)],
    ['phone', phone],
    ['phone_tail', smsPhoneTail(phone)],
    ...["268 000 so'm", "280 000 so'm", "260 000 so'm", "150 000 so'm", "100 000 so'm", "50 000 so'm", "20 000 so'm"].map(
      (v): [SmsSampleVarKind, string] => ['amount', v],
    ),
    ...['Ertaga, 14:00-17:00', '27-noyabr, kun davomida', 'Ertaga 10:00', 'Bugun 15:00', 'Bugun, 14:00 gacha', 'Ertaga, 10:00-13:00', '20-dekabr'].map(
      (v): [SmsSampleVarKind, string] => ['date', v],
    ),
    ['code', '4812'],
    ['code', '2059'],
  ];
  const raw: { kind: CustomerSmsKind; v: string; text: string }[] = [
    { v: 'pickup', kind: 'on_way', text: smsOnWay({ company, orderNumber, leg: 'pickup', phone }) },
    { v: 'on_site', kind: 'on_way', text: smsOnWay({ company, orderNumber, leg: 'on_site', phone }) },
    { v: 'delivery_due', kind: 'on_way', text: smsOnWay({ company, orderNumber, leg: 'delivery', phone, due: 268000 }) },
    { v: 'delivery', kind: 'on_way', text: smsOnWay({ company, orderNumber, leg: 'delivery', phone }) },
    { v: 'self_due', kind: 'ready', text: smsReady({ company, orderNumber, selfPickup: true, due: 268000 }) },
    { v: 'self_paid', kind: 'ready', text: smsReady({ company, orderNumber, selfPickup: true }) },
    { v: 'delivery', kind: 'ready', text: smsReady({ company, orderNumber, selfPickup: false }) },
    { v: 'prior', kind: 'pickup_reminder', text: smsPickupReminder({ company, orderNumber, stage: 'prior' }) },
    { v: 'today', kind: 'pickup_reminder', text: smsPickupReminder({ company, orderNumber, stage: 'today' }) },
    { v: 'prior', kind: 'debt', text: smsDebt({ company, amount: '150 000', stage: 'prior' }) },
    { v: 'today', kind: 'debt', text: smsDebt({ company, amount: '150 000', stage: 'today' }) },
    { v: 'pickup_set', kind: 'schedule', text: smsSchedule({ company, orderNumber, what: 'pickup', changed: false, when: 'Ertaga, 14:00-17:00' }) },
    { v: 'pickup_changed', kind: 'schedule', text: smsSchedule({ company, orderNumber, what: 'pickup', changed: true, when: '27-noyabr, kun davomida' }) },
    { v: 'on_site_set', kind: 'schedule', text: smsSchedule({ company, orderNumber, what: 'on_site', changed: false, when: 'Ertaga 10:00' }) },
    { v: 'on_site_changed', kind: 'schedule', text: smsSchedule({ company, orderNumber, what: 'on_site', changed: true, when: 'Bugun 15:00' }) },
    { v: 'delivery_set', kind: 'schedule', text: smsSchedule({ company, orderNumber, what: 'delivery', changed: false, when: 'Bugun, 14:00 gacha' }) },
    { v: 'delivery_changed', kind: 'schedule', text: smsSchedule({ company, orderNumber, what: 'delivery', changed: true, when: 'Ertaga, 10:00-13:00' }) },
    { v: 'default', kind: 'visit_failed', text: smsVisitFailed({ company, orderNumber }) },
    { v: 'default', kind: 'cancelled', text: smsCancelled({ company, orderNumber }) },
    { v: 'paid', kind: 'done', text: smsDone({ company, orderNumber, total: 280000, paid: 280000, debt: 0 }) },
    { v: 'debt_due', kind: 'done', text: smsDone({ company, orderNumber, total: 280000, paid: 20000, debt: 260000, due: '20-dekabr' }) },
    { v: 'debt', kind: 'done', text: smsDone({ company, orderNumber, total: 280000, paid: 0, debt: 280000 }) },
    { v: 'payment', kind: 'paid', text: smsPaid({ company, orderNumber, amount: 150000, paidFor: 'payment' }) },
    { v: 'advance', kind: 'paid', text: smsPaid({ company, orderNumber, amount: 50000, paidFor: 'advance' }) },
    { v: 'debt', kind: 'paid', text: smsPaid({ company, orderNumber, amount: 100000, paidFor: 'debt' }) },
    { v: 'default', kind: 'refund', text: smsRefund({ company, orderNumber, amount: 50000 }) },
  ];
  return [
    ...raw.map((r) =>
      annotateSmsSample(r.kind, r.text, values, `${r.kind}.${r.v}`),
    ),
    // Kod SMS'lari — «Cleanet» nomi bilan (tasdiqlanmagan korxona uchun);
    // korxonaning o'z matni `GET platform/sms/templates/companies` da.
    ...codeSmsSamples(null),
  ];
}

/**
 * Eskiz kod (OTP) SMS'larida korxona nomini o'zgaruvchan qism qilib
 * tasdiqlamaydi (Eskiz javobi, 2026-12-03). Shu turlar har korxona uchun
 * O'Z nomi bilan alohida tasdiqlanadi; tasdiq kelguncha «Cleanet» nomi
 * bilan ketadi (`SmsCodeTemplatesService.senderName`). Parol tiklash
 * matniga qaytish rad etildi: unda «parolini tiklash» — mijozning paroli yo'q.
 */
export const COMPANY_FIXED_SMS_KINDS = [
  'login_code',
  'phone_changed',
] as const satisfies readonly CustomerSmsKind[];

export function isCompanyFixedSmsKind(kind: string): boolean {
  return (COMPANY_FIXED_SMS_KINDS as readonly string[]).includes(kind);
}

/**
 * Kod SMS namunalari. `company` — `null` bo'lsa «Cleanet». Korxona nomi
 * o'zgarmas qism: `vars` da yo'q, izoh ham uni o'zgaruvchan demaydi.
 * Aloqa raqami — o'zgaruvchan qism (korxona raqamini almashtirsa tasdiq
 * yo'qolmasin); `contactPhone` berilmasa namunadagi raqam.
 */
export function codeSmsSamples(
  company: string | null,
  contactPhone: string | null = null,
): SmsSample[] {
  const phone = '+998901234567';
  const contact = contactPhone?.trim() || '+998712005060';
  const values: [SmsSampleVarKind, string][] = [
    ['phone_tail', smsPhoneTail(phone)],
    ['phone', smsPlain(contact)],
    ['code', '4812'],
  ];
  return [
    annotateSmsSample('login_code', smsLoginCode({ company, code: '4812' }), values, 'login_code.default'),
    annotateSmsSample('phone_changed', smsPhoneChanged({ company, newPhone: phone, contactPhone: contact }), values, 'phone_changed.default'),
  ];
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Namunaning o'zgaruvchan qismlari ixtiyoriy matn bo'lgan andoza: Eskiz'ga
 * qo'shilgan shablonda kod boshqa raqam bilan yozilgan bo'lsa ham mos kelsin.
 * Bo'shliqlar `normalizeTemplateText` dagidek bittaga keltirilgan matnga.
 */
export function smsSamplePattern(sample: SmsSample): RegExp {
  let rest = sample.text.replace(/\s+/g, ' ').trim();
  let re = '';
  for (const v of sample.vars) {
    const at = rest.indexOf(v.value);
    if (at < 0) continue;
    re += escapeRe(rest.slice(0, at)) + '.+?';
    rest = rest.slice(at + v.value.length);
  }
  return new RegExp(`^${re}${escapeRe(rest)}$`);
}

/**
 * Sinov uchun: namunaning o'zgaruvchan qismlarini (`vars` tartibida) boshqa
 * qiymatlar bilan almashtiradi. Qolgan matn tegilmaydi — erkin matn shlyuzga
 * o'tmaydi. Qiymat ko'p bo'lsa ortig'i, kam bo'lsa qolgani asl holida.
 */
export function fillSmsSample(sample: SmsSample, values: string[]): string {
  let rest = sample.text;
  let out = '';
  sample.vars.forEach((v, i) => {
    const at = rest.indexOf(v.value);
    if (at < 0) return;
    out += rest.slice(0, at) + (values[i] ?? v.value);
    rest = rest.slice(at + v.value.length);
  });
  return out + rest;
}

// Eskiz «Как тарифицируются SMS» (sms-symbols.pdf) bo'yicha lotin (GSM)
// to'plami — AYNAN Eskiz hisoblaganidek: undan tashqari bitta belgi («№»,
// «ёлочки», uzun chiziq, «…», `~`, `|`, «€», kirill, emoji) butun SMS'ni
// Unicode (70/67) tarifiga o'tkazadi.
const ESKIZ_LATIN =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 \n\r.,!?:;\'"@#$%&()*+-/<=>_';
/** Lotinda ruxsat, lekin har biri IKKI joy egallaydi. */
const ESKIZ_LATIN_DOUBLE = '{}[]\\^';

/** SMS nechta qismga bo'linadi (Eskiz har qismni alohida hisoblaydi). */
export function smsSegments(text: string): number {
  const chars = [...text];
  if (chars.length === 0) return 0;
  const latin = chars.every(
    (ch) => ESKIZ_LATIN.includes(ch) || ESKIZ_LATIN_DOUBLE.includes(ch),
  );
  if (latin) {
    const len = chars.reduce(
      (n, ch) => n + (ESKIZ_LATIN_DOUBLE.includes(ch) ? 2 : 1),
      0,
    );
    return len <= 160 ? 1 : Math.ceil(len / 153);
  }
  // Unicode: emoji va boshqa BMP'dan tashqari belgilar — ikki joy.
  const len = chars.reduce((n, ch) => n + (ch.length > 1 ? 2 : 1), 0);
  return len <= 70 ? 1 : Math.ceil(len / 67);
}

/** Toshkent oyining boshi (UTC) — oylik chegara shu paytdan sanaladi. */
export function tashkentMonthStart(now = new Date()): Date {
  const t = new Date(now.getTime() + 5 * 3_600_000);
  return new Date(
    Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1) - 5 * 3_600_000,
  );
}
