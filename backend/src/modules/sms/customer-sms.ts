/**
 * Mijozga SMS — faqat QAT'IY shablonlar.
 *
 * Eskiz har matnni moderatsiyadan o'tkazadi («Mening matnlarim»): ruxsat
 * berilgan shablondan farq qilgan SMS rad etiladi. Shuning uchun mijozga
 * SMS router yig'adigan erkin matn (sarlavha + faktlar + izoh) EMAS — shu
 * faylda yozilgan bir necha qisqa jumla, o'zgaradigani faqat korxona nomi,
 * buyurtma raqami, telefon, summa. Ro'yxatda yo'q tur SMS bilan KETMAYDI
 * (`SmsChannel` `meta.smsKind` siz xabarni tashlaydi).
 *
 * Matn lotin, tutuq belgisi ASCII `'` (GSM). «№» UCS-2 ga o'tkazadi
 * (segment 70 belgi) — buyurtma raqami yozuvi hamma kanalda bir xil
 * bo'lishi kelishilgan, shuning uchun qoldirilgan. «№» dan keyin ODDIY
 * bo'shliq (NBSP emas): Eskiz shablon formasi NBSP ni oddiy bo'shliqqa
 * aylantirsa yuborilgan matn tasdiqlangan shablonga mos kelmay qolardi.
 */

export type CustomerSmsKind = 'on_way' | 'ready' | 'pickup_reminder' | 'debt';

export const CUSTOMER_SMS_KINDS: readonly CustomerSmsKind[] = [
  'on_way',
  'ready',
  'pickup_reminder',
  'debt',
];

export function isCustomerSmsKind(v: unknown): v is CustomerSmsKind {
  return typeof v === 'string' && (CUSTOMER_SMS_KINDS as string[]).includes(v);
}

/** Korxona nomi SMS'da ko'pi bilan shuncha belgi (SMS qisqa qolsin). */
export const SMS_COMPANY_MAX = 24;

export function smsCompanyName(name: string | null | undefined): string {
  const clean = (name ?? '')
    .replace(/[‘’ʻʼ`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Cleanet';
  return clean.length > SMS_COMPANY_MAX
    ? clean.slice(0, SMS_COMPANY_MAX).trimEnd()
    : clean;
}

const head = (company: string | null | undefined) =>
  `${smsCompanyName(company)}:`;

export function smsOnWay(p: {
  company: string | null;
  orderNumber: number | string;
  onSite: boolean;
  phone?: string | null;
}): string {
  const who = p.onSite ? 'usta' : 'haydovchi';
  const tel = p.phone?.trim() ? ` Tel: ${p.phone.trim()}` : '';
  return `${head(p.company)} ${who} № ${p.orderNumber} buyurtmangiz uchun yo'lga chiqdi.${tel}`;
}

export function smsReady(p: {
  company: string | null;
  orderNumber: number | string;
  selfPickup: boolean;
}): string {
  const tail = p.selfPickup
    ? 'olib ketishingiz mumkin.'
    : 'yetkazish vaqtini kelishamiz.';
  return `${head(p.company)} № ${p.orderNumber} buyurtmangiz tayyor, ${tail}`;
}

export function smsPickupReminder(p: {
  company: string | null;
  orderNumber: number | string;
  stage: 'prior' | 'today';
}): string {
  const day = p.stage === 'prior' ? 'ertaga' : 'bugun';
  return `${head(p.company)} № ${p.orderNumber} buyurtmangizni ${day} olib ketishingiz mumkin.`;
}

/** Summa SMS uchun: «150 000» (oddiy bo'shliq, tiyinsiz, valyuta shablonda). */
export function smsAmount(value: number | string | null | undefined): string {
  const n = Math.round(Number(value ?? 0));
  return String(Number.isFinite(n) ? n : 0).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ' ',
  );
}

/** `amount` — tayyor yozilgan son («150 000»), valyuta shablonda. */
export function smsDebt(p: {
  company: string | null;
  amount: string;
  stage: 'prior' | 'today';
}): string {
  const day = p.stage === 'prior' ? 'ertaga' : 'bugun';
  return `${head(p.company)} qarzingiz ${p.amount} so'm, to'lash muddati ${day}.`;
}

/**
 * Eskiz kabinetiga moderatsiyaga yuboriladigan namunalar — super admin
 * «Platforma → SMS» da ko'radi va nusxalaydi. Matn funksiyalardan yasaladi,
 * ya'ni namuna va haqiqiy SMS ajralib keta olmaydi.
 */
export function customerSmsTemplateSamples(): {
  kind: CustomerSmsKind;
  text: string;
}[] {
  const company = 'Navoiy Gilam';
  return [
    {
      kind: 'on_way',
      text: smsOnWay({
        company,
        orderNumber: 12,
        onSite: false,
        phone: '+998901234567',
      }),
    },
    {
      kind: 'on_way',
      text: smsOnWay({
        company,
        orderNumber: 12,
        onSite: true,
        phone: '+998901234567',
      }),
    },
    {
      kind: 'ready',
      text: smsReady({ company, orderNumber: 12, selfPickup: true }),
    },
    {
      kind: 'ready',
      text: smsReady({ company, orderNumber: 12, selfPickup: false }),
    },
    {
      kind: 'pickup_reminder',
      text: smsPickupReminder({ company, orderNumber: 12, stage: 'prior' }),
    },
    {
      kind: 'pickup_reminder',
      text: smsPickupReminder({ company, orderNumber: 12, stage: 'today' }),
    },
    {
      kind: 'debt',
      text: smsDebt({ company, amount: '150 000', stage: 'prior' }),
    },
    {
      kind: 'debt',
      text: smsDebt({ company, amount: '150 000', stage: 'today' }),
    },
  ];
}

// GSM-7 asosiy jadvali (kengaytma belgilarsiz) — undan tashqari bitta belgi
// butun SMS'ni UCS-2 ga o'tkazadi.
const GSM7 =
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';

/** SMS nechta qismga bo'linadi (Eskiz har qismni alohida hisoblaydi). */
export function smsSegments(text: string): number {
  const gsm = [...text].every((ch) => GSM7.includes(ch));
  const len = [...text].length;
  if (len === 0) return 0;
  if (gsm) return len <= 160 ? 1 : Math.ceil(len / 153);
  return len <= 70 ? 1 : Math.ceil(len / 67);
}

/** Toshkent oyining boshi (UTC) — oylik chegara shu paytdan sanaladi. */
export function tashkentMonthStart(now = new Date()): Date {
  const t = new Date(now.getTime() + 5 * 3_600_000);
  return new Date(
    Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1) - 5 * 3_600_000,
  );
}
