import { randomInt } from 'node:crypto';
import { OrderLifecycleStatus, isTerminalItemStatus } from '../../common/enums';
import type {
  LabelProof,
  LabelProofs,
} from '../../entities/order-item.entity';

/**
 * Buyum yorlig'i — sof qoidalar.
 *
 * Yorliq kodi `short_id` EMAS: u ekranlarda ko'rinib turadi, ya'ni uni yozish
 * gilam qo'lda ekanini isbotlamaydi (yuvilmagan buyum «yuvildi» bo'lib
 * ketardi). Kod faqat yorliqning o'zida, shuning uchun QR shikastlansa ostidagi
 * yozuvni kiritish skanerlash bilan BIR XIL isbot.
 */

/** O/0, I/1, L adashtirilmasin: kod qo'lda ham yoziladi. */
export const LABEL_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const LABEL_CODE_LENGTH = 6;

export type LabelScanMethod = 'scan' | 'manual';

/**
 * Bosqich isboti: amal oldidan yorliq skanerlanadi, server shuni tekshiradi.
 * Faqat buyum QO'LDAN QO'LGA yoki joydan joyga o'tadigan nuqtalar. Yuvish va
 * qadoqlashni TUGATISH ataylab yo'q (foydalanuvchi bilan kelishilgan): buyum
 * o'sha odamning qo'lida, boshlashda skanerlangan; qadoq tugaganda esa eski
 * yorliq ichida qoladi, yangisini qo'lda ushlab skanerlash isbot emas.
 */
export const LABEL_PROOF_STEPS = [
  'wash_start',
  'pack_start',
  'storage',
  'dispatch',
  'load',
  // Buzilgan mashinadan hamkasbinikiga.
  'handoff',
  'delivery',
] as const;
export type LabelProofStep = (typeof LABEL_PROOF_STEPS)[number];

/** Skanerdan keyin tasdiq oynasi to'ldirilguncha yetadigan vaqt. */
export const LABEL_PROOF_MINUTES = 15;

/**
 * Buyumni bitta odam ishga oladi: isbot faqat skanerlaganning o'ziniki. Aks
 * holda biri skanerlab ulgurgan gilamni boshqasi qo'liga olmasdan boshlab
 * yuborardi (2026-12-23, haqiqiy sinovda chiqdi). Buyurtma bosqichlarida
 * (ombor, berish) esa bir necha kishi birga skanerlaydi — hammasiniki yaraydi.
 */
const PERSONAL_STEPS: readonly LabelProofStep[] = ['wash_start', 'pack_start'];

/** Tekshiruvdan o'tgan isbot — amal bajarilgach o'chiriladi (`consume`). */
export type UsedLabelProof = {
  companyId: string;
  itemIds: string[];
  step: LabelProofStep;
} | null;

export function labelProofAt(proof: LabelProof | undefined): string | null {
  if (!proof) return null;
  return typeof proof === 'string' ? proof : proof.at;
}

export function hasLabelProof(
  item: { labelProofs: LabelProofs | null },
  step: LabelProofStep,
  userId: string,
  now: Date = new Date(),
): boolean {
  const proof = item.labelProofs?.[step];
  const at = labelProofAt(proof);
  if (!at) return false;
  if (
    PERSONAL_STEPS.includes(step) &&
    typeof proof === 'object' &&
    proof.by !== userId
  ) {
    return false;
  }
  return now.getTime() - new Date(at).getTime() <= LABEL_PROOF_MINUTES * 60_000;
}

/** Holatga o'tish qaysi isbotni talab qiladi (`PATCH items/:id/status` ham shu yerdan). */
export function proofStepForStatus(
  status: OrderLifecycleStatus,
): LabelProofStep | null {
  if (status === OrderLifecycleStatus.WASHING) return 'wash_start';
  if (status === OrderLifecycleStatus.PACKAGING) return 'pack_start';
  return null;
}

/** Xato kodlar chegarasi korxonaniki; 0 — cheklov o'chiq. */
export function isLabelEntryLocked(failed: number, limit: number): boolean {
  return limit > 0 && failed >= limit;
}

export function generateLabelCode(
  pick: (max: number) => number = randomInt,
): string {
  let code = '';
  for (let i = 0; i < LABEL_CODE_LENGTH; i += 1) {
    code += LABEL_CODE_ALPHABET[pick(LABEL_CODE_ALPHABET.length)];
  }
  return code;
}

/** Skaner va qo'lda yozilgan matn: katta harf, bo'shliq va chiziqsiz. */
export function normalizeLabelCode(raw: string): string {
  return raw.toUpperCase().replace(/[\s-]/g, '');
}

export function isLabelCodeShape(code: string): boolean {
  if (code.length !== LABEL_CODE_LENGTH) return false;
  return [...code].every((c) => LABEL_CODE_ALPHABET.includes(c));
}

/**
 * Qayta chop etish qachon oddiy ish: birinchi qabulda, hali skanerlanmagan
 * gilam (printer xato qildi). Boshqa paytda u huquq va sabab talab qiladi.
 */
export function canReprintFreely(input: {
  firstIntake: boolean;
  scanned: boolean;
}): boolean {
  return input.firstIntake && !input.scanned;
}

/** Chiqib ketgan gilam yorlig'i jimgina «skanerlandi» bo'lmasin. */
export function labelScanProblem(itemStatus: OrderLifecycleStatus): string | null {
  if (itemStatus === OrderLifecycleStatus.LOST) {
    return "Bu buyum «Kelmadi» deb belgilangan — avval «Topildi» qiling";
  }
  if (isTerminalItemStatus(itemStatus)) return 'Bu buyum bekor qilingan';
  return itemStatus === OrderLifecycleStatus.PENDING ||
    itemStatus === OrderLifecycleStatus.IN_TRANSIT ||
    itemStatus === OrderLifecycleStatus.PENDING_INTAKE
    ? null
    : 'Bu buyum qabul kutmayapti';
}

/**
 * «Mashinaga oldim» ni nima to'sayapti: yorlig'i na chop etilgan, na «printer
 * ishlamadi» deb aytilgan. Haydovchi SKANERLAMAYDI: yorliqni qo'lida ushlab
 * ham skanerlash mumkin edi, ya'ni bu isbot emas, ortiqcha qadam edi
 * (foydalanuvchi «maqsadi nima?» deb rad etgan). Isbot — sexga qabuldagi skaner.
 */
export function pickupLabelGap(
  items: { labelPrintedAt: Date | null; labelSkippedAt: Date | null }[],
): number {
  return items.filter((i) => !i.labelPrintedAt && !i.labelSkippedAt).length;
}

export interface LabelGateItem {
  labelPrintedAt: Date | null;
  intakeScannedAt: Date | null;
}

/** Qabulni nima to'sayapti: yorlig'i yo'q va skanerlanmagan buyumlar soni. */
export function intakeLabelGap(items: LabelGateItem[]) {
  return {
    unprinted: items.filter((i) => !i.labelPrintedAt).length,
    unscanned: items.filter((i) => i.labelPrintedAt && !i.intakeScannedAt)
      .length,
  };
}
