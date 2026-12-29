import type { AttendanceAbsenceKind } from '../../../common/settings/attendance-rules';
import { isLeadAssign, parseAbsence } from './staff-day-rules';
import { EXPENSE_CATEGORY_LABEL_UZ } from '../../notifications/notification-actor';
import { parseApproval } from './approval-rules';
import { parseLeadOutcome } from './lead-outcome-rules';
import { isTypeChange } from './order-subject';
import {
  parseComplaintClose,
  parseOrderChange,
  type ComplaintSolution,
} from './order-change-rules';
import {
  timeWindowLabel,
  type TimeWindowKind,
} from '../../../common/utils/time-window.util';
import type { Ask } from './direct-command';
import {
  CancelReasonCategory,
  ExpenseCategory,
  UserRole,
} from '../../../common/enums';
import { foldText, isQuestionLike } from './action-text.util';
import {
  isMoveRequest,
  parseReach,
  REACH_UZ,
  REPEAT_UZ,
  type ReachTarget,
  type ReminderRepeat,
} from './reminder-rules';
import { parseReportRequest, REPORT_UZ, type ReportKind } from './report-rules';
import {
  parseOfficeReport,
  type OfficeTarget,
  type OfficeTopic,
} from './office-report-rules';
import { LEG_UZ, parseReschedule, type OrderLeg } from './schedule-rules';
import { extractOrderRef } from '../tools/assistant-message.util';
import type { RatingReason } from '../../../common/settings/customer-bot';
import { parseComplaintOpen } from './complaint-open-rules';
import { isCustomerMessage } from './customer-message-rules';
import { parseNoteRequest } from './explicit-actions';
import {
  GROUP_UZ,
  parseStaffBroadcast,
  type StaffGroup,
} from './staff-broadcast-rules';
import { EXPENSE_CATEGORY_UZ } from './money-action-rules';
import {
  parseMetricWatch,
  METRIC_LABEL_UZ,
  type MetricDirection,
  type MetricKey,
} from './metric-watch-rules';

/**
 * AI yordamchi TAKLIF qiladigan amallar — u hech qachon o‘zi bajarmaydi.
 *
 * Oqim: savol → model amal taklif qiladi → server tekshiradi (huquq,
 * holat) va imzolangan TOKEN bilan tasdiq kartasi qaytaradi → foydalanuvchi
 * «Bajarish» ni bosadi → server tokenni tekshirib, ODDIY servis metodini
 * chaqiradi. Shuning uchun AI orqali bajarilgan amal ekrandan bajarilgani
 * bilan bir xil: o‘sha huquq tekshiruvi, o‘sha jurnal yozuvi.
 *
 * Pul amallari (`record_expense`, `receive_debt`, `send_pay_link`) — owner
 * 2026-12-07: faqat rahbar o'chirgichi yoqilsa (`companies.ai_money_actions`),
 * summa xodimning O'Z so'zidan (`money-action-rules.ts`, modelsiz), karta
 * BIR MARTA bajariladi (`assistant_action_uses`). Maosh, qaytarish, kunni
 * yopish, kassalar o'tkazmasi, kechishni tasdiqlash — AI orqali EMAS.
 */
export const ASSISTANT_ACTION_TYPES = [
  'mark_urgent',
  'schedule_call',
  'watch_order',
  'assign_driver',
  'add_order_note',
  'remind_me',
  'message_staff',
  'message_customer',
  'message_group',
  'tell_office',
  'watch_metric',
  'stop_metric_watch',
  'record_expense',
  'receive_debt',
  'send_pay_link',
  'create_order_draft',
  'cancel_order',
  'reschedule_order',
  'change_order',
  'close_complaint',
  'open_complaint',
  'lead_outcome',
  'decide_request',
  'mark_absent',
  'assign_lead',
] as const;

/** Pul amallari — rahbar o'chirgichi, bir martalik karta, modelsiz summa. */
export const MONEY_ACTION_TYPES = [
  'record_expense',
  'receive_debt',
  'send_pay_link',
  'decide_request',
] as const satisfies readonly AssistantActionType[];
export type MoneyActionType = (typeof MONEY_ACTION_TYPES)[number];

export function isMoneyAction(t: string): t is MoneyActionType {
  return (MONEY_ACTION_TYPES as readonly string[]).includes(t);
}
export type AssistantActionType = (typeof ASSISTANT_ACTION_TYPES)[number];

/**
 * Rol bo‘yicha birinchi elak. `mark_urgent` ning HAQIQIY huquqi korxona
 * sozlamasidan (`ORDER_MARK_URGENT`) — u taklifda ham, bajarishda ham
 * alohida tekshiriladi; bu yerda faqat umuman ehtimoli bor rollar.
 */
export const ASSISTANT_ACTION_ROLES: Record<AssistantActionType, UserRole[]> = {
  mark_urgent: [
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
  ],
  // «Rejalashtirilgan qo‘ng‘iroqlar» bilan bir xil rollar.
  schedule_call: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  // Kuzatuv hech narsani o'zgartirmaydi — buyurtmani ko'radigan har xodim
  // (2026-12-24): haydovchi «№ 12 tayyor bo'lganda ayt» deydi. Ko'rish doirasi
  // (joyida / tsex) `validate` da.
  watch_order: [
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  ],
  // Olib kelish haydovchisini tayinlash — ekrandagi PATCH /orders/:id/driver.
  assign_driver: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  // Buyurtma izohi — «Buyurtmani tuzatish» (PATCH :id/admin-details) rollari.
  add_order_note: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  // Shaxsiy eslatma hech kimga tegmaydi — AI ishlatadigan har xodim.
  remind_me: [
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  ],
  // Xodimga ichki xabar — ofis (sex/maydon xodimi bir-biriga AI orqali yozmaydi).
  message_staff: [
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
  ],
  // Mijozga bot orqali bir gap. Dala xodimi — faqat o'ziga tayinlangan ochiq
  // buyurtmaning mijoziga (`StaffToCustomerService`).
  message_customer: [
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.DRIVER,
    UserRole.ON_SITE_WASHER,
  ],
  // Hamma xodimga yoki bir lavozimga birdan.
  message_group: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  // Muammoni idoraga aytish — hamma xodim (rahbarning o'zidan boshqa): dala
  // xodimi hamkasbiga yoza olmaydi, lekin idora doim bilishi kerak.
  tell_office: Object.values(UserRole).filter(
    (r) => r !== UserRole.SUPER_ADMIN && r !== UserRole.COMPANY_ADMIN,
  ),
  // Ko'rsatkich kuzatuvi — «Tahlil» ni ko'radigan rollar (pul ko'rsatkichi
  // faqat rahbarga — `roleSeesMetric`).
  watch_metric: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  // Chiqim — ekrandagi «Chiqim qo'shish» rollari. Dala va tsex xodimi faqat
  // O'Z pulidan yozadi, tasdiq kutadi (`resolvePaidBy`). Kassa qoidasini
  // `ExpensesService.create` o'zi qo'llaydi (kassir yozsa darhol, boshqa
  // yozsa — kassir «Pul berildi» ni bosgach).
  record_expense: [
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  ],
  // Pulni faqat kassir qabul qiladi (cash-model.md, 0-qoida) — ekrandagi
  // «Qarzni to'lash» bilan bir xil.
  receive_debt: [UserRole.CASHIER],
  // Havola pul yozmaydi — Click havolasini ochadigan ofis rollari.
  send_pay_link: [
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
  ],
  // Eslatma va kuzatuvlarni o'chirish — har kim faqat O'ZINIKINI.
  stop_metric_watch: [
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
  ],
  // Buyurtma ochish — ekrandagi `POST /orders` rollari bilan bir xil
  // (operator, menejer, rahbar); kassir buyurtma OCHMAYDI.
  create_order_draft: [
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
  ],
  // Vaqtni ko'chirish — ekrandagi `admin-details` va `delivery-driver` rollari.
  reschedule_order: [
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
  ],
  // Muddat va tur — «Buyurtmani tuzatish» (`PATCH :id/admin-details`) rollari.
  change_order: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  // Shikoyatni yopish — `POST quality-complaints/:id/resolve` rollari.
  close_complaint: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  // «Shikoyatni qayd etish» — faqat ofis (`staffOrder`, `manual`).
  open_complaint: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  // Chiqim va kechishga qaror. Kim nimani hal qilishi — so'rovlar ro'yxatining
  // o'zida (`EXPENSE_APPROVE`, pulni ushlab turgan odam, rahbar yoki kassir).
  decide_request: [
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
  ],
  // «Kelmadi» — `PUT attendance/records` rollari.
  mark_absent: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  // Murojaatni berish — `POST order-requests/:id/assign` rollari.
  assign_lead: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  // Qo'ng'iroq natijasi — `POST order-requests/:id/outcome` rollari.
  lead_outcome: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  // Buyurtmani bekor qilish — ekrandagi `POST :id/cancel` rollari bilan bir xil.
  cancel_order: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
};

