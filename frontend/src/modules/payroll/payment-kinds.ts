import type { PaymentType } from './types';
import { hasAdvance } from './account-statement';

/**
 * Kassir qaysi TO'LOV TURLARINI tanlay oladi — web, mobil va server
 * uchun BITTA qoida.
 *
 * Nega shu yerda: qoida ilgari faqat web oynasining ichida yozilgan edi.
 * Mobil ekran esa uchala turni doim ko'rsatar va `advance` ni odatiy qilib
 * qo'yardi, server esa hech narsani tekshirmasdi — natijada kunlik
 * xodimga «Avans» yozilib ketar, ko'chirma esa uni joriy sozlamaga qarab
 * goh «Avans», goh oddiy «Berildi» deb o'qirdi.
 *
 * Endi server ham rad etadi (`assertPaymentTypeAllowed`), shuning uchun
 * ekran taqiqlangan turni umuman ko'rsatmasligi kerak — aks holda kassir
 * tugmani bosib xato oynasiga tushardi.
 */
export type PaymentKind = PaymentType;

export function allowedPaymentKinds(input: {
  /** `GET /payroll/.../statement` dagi `payout`. */
  payout: { rhythm: string; salaried?: boolean; due?: number | null } | null | undefined;
  /** Qaytariladigan cho'ntak chiqimi qoldig'i. */
  reimbursable: number;
  /** Tahrirdagi mavjud tur — ro'yxatdan yo'qolmasin. */
  current?: PaymentKind | null;
  /**
   * Xodim ishdan ketgan — qoldiq YAKUNIY hisob. Avans yo'q (ushlab
   * qoladigan oylik qolmagan), faqat «Yakuniy hisob» (`settlement`).
   * Server ham shu qoidada (`assertPaymentTypeAllowed`).
   */
  leftOn?: string | null;
}): PaymentKind[] {
  const { payout, reimbursable, current, leftOn } = input;
  // Avans — FAQAT oklad (oylik) xodimda: to'lov kunidan oldingi pul hali
  // ishlab topilmagan. Kunlik va «faqat ish» xodimning qoldig'i ISHLAB
  // TOPILGAN pul, uni erta berish avans emas.
  const salaried = hasAdvance(payout) && !leftOn;
  // «Oylik» faqat oylik uchun haqiqatan pul QOLGANDA (to'lov kunida yoki
  // oylik kechikkanda). Undan oldin tanlansa ham server hammasini avansga
  // aylantirardi — ya'ni tugma hech narsa qilmas va faqat chalg'itardi.
  // `due` kelmasa (eski javob) — avvalgidek ikkalasi.
  const salaryDue = payout?.due == null || payout.due > 0.009;

  const kinds: PaymentKind[] = salaried
    ? salaryDue || current === 'settlement'
      ? ['advance', 'settlement']
      : ['advance']
    : ['settlement'];
  // Eski yozuvni tahrirlashda turi yo'qolmasin: qator ekrandan
  // g'oyib bo'lsa kassir uni tuzata olmay qolardi.
  if (!salaried && current === 'advance') kinds.push('advance');
  if (reimbursable > 0 || current === 'reimbursement') {
    kinds.push('reimbursement');
  }
  return kinds;
}

/** Ro'yxat bo'sh bo'lmaydi, lekin odatiy tanlov ham shu yerdan. */
export function defaultPaymentKind(kinds: PaymentKind[]): PaymentKind {
  return kinds[0] ?? 'settlement';
}

/**
 * Oylikchiga «Oylik» deb berilgan summa qanday yoziladi — backenddagi
 * `splitSalaryPayment` ko'zgusi (server hal qiladi, ekran OLDINDAN aytadi).
 *
 * `due` — to'lov kuni beriladigan qism (o'tgan oy uchun, `payout.due`).
 * Undan ortig'i AVANS: 5-oktabrda qoldiqdagi 1–5 oktabr ulushi joriy oyning
 * hali tugamagan kunlari uchun oldindan berilgan pul. 1 so'mdan kichik
 * ortiqcha — yaxlitlash.
 */
export function splitSalaryPayment(
  amount: number,
  due: number,
): { salary: number; advance: number } {
  const round = (v: number) => Math.round(v * 100) / 100;
  const total = round(Math.max(0, amount));
  const cap = round(Math.max(0, due));
  if (total - cap < 1) return { salary: total, advance: 0 };
  return { salary: cap, advance: round(total - cap) };
}
