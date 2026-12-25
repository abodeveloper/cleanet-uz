/**
 * Javobdagi ICHKI KODLARNI o'zbekcha nomga almashtiradi. Tool natijalarida
 * kodlar bor (`pending_intake`, `company_admin`, `intake_confirm`) va model
 * (ayniqsa DeepSeek) ularni javobga ko'chirardi: «(pending_intake)», «Bekor
 * qilish huquqi: company_admin, manager, operator». Promptdagi qoida ham
 * bor; bu — kafolat. Sof.
 *
 * Faqat ANIQ ma'lum kodlar (lug'atda bor) almashtiriladi. Bitta so'zli
 * kod (`washing`, `manager`) faqat backtick yoki qavs ichida — oddiy matnda
 * «operator» o'zbekcha so'z ham.
 */
import {
  CancelReasonCategory,
  LossCaseOutcome,
  UserRole,
} from '../../../common/enums';
import { ORDER_STAGE_LABEL_UZ } from '../health/stage-labels';
import { ROLE_LABELS } from './role-labels';
import { ACTION_LABELS_UZ } from './assistant-company-settings';

const CANCEL_REASON_UZ: Partial<Record<string, string>> = {
  [CancelReasonCategory.NO_CONTACT]: 'mijoz bilan aloqa yo‘q',
  [CancelReasonCategory.ENTRY_ERROR]: 'kiritish xatosi',
};
const LOSS_OUTCOME_UZ: Partial<Record<string, string>> = {
  [LossCaseOutcome.WRITTEN_OFF]: 'tovon to‘lanmaydi',
};

function roleLabel(role: string): string {
  const label = ROLE_LABELS[role as UserRole];
  // Gap ichida — kichik harf bilan («rahbar, menejer»).
  return label ? label.charAt(0).toLowerCase() + label.slice(1) : role;
}

const CODES: Record<string, string> = {
  ...ORDER_STAGE_LABEL_UZ,
  ...Object.fromEntries(Object.values(UserRole).map((r) => [r, roleLabel(r)])),
  ...Object.fromEntries(
    Object.entries(ACTION_LABELS_UZ).map(([k, v]) => [k, `«${v}»`]),
  ),
  ...(CANCEL_REASON_UZ as Record<string, string>),
  ...(LOSS_OUTCOME_UZ as Record<string, string>),
};

const isSnake = (code: string) => code.includes('_');

/** «#12» → «№ 12» — tizimning hamma ekranida buyurtma raqami shunday. */
export function orderNoSign(text: string): string {
  return text.replace(/(^|[\s(«"'*|,;:—–-])#(\d{1,8})\b/g, '$1№\u00a0$2');
}

export function humanizeCodes(text: string): string {
  let out = orderNoSign(text);
  // «sexga qabul kutmoqda (pending_intake)» — nom allaqachon bor: qavs olinadi.
  out = out.replace(
    /\s*\(\s*`?([a-z]+(?:_[a-z]+)*)`?\s*\)/g,
    (whole, code: string) => (CODES[code] ? '' : whole),
  );
  // «`entry_error` (kiritish xatosi)» — kod olinadi, nom qoladi.
  out = out.replace(
    /`?\b([a-z]+_[a-z_]+)\b`?\s*\(([^)]{2,60})\)/g,
    (whole, code: string, label: string) => (CODES[code] ? label : whole),
  );
  // Backtick ichidagi har qanday ma'lum kod.
  out = out.replace(
    /`([a-z]+(?:_[a-z]+)*)`/g,
    (whole, code: string) => CODES[code] ?? whole,
  );
  // «cancelled» — qo'shtirnoq ichidagi yolg'iz kod.
  out = out.replace(/«([a-z]+(?:_[a-z]+)*)»/g, (whole, code: string) =>
    CODES[code] ? `«${CODES[code].replace(/[«»]/g, '')}»` : whole,
  );
  // «holati: **pending**», «holat: queued» — bitta so'zli kod ham, faqat
  // qalin yoki «holat» so'zidan keyin (oddiy matndagi «operator» tegilmaydi).
  out = out.replace(/\*\*([a-z]+(?:_[a-z]+)*)\*\*/g, (whole, code: string) =>
    CODES[code] ? `**${CODES[code]}**` : whole,
  );
  out = out.replace(
    /(holat\S*\s*:?\s*)([a-z]+)\b/g,
    (whole, lead: string, code: string) =>
      CODES[code] ? `${lead}${CODES[code]}` : whole,
  );
  // Oddiy matndagi snake_case kod (bitta so'zlilarga tegilmaydi).
  out = out.replace(/\b([a-z]+_[a-z_]+)\b/g, (whole, code: string) =>
    isSnake(code) && CODES[code] ? CODES[code] : whole,
  );
  // «company_admin, manager, operator» — ro'yxatda qolgan bitta so'zli rollar.
  out = out.replace(
    /(?<=(?:rahbari|menejer|operator|kassir|haydovchi|yuvuvchi|qadoqlovchi),\s*)(manager|cashier|driver|washer|packager)\b/gi,
    (code: string) => roleLabel(code.toLowerCase()),
  );
  return out;
}

/**
 * O'zbek va rus tilida o'nlik kasr vergul bilan: «46.2%» → «46,2%». Faqat
 * foizda — sana («12.11») va vaqt tegilmaydi. Vizual blokda ham shu qoida
 * (`assistant-rich-ui.ts` → `clip`).
 */
export function percentComma(text: string, locale: string): string {
  if (locale.startsWith('en')) return text;
  return text.replace(/(\d)\.(\d+)(\s?%)/g, '$1,$2$3');
}