/**
 * Eslatma: kamida 1 daqiqa keyin, ko'pi bilan bir yil oldinga (sug'urta,
 * soliq, shartnoma). Ilgari 30 kun edi — oylik takrorning birinchisi ham
 * sig'masdi.
 */
export const REMIND_MIN_MINUTES = 1;
export const REMIND_MAX_DAYS = 366;

/**
 * Kuzatuv muddati. Eng qisqasi 5 daqiqa: gilam bir daqiqada bosqichdan
 * o'tmaydi, bunday so'rov odatda sinov — kartada aniq yoziladi.
 */
export const WATCH_MIN_MINUTES = 5;
export const WATCH_MAX_MINUTES = 7 * 24 * 60;
export const WATCH_DEFAULT_MINUTES = 30;
/** «Holati o'zgarsa» kuzatuvi shuncha kundan keyin o'zi tugaydi. */
export const WATCH_CHANGES_DAYS = 7;
/** «Tayyor bo'lganda» — buyurtma bir necha hafta turishi mumkin. */
export const WATCH_REACHES_DAYS = 60;

/** Bir taklifda ko‘pi bilan shuncha mijoz — ko‘prog‘i alohida ko‘rib chiqilsin. */
export const SCHEDULE_CALL_MAX = 10;

/** Tasdiq kartasi shuncha vaqt amal qiladi — eski karta eskirgan holatni bajarmasin. */
export const ACTION_TOKEN_TTL_SEC = 15 * 60;

