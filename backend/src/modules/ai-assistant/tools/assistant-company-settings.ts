/**
 * `company_settings` tool matni — KORXONANING o'z qoidalari: kim qaysi
 * amalni qila oladi, muddatlar, joy maydonlari, ish kunlari, taqsimlash va
 * yoqilgan modullar. Ilgari AI «bizda tezkor necha kun?», «menejer chiqimni
 * tasdiqlay oladimi?» savollariga UMUMIY qo'llanmadan javob berardi —
 * korxona sozlamasini bilmasdi. Sof: qiymatlar tashqaridan.
 */
import { UserRole } from '../../../common/enums';
import {
  COMPANY_ACTIONS,
  type CompanyActionCode,
} from '../../../common/permissions/action-permissions';
import type { FieldMode } from '../../../common/settings/field-rules';
import type { ResolvedTimings } from '../../../common/settings/timing-rules';
import { ROLE_LABELS } from './role-labels';

/** Amal nomi xodim tilida. Yangi amal qo'shilsa — guard qizil bo'ladi. */
export const ACTION_LABELS_UZ: Record<CompanyActionCode, string> = {
  [COMPANY_ACTIONS.INTAKE_CONFIRM]: 'Tsexga qabul qilish',
  [COMPANY_ACTIONS.WAREHOUSE_DISPATCH]:
    'Omborga qo‘yish va tsexdan berib yuborish',
  [COMPANY_ACTIONS.ORDER_MARK_URGENT]: 'Buyurtmani shoshilinch qilish',
  [COMPANY_ACTIONS.ORDER_ITEM_REMOVE]:
    'Buyumni buyurtmadan chiqarish (bekor / yo‘qolgan)',
  [COMPANY_ACTIONS.LOSS_RESOLVE]: 'Topilmagan buyum ishini yuritish',
  [COMPANY_ACTIONS.ITEM_LABEL_REISSUE]: 'Yorliqni qayta chop etish',
  [COMPANY_ACTIONS.EXPENSE_APPROVE]: 'Chiqimni tasdiqlash',
  [COMPANY_ACTIONS.RULES_EDIT]: 'Ichki tartib-qoidalarni tahrirlash',
  [COMPANY_ACTIONS.VEHICLE_MANAGE]: 'Mashinalarni boshqarish',
  [COMPANY_ACTIONS.VEHICLE_ENGINE_CONTROL]: 'Dvigatelni bloklash',
  [COMPANY_ACTIONS.PROMOTIONS_MANAGE]: 'Aksiyalarni boshqarish',
  [COMPANY_ACTIONS.CUSTOMER_GIFT]: 'Mijozga sovg‘a berish',
  [COMPANY_ACTIONS.PROMO_SMS_SEND]: 'SMS xabarnoma jo‘natish',
  [COMPANY_ACTIONS.MANAGER_ORDERS]: 'Menejer: buyurtma ochish va tahrirlash',
  [COMPANY_ACTIONS.MANAGER_ORDER_CANCEL]: 'Menejer: buyurtmani bekor qilish',
  [COMPANY_ACTIONS.MANAGER_CUSTOMERS]: 'Menejer: mijozlarni tahrirlash',
  [COMPANY_ACTIONS.MANAGER_STAFF_PAY]: 'Menejer: xodimlar maoshini ko‘rish',
  [COMPANY_ACTIONS.MANAGER_ATTENDANCE]: 'Menejer: davomatni tuzatish',
};

/** Xodim so'raydigan muddatlar — qolganlari (eslatma daqiqalari) ichki. */
const TIMING_LINES: Array<[string, string, string]> = [
  [
    'standard_lead_days',
    'Standart buyurtma tayyor bo‘lish muddati',
    'ish kuni',
  ],
  ['express_lead_days', 'Tezkor buyurtma tayyor bo‘lish muddati', 'ish kuni'],
  ['promise_hour', 'Muddat kuni soat', 'gacha'],
  [
    'express_wait_minutes',
    'Tezkor buyurtma egasiz tursa ogohlantirish',
    'daqiqa',
  ],
  [
    'urgent_wait_minutes',
    'Shoshilinch buyurtma egasiz tursa ogohlantirish',
    'daqiqa',
  ],
  ['debt_notice_days', 'Qarz muddatidan oldin eslatma', 'kun'],
  ['storage_notice_days', 'Ombordan topshirishdan oldin eslatma', 'kun'],
  [
    'loss_investigation_days',
    'Topilmagan buyumni izlash muddati',
    'kun (0 — muddatsiz)',
  ],
  [
    'lead_response_minutes',
    'Mijozga javob muddati (o‘tsa rahbarga xabar)',
    'daqiqa (0 — o‘chiq)',
  ],
  [
    'lead_call_attempts',
    'Mijoz qo‘ng‘iroqni ko‘tarmasa, murojaat yopilguncha urinishlar',
    'marta',
  ],
  [
    'lead_silent_days',
    'Yozishmada jim qolgan mijozning murojaati yopilguncha',
    'kun',
  ],
];

