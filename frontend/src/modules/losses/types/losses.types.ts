/**
 * Yo'qotish ISHI — buyum oqimdan chiqib ketgandan keyingi tergov.
 *
 * Backenddagi `order_item_loss_cases` qatorining oynasi. Buyum HOLATI
 * (`lost` / `cancelled`) va ish HOLATI ataylab ajratilgan: gilam topilmay
 * turib ham ish yopilgan bo'lishi mumkin («zararga yozildi»).
 */
export type LossCaseKind = 'not_arrived' | 'missing_at_dispatch' | 'lost';

/**
 * Holat IKKITA: ish biriktirilmaydi, shuning uchun «tergovda» degan
 * uchinchi qiymat ham yo'q — u tugma bosilganini ko'rsatardi, ishning
 * haqiqiy bosqichini emas.
 */
export type LossCaseStatus = 'open' | 'resolved';

export type LossCaseOutcome =
  | 'found'
  | 'compensated'
  | 'written_off'
  | 'entry_error';

/** Ro'yxat bo'limi — odatiysi OCHIQ ishlar. */
export type LossListSection = 'open' | 'closed' | 'all';

export interface LossCase {
  id: string;
  status: LossCaseStatus;
  kind: LossCaseKind;
  outcome: LossCaseOutcome | null;
  /** Nima bo'lgani — belgilagan odam yozgan sabab. */
  reason: string | null;
  /** Xulosa — ish yopilganda nima aniqlangani. */
  conclusion: string | null;
  /** Buyum qaysi bosqichdan chiqib ketgan. */
  fromStatus: string | null;
  /** Yo'qolgan deb BELGILANGAN payt (yo'qolish paytining o'zi emas). */
  openedAt: string;
  dueAt: string | null;
  closedAt: string | null;
  /** Muddat faqat OCHIQ ishda ma'noga ega — serverda shu qoida bilan. */
  overdue: boolean;
  /**
   * Buyum OXIRGI marta jismonan ishlangan payt (jurnaldan).
   * Yetkazishni rejalashtirish sanamaydi — operator gilamni ko'rmaydi.
   * `openedAt` bilan birga yo'qolish ORALIG'INI beradi.
   */
  lastSeenAt: string | null;
  /** O'sha jismoniy o'tishni bajargan xodim — izlash shu odamdan boshlanadi. */
  lastSeenByName: string | null;
  /** Lavozim — ism yonida ko‘rsatiladi. */
  lastSeenByRole: string | null;
  /** O'sha o'tishdagi bosqich (masalan `packaged`) — `fromStatus` emas. */
  lastSeenStatus: string | null;
  openedByName: string | null;
  openedByRole: string | null;
  closedByName: string | null;
  itemId: string;
  shortId: string;
  itemStatus: string;
  serviceName: string | null;
  /** Buyum qancha turardi — tovon kelishilayotganda kerak. */
  itemAmount: string;
  orderId: string;
  orderNumber: number;
  /** Buyurtma holati — «Topildi» ogohlantirishi uchun. */
  orderStatus: string;
  /** Buyurtmani odam bekor qilgan — «Topildi» uni qayta ochmaydi. */
  orderCancelledByStaff?: boolean;
  customerName: string | null;
  customerPhone: string | null;
  compensatedAmount: string;
  penaltyAmount: string;
  /** Sof zarar: mijozga to'langan − xodimdan undirilgan. */
  netLoss: string;
  /**
   * Qo'lda yopilgan (`compensated` / `written_off`) ishni qayta ochish
   * mumkinligi. «Topildi» / «xato yozuv» — false.
   */
  canReopen: boolean;
}

export interface LossCaseCompensation {
  id: string;
  amount: string;
  status: string;
  note: string | null;
  spentAt: string;
  category: string;
  paidBy: string;
  payerId: string | null;
  payerName: string | null;
  receiptUrl: string | null;
  createdByName: string | null;
  /** Ish ochiq yoki «Topildi» — noto‘g‘ri yozuvni o‘chirish mumkin. */
  canModify: boolean;
}

export interface LossCasePenalty {
  id: string;
  amount: string;
  note: string | null;
  recordedAt: string;
  workerName: string | null;
  recordedByName: string | null;
  /** Ish ochiq yoki «Topildi» — noto‘g‘ri jarimani o‘chirish mumkin. */
  canModify: boolean;
}

export interface LossCaseItemContext {
  width: string | null;
  length: string | null;
  area: string | null;
  quantity: number | null;
  unitType: string | null;
  unitPrice: string | null;
  rackNumber: string | null;
  intakeAreaName?: string | null;
  dryingAreaName?: string | null;
  rackAreaName?: string | null;
  dryingLocation: string | null;
  warehouseLocation: string | null;
  intakeLocation: string | null;
  /** Buyum summasi — tovon kelishilayotganda. */
  amount: string;
}

export interface LossCaseHistoryEntry {
  id: string;
  type: 'resolved' | 'reopened';
  at: string;
  actorName: string | null;
  actorRole: string | null;
  /** Yopishdagi natija yoki qayta ochishdagi OLDINGI natija. */
  outcome: LossCaseOutcome | string | null;
  conclusion: string | null;
  /** Faqat qayta ochishda — nima uchun ochilgani. */
  reason: string | null;
}

export interface LossCaseDetail extends LossCase {
  /** Shu odam tovon va jarima yoza oladi (qaror serverda). */
  canWriteMoney?: boolean;
  /** «Xato yozuv edi» — buyum chiqarish huquqi bor va buyum hali topilmagan. */
  canMarkMistake?: boolean;
  /** Izlash uchun qisqa buyum konteksti (o'lchov, joylar). */
  item: LossCaseItemContext;
  /**
   * Yopish / qayta ochish izi. Qatordagi outcome tozalansa ham
   * jurnal yozuvi shu yerda qoladi.
   */
  history: LossCaseHistoryEntry[];
  compensations: LossCaseCompensation[];
  penalties: LossCasePenalty[];
}

export interface LossListResponse {
  items: LossCase[];
}

export interface LossCounts {
  open: number;
  overdue: number;
  closed: number;
}

export interface LossStaffOption {
  id: string;
  fullName: string;
  role: string;
}

export interface LossListParams {
  section?: LossListSection;
  outcome?: LossCaseOutcome;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}

/** Yopishda tanlanadigan natijalar — «topildi» va «xato yozuv» bunda YO'Q. */
export type LossResolveOutcome = Extract<
  LossCaseOutcome,
  'compensated' | 'written_off'
>;

export interface ResolveLossCaseInput {
  outcome: LossResolveOutcome;
  conclusion: string;
}

export interface ReopenLossCaseInput {
  reason: string;
}
