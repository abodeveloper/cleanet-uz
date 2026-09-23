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
  payout: { rhythm: string; salaried?: boolean } | null | undefined;
  /** Qaytariladigan cho'ntak chiqimi qoldig'i. */
  reimbursable: number;
  /** Tahrirdagi mavjud tur — ro'yxatdan yo'qolmasin. */
  current?: PaymentKind | null;
}): PaymentKind[] {
  const { payout, reimbursable, current } = input;
  // Avans — FAQAT oklad (oylik) xodimda: to'lov kunidan oldingi pul hali
  // ishlab topilmagan. Kunlik va «faqat ish» xodimning qoldig'i ISHLAB
  // TOPILGAN pul, uni erta berish avans emas.
  const salaried = hasAdvance(payout);

  const kinds: PaymentKind[] = salaried
    ? ['advance', 'settlement']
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