const FIELD_LABELS: Record<string, string> = {
  intake_location: 'Qabul joyi',
  drying_location: 'Quritish joyi',
  packaging_rack: 'Qadoqlash javoni',
  warehouse_location: 'Ombor joyi',
};

const FIELD_MODE_UZ: Record<FieldMode, string> = {
  required: 'majburiy',
  optional: 'ixtiyoriy',
  off: 'so‘ralmaydi',
};

const WEEKDAYS_SHORT = ['', 'Du', 'Se', 'Chor', 'Pay', 'Ju', 'Sha', 'Yak'];

const DISPATCH_MODE_UZ: Record<string, string> = {
  manual: 'qo‘lda (dispetcher biriktiradi yoki haydovchi o‘zi oladi)',
  suggest: 'tavsiya (tizim haydovchini taklif qiladi)',
  auto: 'avtomatik (tizim o‘zi beradi)',
};

export type CompanySettingsInput = {
  actions: Record<CompanyActionCode, UserRole[]>;
  timings: Partial<ResolvedTimings>;
  fields: Record<string, FieldMode>;
  workDays: number[] | null;
  holidays: string[];
  dispatch: { mode: string; from: string; to: string };
  /** Murojaatlar: tizim taqsimlaydimi va voz kechish sabablari (nomlari). */
  leads: { autoAssign: boolean; declineReasons: string[] };
  flags: {
    autoPromise: boolean;
    attendance: boolean;
    itemLabels: boolean;
    pickupContract: boolean;
    internalRules: boolean;
    qualityCall: boolean;
  };
};

const roleList = (roles: UserRole[]) =>
  roles.map((r) => ROLE_LABELS[r] ?? r).join(', ');

export function formatCompanySettings(s: CompanySettingsInput): string {
  const onOff = (v: boolean) => (v ? 'yoqilgan' : 'o‘chiq');
  const lines: string[] = [
    'Korxona sozlamalari (shu korxonaniki — umumiy qo‘llanmadan ustun):',
    '',
    'Kim qaysi amalni qila oladi (rahbar har doim qila oladi):',
    ...(Object.keys(ACTION_LABELS_UZ) as CompanyActionCode[]).map((code) => {
      const roles = (s.actions[code] ?? []).filter(
        (r) => r !== UserRole.COMPANY_ADMIN,
      );
      // Menejer o'chirgichlari — «kim» emas, menejerga YOQILGANMI.
      if (code.startsWith('manager_')) {
        return `- ${ACTION_LABELS_UZ[code]}: ${roles.includes(UserRole.MANAGER) ? 'yoqilgan' : 'o‘chiq (faqat rahbar)'}`;
      }
      return `- ${ACTION_LABELS_UZ[code]}: ${roles.length ? `rahbar + ${roleList(roles)}` : 'faqat rahbar'}`;
    }),
    '',
    'Muddatlar:',
    ...TIMING_LINES.filter(
      ([code]) => s.timings[code as keyof ResolvedTimings] != null,
    ).map(
      ([code, label, unit]) =>
        `- ${label}: ${s.timings[code as keyof ResolvedTimings]} ${unit}`,
    ),
    `- Avtomatik tayyor bo‘lish muddati: ${onOff(s.flags.autoPromise)}`,
    '',
    'Jismoniy joy maydonlari:',
    ...Object.entries(s.fields).map(
      ([code, mode]) =>
        `- ${FIELD_LABELS[code] ?? code}: ${FIELD_MODE_UZ[mode] ?? mode}`,
    ),
    '',
    `Tsexning ish kunlari: ${
      s.workDays
        ? s.workDays.map((d) => WEEKDAYS_SHORT[d] ?? d).join(', ')
        : 'kiritilmagan (muddat har kun sanaladi)'
    }${s.holidays.length ? `; bayramlar: ${s.holidays.slice(0, 12).join(', ')}` : ''}`,
    `Haydovchilarga taqsimlash: ${DISPATCH_MODE_UZ[s.dispatch.mode] ?? s.dispatch.mode}; mijozga borish vaqti ${s.dispatch.from}–${s.dispatch.to}`,
    `Murojaatlarni kim oladi: ${s.leads.autoAssign ? 'tizim taqsimlaydi' : 'operatorlar o‘zi oladi'}`,
    `Voz kechish sabablari: ${s.leads.declineReasons.join(', ')}`,
    '',
    'Modullar:',
    `- Davomat (yuz bilan keldim/ketdim): ${onOff(s.flags.attendance)}`,
    `- Buyum yorlig‘i (QR): ${onOff(s.flags.itemLabels)}`,
    `- Olib ketishda shartnoma surati: ${onOff(s.flags.pickupContract)}`,
    `- Ichki tartib-qoidalar: ${onOff(s.flags.internalRules)}`,
    `- Sifat qo‘ng‘irog‘i: ${onOff(s.flags.qualityCall)}`,
  ];
  return lines.join('\n');
}