/** Shoshilinch qilish so‘rovi — buyurtma raqami bilan birga bo‘lsa model shart emas. */
/** «#9 ni shoshilinchdan olib tashla», «shoshilinchlikni bekor qil». */
export const URGENT_CLEAR_INTENT =
  /endi shoshilinch emas|shoshilinch\S*.{0,25}(olib tashla|chiqar|bekor|yech|kerak emas|o[‘'`’]?chir)|(снять|убрать|отменить|сними|убери|отмени) срочн|срочност\S* (снять|убрать|отменить)|(unmark|remove) urgent/;

/**
 * Faqat BUYRUQ («shoshilinch qil»), xabar emas: «qilgan», «qilingan» — savol.
 * Yalang'och «срочн» rad etilgan: «сколько срочных заказов?» savoliga ham
 * «buyurtma raqami aytilmagan» deb javob berilardi (2026-12-22).
 */
export const URGENT_INTENT =
  /shoshilinch bo[‘'`’]?lsin|birinchi navbatga (qo[‘'`’]?y|ol)(?!il|gan|in)|shoshilinch(ga|ka)?\s+(qil(?!gan|ingan|in|di)|ol(?!gan|ingan|di)|o[‘'`’]?tkaz(?!il|gan)|utkaz(?!il|gan)|qo[‘'`’]?y(?!il|gan)|belgila(?!n|gan)|aylantir(?!il|gan))|(сделай|сделать|отметь|пометь|поставь|переведи).{0,40}срочн|mark (it )?urgent|make .{0,20}urgent/;

/** «… bo'lsa xabar ber» — kuzatuv so'rovi (raqam bilan birga bo'lsa model shart emas). */
export const WATCH_INTENT =
  /xabar ber|xabar qil|ogohlantir(?!ish)|kuzat(?!uv|ish)|сообщи|уведоми|дай знать|notify me|let me know|alert me/;

/** Haydovchi biriktirish — raqam + niyat aniq bo‘lsa model shart emas. */
export const ASSIGN_DRIVER_INTENT =
  /biriktir(?!il|gan)|tayinla(?!n|gan)|haydovchi\S*\s+(\S+\s+){0,3}(qo[‘'`’]?y|ber|yubor)(ing|gin|ib ber)?(?![\p{L}‘'`’])|(yetkazish|olib kelish|olib ketish)\S*\s+(\S+\s+){0,2}\S+(ga|ka|qa)\s+(ber|topshir)(?!il|gan)|[#№]\s*\d+\s*(ni|buyurtmani)\s+(\S+\s+)?\S+(ga|ka|qa)\s+(ber|topshir)(?!il|gan)|[#№]\s*\d+\s*(ga|buyurtmaga)\s+(\S+\s+)?\S+\s+borsin|assign(ing)? (a )?driver|назнач\S*.{0,30}водител/iu;

/** «№ 16 dan haydovchini olib tashla», «№ 16 dan Bekzodni olib tashla». */
export const RELEASE_DRIVER_INTENT =
  /[#№]\s*\d+\S*\s+(?:buyurtma\S*\s+)?(?:dan\s+)?(?!shoshilinch|izoh|chegirma|aksiya|gilam|buyum)\S+(?:ni|ini)\s+(?:olib tashla|bo[‘'`’]?shat|yech)(?!il|gan)|(?:haydovchi|yuvuvchi)\S*\s+(?:\S+\s+){0,3}(?:olib tashla|bo[‘'`’]?shat)(?!il|gan)|(?:сними|убери|снять|убрать)\s+(?:\S+\s+)?водителя/iu;

/**
 * Amal so‘ralgan savol. Faqat shunda taklif bosqichi ishlaydi: oddiy savolga
 * model o‘zicha amal o‘ylab topmasin va ortiqcha chaqiruv bo‘lmasin.
 * Tekshirish — `isActionRequest` (kirillcha ham).
 */
const ACTION_QUESTION =
  /izoh(ga)? (qo[‘'`’]?sh|yoz)|izohiga|eslat(?!ma)|(yodimga|esimga) sol|xabar yubor(?!il|gan)|xabar yoz(?!il|gan)|yozib yubor(?!il|gan)|yozib qo[‘'`’]?y|(ga|ka|qa) ayt(ib qo[‘'`’]?y)?(?![a-z])|bo[‘'`’]?lsa (ayt|bildir)|(ga|ka|qa) (vazifa|topshiriq) (ber|qo[‘'`’]?y|yubor|yoz)(?!il|gan|di|ma|ish)|(ga|ka|qa) yetkaz\s*:|oshsa ayt|добав.*коммент|напомни|напиши|add (a )?note|send (a )?message|qo[‘'`’]?ng[‘'`’]?iroq(ni|lar)? (qo[‘'`’]?y(?!il|gan)|belgila(?!n|gan)|rejala(b|ng)?(?![a-z]))|eslatma qo[‘'`’]?y(?!il|gan)|rejalashtir(?!il|gan)|запланируй|запланировать|schedule (a )?call|remind me/;

/** «Qarzdorlarni menga ayt» — ma'lumot so'rovi, xodimga xabar emas. */
const TELL_ME = /(menga|bizga)\s+ayt(ib)?\S*(\s+ber\S*)?/g;

/** Xodim biror ISHNI bajarishni so'rayaptimi (kirill, lotin, ruscha, inglizcha). */
export function isActionRequest(message: string): boolean {
  const folded = foldText(message).replace(TELL_ME, ' ');
  const lower = message.toLowerCase().replace(TELL_ME, ' ');
  // «№ 12 tayyor bo'lganda menga ayt» — `TELL_ME` uni savol deb olib tashlardi.
  if (
    parseReportRequest(message) !== null ||
    isMoveRequest(message) ||
    parseOfficeReport(message)?.topic === 'message' ||
    parseApproval(message) !== null ||
    parseMetricWatch(message) !== null ||
    isCustomerMessage(message) ||
    parseComplaintOpen(message) !== null ||
    parseStaffBroadcast(message) !== null ||
    parseAbsence(message) !== null ||
    isLeadAssign(message) ||
    // «№ 15 ga izoh: uyda it bor» — fe'lsiz.
    parseNoteRequest(message) !== null ||
    (parseLeadOutcome(message) !== null && !isQuestionLike(message)) ||
    isTypeChange(message) ||
    (extractOrderRef(message) &&
      (parseReach(message) ||
        (!isQuestionLike(message) &&
          (parseReschedule(message) ||
            parseOrderChange(message) ||
            parseComplaintClose(message)))))
  ) {
    return true;
  }
  return [
    ACTION_QUESTION,
    URGENT_INTENT,
    URGENT_CLEAR_INTENT,
    WATCH_INTENT,
    ASSIGN_DRIVER_INTENT,
    RELEASE_DRIVER_INTENT,
    ALERT_STOP_INTENT,
  ].some((re) => re.test(folded) || re.test(lower));
}

export type MarkUrgentParams = {
  orderId: string;
  orderNumber: number;
  reason: string;
  /** `true` — shoshilinchlikni OLIB TASHLASH (ekrandagi o'sha tugma). */
  clear?: boolean;
};
export type ScheduleCallParams = {
  customers: Array<{ id: string; name: string }>;
  /** ISO vaqt. */
  scheduledAt: string;
  note: string;
};

export type WatchOrderParams = {
  orderId: string;
  orderNumber: number;
  /** `stays` — N daqiqadan keyin ham shu holatda; `changes` — o'zgarsa; `reaches` — `target` ga yetganda. */
  kind: 'stays' | 'changes' | 'reaches';
  target?: ReachTarget;
  minutes: number;
  /** So'ralgan muddat chegaradan tashqarida bo'lsa — asl qiymat (kartada aytiladi). */
  requestedMinutes?: number;
  /** Taklif paytidagi holat (kartada ko'rsatiladi). */
  stage: string;
};

export type AssignDriverParams = {
  orderId: string;
  orderNumber: number;
  driverId: string;
  driverName: string;
  /** Qaysi bosqichga; yo'q — olib kelish (eski karta). */
  leg?: OrderLeg;
  /** Olib tashlash: `driverId` — hozirgi egasi, buyurtma navbatga qaytadi. */
  release?: true;
};

export type RescheduleOrderParams = {
  orderId: string;
  orderNumber: number;
  customerName: string | null;
  leg: OrderLeg;
  window: { at: string; end: string | null; kind: TimeWindowKind };
  /** Hozirgi kelishuv; `null` — vaqti yo'q edi. */
  before: RescheduleOrderParams['window'] | null;
};

export type ChangeOrderParams = {
  orderId: string;
  orderNumber: number;
  customerName: string | null;
} & (
  | { change: 'deadline'; deadline: string; before: string | null }
  | { change: 'type'; orderType: 'standard' | 'express' }
);

export type CloseComplaintParams = {
  complaintId: string;
  orderNumber: number;
  customerName: string | null;
  resolution: ComplaintSolution;
  note: string | null;
};

export type LeadOutcomeParams = {
  jti: string;
  requestId: string;
  name: string;
  result: 'no_answer' | 'callback' | 'declined';
  callbackAt?: string;
  declineReason?: string;
  /** Sabab nomi: korxona o'zi qo'shgan bo'lsa ham kartada to'g'ri chiqsin. */
  declineReasonName?: string;
  /** Nechanchi urinish; `closes` — shu bilan murojaat yopiladi. */
  attempt?: number;
  closes?: boolean;
  /** Mijozga botdan xabar ketadi. */
  tells?: boolean;
};

export type DecideRequestParams = {
  jti: string;
  kind: 'expense' | 'waiver';
  id: string;
  accept: boolean;
  amount: number;
  who: string | null;
  category: string | null;
  orderNumber: number | null;
  /** So'ragan odamning izohi yoki sababi. */
  note: string | null;
  /** Rad etish sababi. */
  reason: string | null;
  /** Korxona puli: tasdiq — «pul kassadan berildi» degani. */
  fromCash: boolean;
};

export type MarkAbsentParams = {
  staffId: string;
  staffName: string;
  /** YYYY-MM-DD */
  workDate: string;
  kind: AttendanceAbsenceKind;
  note: string;
};

export type AssignLeadParams = {
  requestId: string;
  name: string;
  staffId: string;
  staffName: string;
  /** Hozir kimda; `null` — hech kimda. */
  fromName: string | null;
};

export type AddOrderNoteParams = {
  orderId: string;
  orderNumber: number;
  note: string;
};

export type RemindMeParams = {
  text: string;
  /** ISO vaqt; takrorda — birinchisi. */
  dueAt: string;
  repeat?: ReminderRepeat;
  repeatDay?: number;
  /** Hamkasbga — kimga (`message_staff` rollari). */
  forId?: string;
  forName?: string;
  /** Matn emas, o'sha paytdagi raqam yuboriladi (`text` — nomi). */
  report?: ReportKind;
  /** Bor eslatmani surish: yangi vaqt `dueAt` da. */
  moveId?: string;
  /** Oldingi kartaning tuzatilgani — ekranda eskisi yopiladi. */
  replaces?: boolean;
  orderId?: string;
  orderNumber?: number;
};

export type MessageCustomerParams = {
  jti: string;
  customerId: string;
  name: string;
  text: string;
  orderId?: string;
  orderNumber?: number;
};

export type MessageGroupParams = {
  jti: string;
  group: StaffGroup;
  /** Karta chiqqan paytdagi son; oluvchilar bosilganda qayta olinadi. */
  count: number;
  text: string;
};

export type OpenComplaintParams = {
  orderId: string;
  orderNumber: number;
  customerName: string | null;
  reason: RatingReason;
  note: string;
};

/** `RATING_REASONS` nomlari — modelga ichki kod ko'rinmasin. */
export const COMPLAINT_REASON_UZ: Record<RatingReason, string> = {
  late: 'kechikish',
  stain: 'dog‘ yoki hid ketmagan',
  damaged: 'shikastlangan',
  service: 'xizmat va muomala',
  price: 'narx',
  other: 'boshqa',
};

export type MessageStaffParams = {
  staffId: string;
  staffName: string;
  text: string;
  orderId?: string;
  orderNumber?: number;
};

export type TellOfficeParams = {
  topic: OfficeTopic;
  to: OfficeTarget;
  text: string;
  /** Karta chiqqan paytdagi oluvchilar — kim bilishi xodimga ko'rinsin. */
  names: string[];
  orderId?: string;
  orderNumber?: number;
};

export type WatchMetricParams = {
  metric: MetricKey;
  direction: MetricDirection;
  threshold: number;
  /** «Kam bo'lsa» tekshiruv soati (daqiqa); «oshsa» — `null` (kun davomida). */
  checkMinute: number | null;
  daily: boolean;
  /** Birinchi tekshiruv bugunmi yoki ertaga (soat o'tib ketgan). */
  firstDay: 'today' | 'tomorrow';
  /** Hozirgi qiymat (karta uchun); olinmasa `null`. */
  current: number | null;
};

/**
 * Eslatma va kuzatuvlarni o'chirish — BITTA karta (nomi tarixiy). Ilgari
 * faqat ko'rsatkich kuzatuvi to'xtatilardi: eslatma va buyurtma kuzatuvini
 * bekor qilib bo'lmasdi, AI esa «Bosh sahifadagi kuzatuv bloki» ni to'qirdi.
 */
export type StopMetricWatchParams = {
  watches: Array<{
    id: string;
    metric: MetricKey;
    direction: MetricDirection;
    threshold: number;
  }>;
  reminders?: Array<{ id: string; text: string; dueAt: string }>;
  orderWatches?: Array<{
    id: string;
    orderNumber: number;
    kind: 'stays' | 'changes' | 'reaches';
  }>;
};

export type RecordExpenseParams = {
  /** Tokenning bir martalik kaliti (`assistant_action_uses.id`). */
  jti: string;
  amount: number;
  category: string;
  note: string;
  /** Xodim o'z cho'ntagidan to'lagan («o'z pulimdan»). */
  pocket: boolean;
  /** Kartadagi izoh: kassadan darhol ketadimi yoki kassir tasdig'ini kutadimi. */
  holds: boolean;
};

export type ReceiveDebtParams = {
  jti: string;
  customerId: string;
  customerName: string;
  amount: number;
  method: 'cash' | 'click';
  /** Taklif paytidagi qarz (kartada «qoladi» hisobi uchun). */
  debt: number;
  /** Mijoz raqam bilan aytilgan bo'lsa; ism yoki telefon bilan — yo'q. */
  orderNumber?: number;
};

export type SendPayLinkParams = {
  jti: string;
  orderId: string;
  orderNumber: number;
  customerName: string;
  amount: number;
  /** Buyurtmaning to'lanmagan qoldig'i (summa undan oshmaydi). */
  remaining: number;
};

/**
 * Buyurtma ochish (qora) — mijoz + xizmat + dona soni xodimning aniq
 * so'rovidan; `OrdersService.create` O'zi tekshiradi (mijoz faolmi, xizmat
 * mavjudmi, narx bormi). Bir martalik: `jti` (`assistant_action_uses`).
 */
const UNKNOWN_UZ = { name: 'ism', address: 'manzil', time: 'vaqt' };

export type CreateOrderDraftParams = {
  jti: string;
  /** `null` — yangi mijoz: buyurtma bilan birga ochiladi (`phone`). */
  customerId: string | null;
  customerName: string;
  /** Telefonning oxirgi 4 raqami — bir ismli odamlar adashmasin. */
  phoneTail: string;
  /** Kartada ko'rinadi; modelga aytiladigan matnda faqat oxiri (`phoneTail`). */
  fullPhone?: string;
  /** Oldingi kartaning tuzatilgani — ekranda eskisi yopiladi. */
  replaces?: boolean;
  newCustomer: boolean;
  phone?: string;
  /** Karta bor, ismi yo'q edi (javobsiz qo'ng'iroq) — ism ham yoziladi. */
  setName?: boolean;
  /** Xodim ismni bilmaydi — mijoz raqam bilan, «ismi noma'lum» ochiladi. */
  nameUnknown?: boolean;
  mode: 'workshop' | 'on_site';
  pickup: 'driver' | 'customer';
  express: boolean;
  /** Xodimning so'zi (xizmat, son, vaqt) — buyurtma izohiga. */
  note: string;
  blacklisted?: boolean;
  /** Qo'shimcha raqam (yangi mijoz) — xodim ikkita raqam aytgan. */
  phone2?: string;
  /** Aytilgan manzil — yangi mijozga yoki shu buyurtmaga yoziladi. */
  address?: string;
  /** Manzil aytilmagan, lekin mijoz kartasida bor — kartada ko'rsatiladi. */
  savedAddress?: string;
  /** Olib ketish yoki tashrif vaqti (ISO) — `time-window.util.ts` turlari. */
  window?: { at: string; end: string | null; kind: TimeWindowKind };
  /** Mijozda hali olib kelinmagan buyurtma bor — ikki marta ochilmasin. */
  openOrder?: { orderNumber: number };
  /** Xodim aytgan ism bazadagidan boshqa — odam adashmasin. */
  saidName?: string;
  /** Hali noma'lum — kartada «keyin to'ldiriladi» deb aytiladi. */
  unknown?: Array<'name' | 'address' | 'time'>;
  /** Karta berilgan vaqt (ms): shundan KEYIN ochilgan buyurtma — dublikat. */
  issuedAt?: number;
};

/**
 * Buyurtmani bekor qilish — `OrdersService.cancelOrder` bilan bir xil
 * (`category` + `reason` majburiy). To'lov qabul qilingan buyurtma rad
 * etiladi (avval refund) — servisning O'ZI tekshiradi. Bir martalik: `jti`.
 */
export type CancelOrderParams = {
  jti: string;
  orderId: string;
  orderNumber: number;
  category: CancelReasonCategory;
  reason: string;
};

/** «Eslatmani bekor qil», «#15 kuzatuvini to'xtat», «kuzatuvlarni o'chir». */
export const ALERT_STOP_INTENT =
  /(eslatma\S*|(?:avtomatik |o[‘'`’]?zi keladigan |har kungi |haftalik |kunlik |oylik )?hisobot\S*|kuzat\S*|ogohlantirish\S*|напомин\S*|наблюден\S*|отслежива\S*|reminder\S*|watch\S*|alert\S*).{0,30}(to[‘'`’]?xtat|bekor|o[‘'`’]?chir|olib tashla|отмен|удал|останов|выключ|stop|cancel|remove|delete)|(to[‘'`’]?xtat|bekor qil|o[‘'`’]?chir|отмени|удали|останови|stop|cancel|delete|remove).{0,30}(eslatma|kuzat|ogohlantirish|напомин|наблюден|отслежива|reminder|watch|alert)/;

export type AssistantActionProposal =
  | {
      token: string;
      type: 'mark_urgent';
      params: MarkUrgentParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'schedule_call';
      params: ScheduleCallParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'watch_order';
      params: WatchOrderParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'assign_driver';
      params: AssignDriverParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'reschedule_order';
      params: RescheduleOrderParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'change_order';
      params: ChangeOrderParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'close_complaint';
      params: CloseComplaintParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'open_complaint';
      params: OpenComplaintParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'lead_outcome';
      params: LeadOutcomeParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'decide_request';
      params: DecideRequestParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'mark_absent';
      params: MarkAbsentParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'assign_lead';
      params: AssignLeadParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'add_order_note';
      params: AddOrderNoteParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'remind_me';
      params: RemindMeParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'message_staff';
      params: MessageStaffParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'message_customer';
      params: MessageCustomerParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'message_group';
      params: MessageGroupParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'tell_office';
      params: TellOfficeParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'watch_metric';
      params: WatchMetricParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'stop_metric_watch';
      params: StopMetricWatchParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'record_expense';
      params: RecordExpenseParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'receive_debt';
      params: ReceiveDebtParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'send_pay_link';
      params: SendPayLinkParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'create_order_draft';
      params: CreateOrderDraftParams;
      expiresAt: string;
    }
  | {
      token: string;
      type: 'cancel_order';
      params: CancelOrderParams;
      expiresAt: string;
    };

export type AssistantActionResult =
  | { ok: true; type: 'mark_urgent'; orderNumber: number; cleared?: boolean }
  | { ok: true; type: 'schedule_call'; scheduled: number; skipped: number }
  | {
      ok: true;
      type: 'watch_order';
      orderNumber: number;
      kind: 'stays' | 'changes' | 'reaches';
      target?: ReachTarget;
      dueAt: string;
      /** Ro'yxatdagi id — kartadan darhol bekor qilish uchun. */
      alertId?: string;
    }
  | {
      ok: true;
      type: 'assign_driver';
      orderNumber: number;
      driverName: string;
      released?: true;
    }
  | {
      ok: true;
      type: 'reschedule_order';
      orderNumber: number;
      leg: OrderLeg;
      window: RescheduleOrderParams['window'];
    }
  | {
      ok: true;
      type: 'change_order';
      orderNumber: number;
      change: 'deadline' | 'type';
      deadline?: string;
      orderType?: 'standard' | 'express';
    }
  | { ok: true; type: 'close_complaint'; orderNumber: number }
  | { ok: true; type: 'open_complaint'; orderNumber: number }
  | {
      ok: true;
      type: 'decide_request';
      kind: DecideRequestParams['kind'];
      accept: boolean;
      amount: number;
    }
  | {
      ok: true;
      type: 'mark_absent';
      staffName: string;
      kind: AttendanceAbsenceKind;
    }
  | { ok: true; type: 'assign_lead'; name: string; staffName: string }
  | {
      ok: true;
      type: 'lead_outcome';
      result: LeadOutcomeParams['result'];
      name: string;
      callbackAt?: string;
    }
  | { ok: true; type: 'add_order_note'; orderNumber: number }
  | {
      ok: true;
      type: 'remind_me';
      dueAt: string;
      alertId?: string;
      repeat?: ReminderRepeat;
      report?: ReportKind;
      forName?: string;
      moved?: boolean;
    }
  | { ok: true; type: 'message_staff'; staffName: string }
  | { ok: true; type: 'message_customer'; name: string }
  | { ok: true; type: 'message_group'; group: StaffGroup; count: number }
  | { ok: true; type: 'tell_office'; names: string[] }
  | {
      ok: true;
      type: 'watch_metric';
      metric: MetricKey;
      daily: boolean;
      startsOn: string;
      endsOn: string;
      alertId?: string;
    }
  | { ok: true; type: 'stop_metric_watch'; stopped: number }
  | {
      ok: true;
      type: 'record_expense';
      amount: number;
      /** `pending` — kassir «Pul berildi» ni bosguncha kassadan ayirilmaydi. */
      status: 'approved' | 'pending';
    }
  | {
      ok: true;
      type: 'receive_debt';
      amount: number;
      customerName: string;
      debtAfter: number;
    }
  | { ok: true; type: 'send_pay_link'; orderNumber: number; amount: number }
  | {
      ok: true;
      type: 'create_order_draft';
      orderId: string;
      orderNumber: number;
      customerName: string;
    }
  | {
      ok: true;
      type: 'cancel_order';
      orderId: string;
      orderNumber: number;
    };

/** Model chiqishi — ishonchsiz manba, har maydon tekshiriladi. */
/** «+998935227640» → «+998 93 522 76 40». */
export const phoneText = (p: string): string =>
  p.replace(/^\+?998(\d{2})(\d{3})(\d{2})(\d{2})$/, '+998 $1 $2 $3 $4');

/** `describeProposalUz` — modelga aytilgan ko'rsatmalarsiz (odam o'qiydi). */
export function proposalTextUz(a: AssistantActionProposal): string {
  let text = describeProposalUz(a)
    .replace(/ \(summani AYNAN shunday ayting\)/, '')
    .replace(/, AYNAN shunday ayting/, '')
    .replace(/, shuni ayting$/, '');
  if (a.type === 'create_order_draft' && a.params.fullPhone) {
    const { customerName, fullPhone, phoneTail } = a.params;
    // Ismi noma'lum mijozda nom o'rnida raqamning o'zi turadi — ikki marta emas.
    text =
      customerName === fullPhone
        ? text.replace(`${customerName} (…${phoneTail})`, phoneText(fullPhone))
        : text.replace(`(…${phoneTail})`, `(${phoneText(fullPhone)})`);
  }
  if (a.type === 'watch_metric') {
    text = text.replace(a.params.metric, METRIC_LABEL_UZ[a.params.metric]);
  }
  return text;
}

const ABSENCE_UZ: Record<AttendanceAbsenceKind, string> = {
  sick: 'kasal',
  leave: 'javob olgan',
  unexcused: 'sababsiz',
};
const ORDER_TYPE_WORD = { standard: 'standart', express: 'tezkor' } as const;
const COMPLAINT_SOLUTION_UZ: Record<ComplaintSolution, string> = {
  rewash: 'bepul qayta yuvish',
  discount: 'chegirma yoki kechish',
  apology: 'uzr so‘raldi, mijoz rozi',
  unfounded: 'asossiz',
};

/** Bajarilgan amal — bitta gap (Telegram; ilovada matn frontendda). */
export function describeResultUz(r: AssistantActionResult): string {
  switch (r.type) {
    case 'record_expense':
      return r.status === 'approved'
        ? `Chiqim yozildi: ${som(r.amount)}`
        : `Chiqim yozildi: ${som(r.amount)} — kassir pulni bergach kassadan ayiriladi`;
    case 'receive_debt':
      return `${r.customerName} qarzidan ${som(r.amount)} qabul qilindi. Qolgan qarz: ${som(r.debtAfter)}`;
    case 'send_pay_link':
      return `№ ${r.orderNumber} uchun ${som(r.amount)} lik to‘lov havolasi yuborildi`;
    case 'create_order_draft':
      return `№ ${r.orderNumber} buyurtma ochildi — ${r.customerName}`;
    case 'cancel_order':
      return `№ ${r.orderNumber} buyurtma bekor qilindi`;
    case 'mark_urgent':
      return r.cleared
        ? `№ ${r.orderNumber} endi shoshilinch emas`
        : `№ ${r.orderNumber} shoshilinchga olindi`;
    case 'schedule_call':
      return r.scheduled
        ? `${r.scheduled} ta qo‘ng‘iroq rejalashtirildi`
        : 'Qo‘ng‘iroq rejalashtirilmadi — mijozda ochiq murojaat bor';
    case 'watch_order':
      return `№ ${r.orderNumber} kuzatuvga olindi`;
    case 'assign_driver':
      if (r.released) {
        return `№ ${r.orderNumber} dan ${r.driverName} olib tashlandi, buyurtma navbatda`;
      }
      return `№ ${r.orderNumber} ga ${r.driverName} biriktirildi`;
    case 'reschedule_order':
      return `№ ${r.orderNumber} ${LEG_UZ[r.leg]} vaqti: ${windowUz(r.window)}`;
    case 'change_order':
      return r.change === 'type'
        ? `№ ${r.orderNumber} endi ${ORDER_TYPE_WORD[r.orderType!]}`
        : `№ ${r.orderNumber} tayyor bo‘lish muddati: ${tashkentWhen(r.deadline!)}`;
    case 'decide_request':
      return `${som(r.amount)}lik ${r.kind === 'expense' ? 'chiqim' : 'kechish so‘rovi'} ${r.accept ? 'tasdiqlandi' : 'rad etildi'}`;
    case 'mark_absent':
      return `${r.staffName}: kelmadi deb yozildi (${ABSENCE_UZ[r.kind]})`;
    case 'assign_lead':
      return `${r.name} murojaati ${r.staffName} ga berildi`;
    case 'lead_outcome':
      return r.result === 'callback'
        ? `${r.name}: ${tashkentWhen(r.callbackAt!)} ga qayta qo‘ng‘iroq belgilandi`
        : r.result === 'declined'
          ? `${r.name}: voz kechdi deb yozildi`
          : `${r.name}: javob bermadi deb yozildi`;
    case 'open_complaint':
      return `№ ${r.orderNumber} bo‘yicha shikoyat qayd etildi`;
    case 'close_complaint':
      return `№ ${r.orderNumber} shikoyati yopildi`;
    case 'add_order_note':
      return `№ ${r.orderNumber} izohiga yozildi`;
    case 'remind_me':
      return r.moved
        ? `Eslatma surildi — ${tashkentWhen(r.dueAt)}`
        : `${r.report ? `Hisobot «${REPORT_UZ[r.report]}»` : r.forName ? `${r.forName} uchun eslatma` : 'Eslatma'} qo‘yildi — ${r.repeat ? `${REPEAT_UZ[r.repeat]}, birinchisi ` : ''}${tashkentWhen(r.dueAt)}`;
    case 'message_group':
      return `Xabar yuborildi: ${GROUP_UZ[r.group]}, ${r.count} kishi`;
    case 'message_customer':
      return `Mijozga yuborildi: ${r.name}`;
    case 'message_staff':
      return `${r.staffName} ga xabar yuborildi`;
    case 'tell_office':
      return `Xabar yuborildi: ${r.names.join(', ')}`;
    case 'watch_metric':
      return 'Kuzatuv qo‘yildi';
    case 'stop_metric_watch':
      return `${r.stopped} ta eslatma yoki kuzatuv o‘chirildi`;
  }
}

export type RawActionDraft = {
  /** Oldingi kartaning tuzatilgani (`movedReminder`). */
  replaces?: unknown;
  type?: unknown;
  /** Faqat server qo'yadi: shoshilinchlikni olib tashlash. */
  clear?: unknown;
  orderRef?: unknown;
  reason?: unknown;
  customerIds?: unknown;
  date?: unknown;
  note?: unknown;
  watchKind?: unknown;
  minutes?: unknown;
  driverId?: unknown;
  /** Eslatma soati `HH:MM` (Toshkent). */
  time?: unknown;
  /** Xabar oluvchi xodim (ro'yxatdan). */
  staffId?: unknown;
  // Faqat server qo'yadi (`reminder-rules.ts`), modelnikidan tozalanadi.
  repeat?: ReminderRepeat;
  repeatDay?: number;
  forStaffId?: string;
  target?: ReachTarget;
};

/**
 * Kuzatuv so'rovidan tur va muddat: «o'zgarsa» — `changes`, aks holda
 * `stays`; «30 daqiqa», «2 soat», «yarim soat». Muddat aytilmasa 30 daqiqa.
 * Chegara: 5 daqiqa … 7 kun (`requested` — chegaradan tashqari asl qiymat).
 */
export function parseWatchRequest(message: string): {
  kind: 'stays' | 'changes' | 'reaches';
  target?: ReachTarget;
  minutes: number;
  requested?: number;
} {
  const target = parseReach(message);
  if (target) return { kind: 'reaches', target, ...clampWatchMinutes(null) };
  const text = `${message.toLowerCase()} ${foldText(message)}`;
  const kind = /o[‘'`’]?zgar|uzgar|keyingi bosqich|измени|перейд|change/.test(
    text,
  )
    ? 'changes'
    : 'stays';
  let raw: number | null = null;
  const min = /(\d+)\s*(daqiqa|minut|min\b|мин)/.exec(text);
  const hour = /(\d+)\s*(soat|час|hour)/.exec(text);
  if (min) raw = Number(min[1]);
  else if (hour) raw = Number(hour[1]) * 60;
  else if (/yarim soat|полчаса|half an hour/.test(text)) raw = 30;
  return { kind, ...clampWatchMinutes(raw) };
}

export function clampWatchMinutes(raw: number | null): {
  minutes: number;
  requested?: number;
} {
  if (raw == null || !Number.isFinite(raw) || raw <= 0) {
    return { minutes: WATCH_DEFAULT_MINUTES };
  }
  const minutes = Math.min(
    WATCH_MAX_MINUTES,
    Math.max(WATCH_MIN_MINUTES, Math.round(raw)),
  );
  return minutes === raw ? { minutes } : { minutes, requested: raw };
}

/** Taklif natijasi: kartalar va karta CHIQMAGAN sabablar (model aytib bersin). */
export type ProposeOutcome = {
  proposals: AssistantActionProposal[];
  rejected: string[];
  /** Buyruq to'liq emas — karta o'rniga bitta savol (`direct-command.ts`). */
  ask?: Ask;
  /** Shu suhbatda ALLAQACHON ochilgan buyurtma — tuzatish endi unga tegishli. */
  openedOrder?: number;
};

export function actionsForRole(role: UserRole): AssistantActionType[] {
  return ASSISTANT_ACTION_TYPES.filter((t) =>
    ASSISTANT_ACTION_ROLES[t].includes(role),
  );
}

/**
 * Qo‘ng‘iroq vaqti: model bergan sana (`YYYY-MM-DD`) Toshkent 10:00 da;
 * sana yo‘q, noto‘g‘ri yoki o‘tmishda bo‘lsa — ertaga 10:00.
 * Bir yildan uzoq sana qabul qilinmaydi (modelning xato yili).
 */
export function resolveCallTime(
  raw: unknown,
  now = new Date(),
  /** Xodim aytgan soat `HH:MM` — ilgari tashlanib, doim 10:00 qo'yilardi. */
  time?: string,
): Date {
  const hhmm = time && /^\d{2}:\d{2}$/.test(time) ? time : '10:00';
  const today = tashkentDate(now);
  // Kun aytilmay soat aytilsa — shu soat hali kelmagan bo'lsa bugun.
  const sameDay = tashkentAt(today, hhmm);
  if (time && raw == null && sameDay > now) return sameDay;
  const tomorrow = tashkentAt(addDays(today, 1), hhmm);
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw))
    return tomorrow;
  const at = tashkentAt(raw, hhmm);
  if (Number.isNaN(at.getTime())) return tomorrow;
  if (at.getTime() <= now.getTime()) return tomorrow;
  if (at.getTime() - now.getTime() > 366 * 24 * 3600_000) return tomorrow;
  return at;
}

/** Toshkent (UTC+5, yozgi vaqtsiz) kalendar kuni. */
function tashkentDate(d: Date): string {
  return new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 10);
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function tashkentAt(day: string, hhmm: string): Date {
  return new Date(`${day}T${hhmm}:00+05:00`);
}

/**
 * Eslatma vaqti (Toshkent): `minutes` — hozirdan N daqiqa keyin; aks holda
 * `date` + `time` (sana bo'lmasa — bugun, o'tib ketgan bo'lsa — ertaga
 * shu soat). Chegaradan tashqari yoki tushunarsiz — `null` (karta chiqmaydi,
 * sababi aytiladi).
 */
export function resolveReminderTime(
  d: { minutes?: unknown; date?: unknown; time?: unknown },
  now = new Date(),
): Date | null {
  const max = now.getTime() + REMIND_MAX_DAYS * 24 * 3600_000;
  if (typeof d.minutes === 'number' && Number.isFinite(d.minutes)) {
    const m = Math.round(d.minutes);
    if (m < REMIND_MIN_MINUTES) return null;
    const at = new Date(now.getTime() + m * 60_000);
    return at.getTime() <= max ? at : null;
  }
  const time =
    typeof d.time === 'string'
      ? /^(\d{1,2}):(\d{2})$/.exec(d.time.trim())
      : null;
  if (!time || Number(time[1]) > 23 || Number(time[2]) > 59) return null;
  const hhmm = `${time[1].padStart(2, '0')}:${time[2]}`;
  const hasDate =
    typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date);
  const day = hasDate ? (d.date as string) : tashkentDate(now);
  let at = new Date(`${day}T${hhmm}:00+05:00`);
  if (Number.isNaN(at.getTime())) return null;
  if (at.getTime() <= now.getTime()) {
    if (hasDate) return null;
    at = new Date(`${addDays(day, 1)}T${hhmm}:00+05:00`);
  }
  return at.getTime() <= max ? at : null;
}

export function cleanText(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  return (
    v
      // eslint-disable-next-line no-control-regex
      .replace(/[\x00-\x1f\x7f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max)
  );
}

/**
 * Vaqt Toshkentda, tayyor matn: «bugun 12:19», «ertaga 09:00», «20-noyabr 15:00».
 * Modelga UTC ISO berilganda u Toshkentga o'girmay ko'chirardi (5 soat farq).
 */
export function tashkentWhen(iso: string, now = new Date()): string {
  const shift = (d: Date) => new Date(d.getTime() + 5 * 3_600_000);
  const t = shift(new Date(iso));
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const hm = t.toISOString().slice(11, 16);
  const today = shift(now);
  const tomorrow = new Date(today.getTime() + 86_400_000);
  if (day(t) === day(today)) return `bugun ${hm}`;
  if (day(t) === day(tomorrow)) return `ertaga ${hm}`;
  const months = [
    'yanvar',
    'fevral',
    'mart',
    'aprel',
    'may',
    'iyun',
    'iyul',
    'avgust',
    'sentabr',
    'oktabr',
    'noyabr',
    'dekabr',
  ];
  return `${t.getUTCDate()}-${months[t.getUTCMonth()]} ${hm}`;
}

/** Kelishilgan vaqt — ekrandagi so'zlar bilan («Ertaga, 14:00–17:00»). */
function windowUz(w: RescheduleOrderParams['window']): string {
  return (
    timeWindowLabel({
      at: new Date(w.at),
      end: w.end ? new Date(w.end) : null,
      kind: w.kind,
    }) ?? ''
  );
}

/** «85 000 so'm» — modelga AYNAN shu ko'rinishda (u raqamni qayta yozmasin). */
function som(n: number): string {
  return `${Math.round(n)
    .toLocaleString('ru-RU')
    .replace(/[\u00a0\u202f]/g, ' ')} so‘m`;
}

/** Prompt uchun taklif matni (o'zbekcha) — model kartani shu bilan tushuntiradi. */
export function describeProposalUz(a: AssistantActionProposal): string {
  if (a.type === 'mark_urgent') {
    if (a.params.clear) {
      return `№ ${a.params.orderNumber} buyurtmadan shoshilinchlikni olib tashlash`;
    }
    return `№ ${a.params.orderNumber} buyurtmani shoshilinch qilish, sabab: ${a.params.reason}`;
  }
  if (a.type === 'schedule_call') {
    return `${a.params.customers.length} ta mijozga qo‘ng‘iroq rejalashtirish (${a.params.customers
      .map((c) => c.name)
      .join(', ')}) — ${tashkentWhen(a.params.scheduledAt)}`;
  }
  if (a.type === 'assign_driver' && a.params.release) {
    return `№ ${a.params.orderNumber} ${LEG_UZ[a.params.leg ?? 'pickup']}idan ${a.params.driverName}ni olib tashlash (buyurtma navbatga qaytadi)`;
  }
  if (a.type === 'assign_driver') {
    return `№ ${a.params.orderNumber} ${LEG_UZ[a.params.leg ?? 'pickup']}iga biriktirish: ${a.params.driverName}`;
  }
  if (a.type === 'reschedule_order') {
    const p = a.params;
    return `№ ${p.orderNumber}${p.customerName ? ` (${p.customerName})` : ''} ${LEG_UZ[p.leg]} vaqti: ${p.before ? windowUz(p.before) : 'belgilanmagan'} → ${windowUz(p.window)}. Mijozga va biriktirilgan xodimga xabar boradi`;
  }
  if (a.type === 'change_order') {
    const p = a.params;
    const who = `№ ${p.orderNumber}${p.customerName ? ` (${p.customerName})` : ''}`;
    return p.change === 'type'
      ? `${who} ni ${ORDER_TYPE_WORD[p.orderType]} qilish. Katalog narxidagi buyumlar shu tur narxiga o‘tadi. Muddat qayta hisoblanadi (qo‘lda belgilangani o‘zgarmaydi)`
      : `${who} tayyor bo‘lish muddati: ${p.before ? tashkentWhen(p.before) : 'belgilanmagan'} → ${tashkentWhen(p.deadline)}. Mijozga xabar bormaydi`;
  }
  if (a.type === 'decide_request') {
    const p = a.params;
    const what = p.kind === 'expense' ? 'Chiqim' : 'Kechish so‘rovi';
    const about = [
      p.orderNumber ? `№ ${p.orderNumber}` : null,
      p.who,
      p.category ? EXPENSE_CATEGORY_LABEL_UZ[p.category] : null,
      p.note ? `izohi: «${p.note}»` : null,
    ]
      .filter(Boolean)
      .join(', ');
    const effect = p.accept
      ? p.kind === 'waiver'
        ? '. Bu pul mijozdan olinmaydi'
        : p.fromCash
          ? '. Pul kassadan berilgan deb yoziladi'
          : ''
      : `, sababi: «${p.reason}»${p.kind === 'waiver' ? `. ${som(p.amount)} ${p.who ?? 'xodim'} hisobidan ushlanadi` : ''}`;
    return `${what}ni ${p.accept ? 'tasdiqlash' : 'rad etish'}: ${som(p.amount)} (${about})${effect}`;
  }
  if (a.type === 'mark_absent') {
    const p = a.params;
    return `${p.staffName} ${p.workDate.split('-').reverse().join('.')} kuni kelmadi deb yozish, sababi: ${ABSENCE_UZ[p.kind]}. Xodimga xabar boradi`;
  }
  if (a.type === 'assign_lead') {
    const p = a.params;
    return `${p.name} murojaatini ${p.staffName} ga berish${p.fromName ? ` (hozir ${p.fromName} da)` : ''}`;
  }
  if (a.type === 'lead_outcome') {
    const p = a.params;
    const told = p.tells ? '. Mijozga botdan xabar boradi' : '';
    if (p.result === 'callback') {
      return `${p.name} murojaati: gaplashildi, qayta qo‘ng‘iroq ${tashkentWhen(p.callbackAt!)}`;
    }
    return p.result === 'declined'
      ? `${p.name} murojaatini yopish: voz kechdi, sababi: ${p.declineReasonName ?? 'boshqa'}${told}`
      : `${p.name} murojaati: javob bermadi, ${p.attempt}-urinish${p.closes ? '. Bu oxirgi urinish, murojaat yopiladi' : ''}${told}`;
  }
  if (a.type === 'open_complaint') {
    return `Shikoyatni qayd etish: № ${a.params.orderNumber}${a.params.customerName ? ` (${a.params.customerName})` : ''}, sababi «${COMPLAINT_REASON_UZ[a.params.reason]}», izoh «${a.params.note}»`;
  }
  if (a.type === 'close_complaint') {
    const p = a.params;
    return `№ ${p.orderNumber}${p.customerName ? ` (${p.customerName})` : ''} shikoyatini yopish, yechimi: ${COMPLAINT_SOLUTION_UZ[p.resolution]}${p.note ? `, izoh: «${p.note}»` : ''}`;
  }
  if (a.type === 'add_order_note') {
    return `№ ${a.params.orderNumber} buyurtma izohiga qo‘shish: «${a.params.note}»`;
  }
  if (a.type === 'remind_me') {
    const p = a.params;
    const when = `${p.repeat ? `${REPEAT_UZ[p.repeat]}, birinchisi ` : ''}${tashkentWhen(p.dueAt)} (Toshkent vaqti, AYNAN shunday ayting)`;
    if (p.report && !p.moveId) {
      return `O‘zi keladigan hisobot «${REPORT_UZ[p.report]}» — ${when}. Raqam o‘sha paytdagi bo‘ladi`;
    }
    if (p.moveId) return `Eslatmani surish: «${p.text}» — ${when}`;
    return `${p.forName ? `${p.forName} uchun eslatma` : 'Xodimning o‘ziga eslatma'} — ${when}: «${p.text}»`;
  }
  if (a.type === 'tell_office') {
    return `Idoraga xabar (${a.params.names.join(', ')}): «${a.params.text}»`;
  }
  if (a.type === 'message_group') {
    return `Ichki xabar: ${GROUP_UZ[a.params.group]}, ${a.params.count} kishi: «${a.params.text}»`;
  }
  if (a.type === 'message_customer') {
    const n = a.params.orderNumber;
    return `Mijozga xabar, korxona boti orqali (${a.params.name}${n ? `, № ${n}` : ''}): «${a.params.text}»`;
  }
  if (a.type === 'message_staff') {
    return `${a.params.staffName} ga ichki xabar: «${a.params.text}»`;
  }
  if (a.type === 'watch_metric') {
    const p = a.params;
    const unit =
      p.metric === 'revenue' || p.metric === 'expenses' ? 'so‘m' : 'ta';
    const when =
      p.checkMinute == null
        ? 'kun davomida, birinchi oshganda'
        : `${p.firstDay === 'tomorrow' ? 'ertadan boshlab ' : ''}soat ${String(Math.floor(p.checkMinute / 60)).padStart(2, '0')}:${String(p.checkMinute % 60).padStart(2, '0')} da`;
    return `Ko‘rsatkich kuzatuvi: ${p.metric} ${p.direction === 'below' ? 'dan kam' : 'dan oshsa'} — chegara ${p.threshold} ${unit}, tekshiruv ${when}, ${p.daily ? 'har kuni (30 kungacha)' : 'bir marta'}${p.current != null ? `; hozir ${p.current} ${unit}` : ''}`;
  }
  if (a.type === 'stop_metric_watch') {
    const p = a.params;
    const parts = [
      ...(p.reminders ?? []).map(
        (r) => `eslatma «${r.text}» (${tashkentWhen(r.dueAt)})`,
      ),
      ...(p.orderWatches ?? []).map((w) => `№ ${w.orderNumber} kuzatuvi`),
      ...p.watches.map((w) => `ko‘rsatkich kuzatuvi (${w.metric})`),
    ];
    return `O‘chirish: ${parts.join('; ')}`;
  }
  if (a.type === 'record_expense') {
    const p = a.params;
    return `Chiqim yozish: ${som(p.amount)}, turi «${EXPENSE_CATEGORY_UZ[p.category as ExpenseCategory] ?? p.category}», izoh «${p.note}»${p.pocket ? `, xodimning o‘z cho‘ntagidan — ${p.holds ? 'korxona unga qarz bo‘ladi' : 'rahbar tasdiqlagach korxona unga qaytaradi'}` : p.holds ? ' — kassadan darhol chiqadi' : ' — kassir «Pul berildi» ni bosgach kassadan ayiriladi'} (summani AYNAN shunday ayting)`;
  }
  if (a.type === 'receive_debt') {
    const p = a.params;
    return `${p.customerName} qarzidan ${som(p.amount)} (${p.method === 'click' ? 'Click' : 'naqd'}) qabul qilish, qarz ${som(p.debt)} → ${som(p.debt - p.amount)}`;
  }
  if (a.type === 'send_pay_link') {
    const p = a.params;
    return `№ ${p.orderNumber} (${p.customerName}) ga ${som(p.amount)} lik Click to‘lov havolasini korxona botida yuborish`;
  }
  if (a.type === 'create_order_draft') {
    const p = a.params;
    const how =
      p.mode === 'on_site'
        ? 'joyida yuvish'
        : `olib ketib yuvish, ${p.pickup === 'customer' ? 'mijoz o‘zi olib keladi' : 'haydovchi olib keladi'}${p.express ? ', tezkor' : ''}`;
    const when = p.window
      ? timeWindowLabel(
          {
            at: new Date(p.window.at),
            end: p.window.end ? new Date(p.window.end) : null,
            kind: p.window.kind,
          },
          'uz',
        )
      : null;
    const unknown = p.unknown?.map((k) => UNKNOWN_UZ[k]);
    return [
      `Yangi buyurtma: ${p.customerName} (…${p.phoneTail})${p.newCustomer ? ' — yangi mijoz' : ''}`,
      how,
      when,
      p.address
        ? `manzil: ${p.address}`
        : p.savedAddress && `manzil (kartadagi): ${p.savedAddress}`,
      p.note && `izoh: «${p.note}»`,
      unknown?.length && `aytilmagan: ${unknown.join(', ')}`,
      p.saidName &&
        `DIQQAT: siz «${p.saidName}» dedingiz, bazada bu raqam ${p.customerName} nomida`,
      p.openOrder &&
        `DIQQAT: bu mijozda olib kelinmagan № ${p.openOrder.orderNumber} buyurtma bor`,
      p.blacklisted && 'DIQQAT: mijoz qora ro‘yxatda',
    ]
      .filter(Boolean)
      .join(', ');
  }
  if (a.type === 'cancel_order') {
    const p = a.params;
    return `№ ${p.orderNumber} buyurtmani bekor qilish, sabab: «${p.reason}»`;
  }
  const p = a.params;
  const base =
    p.kind === 'reaches' && p.target
      ? `№ ${p.orderNumber} ${REACH_UZ[p.target]} xabar berish (${WATCH_REACHES_DAYS} kungacha kuzatiladi)`
      : p.kind === 'changes'
        ? `№ ${p.orderNumber} holati o‘zgarsa xabar berish (${WATCH_CHANGES_DAYS} kungacha kuzatiladi)`
        : `№ ${p.orderNumber} ${p.minutes} daqiqadan keyin ham shu holatda bo‘lsa xabar berish`;
  return p.requestedMinutes
    ? `${base} — so‘ralgan ${p.requestedMinutes} daqiqa chegaradan tashqarida (${WATCH_MIN_MINUTES} daqiqa … ${WATCH_MAX_MINUTES / 1440} kun), shuni ayting`
    : base;
}
