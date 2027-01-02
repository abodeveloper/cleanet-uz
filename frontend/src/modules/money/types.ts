export type MoneyPlaceKind = 'cash_drawer' | 'owner_cash' | 'bank' | 'card' | 'click' | 'rahmat';
export type MoneyTransferStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled';

/** Kassa (pul joyi). Balans `null` — bu kassaning pulini ko'rish huquqi yo'q. */
export interface MoneyPlace {
  id: string;
  kind: MoneyPlaceKind;
  /** Faqat kartada («Humo •1234»). */
  name?: string | null;
  userId: string | null;
  userName: string | null;
  /** Boshlang'ich pul kiritilganmi — 0 so'm bo'lsa ham. */
  openingConfirmed?: boolean;
  mine: boolean;
  balance: string | null;
  pendingIn: string | null;
  pendingOut: string | null;
  /** Bo'sh pul: balans − topshirilib, hali qabul qilinmagani. */
  available: string | null;
  /** Shu kassani boshqaradi: chiqim/oylik manbasi bo'la oladi. */
  canSend: boolean;
  /**
   * O'TKAZMA manbasi bo'la oladi. Kassir ishlaydigan umumiy kassada rahbar
   * uchun `false`: pulni kassir topshiradi, rahbar qabul qiladi.
   */
  canTransferFrom?: boolean;
  /** Bu joyga topshirgan pulim darhol o'tadi (aks holda oluvchi tasdiqlaydi). */
  instantIn?: boolean;
  /**
   * Faqat rahbarning O'Z kassasida, bir marta: ilgari o'zi mijozdan qabul
   * qilgan naqd — «bu pul sexdagi qutidami?» deb so'raladi.
   */
  moveHint?: { amount: string } | null;
  /**
   * Boshlang'ich qoldiq — tizimgacha shu joyda bo'lgan pul. `null` —
   * ko'rsatilmaydi (rahbar emas yoki Click hisobi).
   */
  openingBalance?: string | null;
  /**
   * Kassa birinchi marta sanalgan kun (YYYY-MM-DD, faqat rahbarga). Bor bo'lsa
   * boshlang'ich pul qoldiqni o'zgartirmaydi — shu kunning farqini izohlaydi.
   */
  openingCountedOn?: string | null;
}

export interface MoneyPlaceRef {
  id: string;
  kind: MoneyPlaceKind;
  name?: string | null;
  userName: string | null;
}

export interface SaveCardInput {
  name: string;
  userId?: string | null;
  archived?: boolean;
}

export interface MoneyTransfer {
  id: string;
  amount: string;
  status: MoneyTransferStatus;
  note: string | null;
  from: MoneyPlaceRef;
  to: MoneyPlaceRef;
  createdAt: string;
  createdByName: string | null;
  resolvedAt: string | null;
  resolvedByName: string | null;
  resolveNote: string | null;
  canConfirm: boolean;
  canCancel: boolean;
}

export type OwnerMovementKind = 'draw' | 'contribution';

/** Rahbar korxonadan olgan yoki korxonaga kiritgan pul. */
export interface OwnerMovement {
  id: string;
  kind: OwnerMovementKind;
  amount: string;
  note: string | null;
  occurredAt: string;
  place: MoneyPlaceRef;
  createdByName: string | null;
  cancelledAt: string | null;
  cancelledByName: string | null;
  cancelReason: string | null;
}

export interface CreateOwnerMovementInput {
  kind: OwnerMovementKind;
  placeId: string;
  amount: number;
  note?: string;
}

/**
 * Rahbar ola oladigan BO'SH PUL — hozirgi holat, davr yo'q:
 * qo'ldagi pul − xodimlarga to'lanadigan − tasdiqlanmagan chiqim − zaxira.
 */
export interface OwnerSummary {
  money: string;
  owedToStaff: string;
  pendingExpenses: string;
  reserve: string;
  /** Kamida 0. */
  available: string;
  /** Majburiyat + zaxira qo'ldagi puldan oshgan qismi (0 — yo'q). */
  shortfall: string;
  /** Click hisobi — qo'ldagi pulga kirmaydi (avval bankka tushadi). */
  click: string;
}

export type PlaceStatementPeriod = 'today' | 'last7' | 'thisMonth' | 'thisYear';

export type PlaceMovementType =
  | 'payment'
  | 'refund'
  | 'expense'
  | 'salary'
  | 'transfer_in'
  | 'transfer_out'
  | 'owner_draw'
  | 'owner_contribution'
  | 'opening'
  | 'cash_difference'
  | 'other';

/** Kassa tarixidagi bitta harakat. `amount` ishorali: musbat — kirdi. */
export interface PlaceMovement {
  key: string;
  at: string;
  type: PlaceMovementType;
  amount: string;
  /** Shu harakatdan KEYIN kassada qolgan pul. */
  balanceAfter: string;
  actorName: string | null;
  detail: {
    orderId?: string | null;
    orderNumber?: number | null;
    customerName?: string | null;
    paymentType?: string | null;
    collectedByName?: string | null;
    collectedByRole?: string | null;
    /** Pulni boshqa xodim yig'ib, kassada boshqa odam tasdiqlagan. */
    fromStaff?: boolean;
    category?: string | null;
    note?: string | null;
    workerName?: string | null;
    from?: MoneyPlaceRef | null;
    to?: MoneyPlaceRef | null;
    businessDate?: string | null;
    /** Kassa farqi kun yopishda emas, SMENA topshirishda yozilgan. */
    shift?: boolean;
    encashment?: boolean;
  };
}

/** Kassa tarixi: «bu pul bu yerga qanday kelib qoldi?». */
export interface PlaceStatement {
  place: MoneyPlaceRef & { userId: string | null; mine: boolean; canSend: boolean };
  from: string;
  to: string;
  balance: string;
  opening: string;
  closing: string;
  totalIn: string;
  totalOut: string;
  rows: PlaceMovement[];
  truncated: boolean;
}

export interface CreateMoneyTransferInput {
  fromPlaceId: string;
  toPlaceId: string;
  amount: number;
  note?: string;
  /** Oyna ochilganda yaratiladi — qayta yuborilsa ikkinchi o'tkazma bo'lmaydi. */
  requestId?: string;
}

export type CashShiftStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

/** Smena topshirish: ketayotgan kassir sanagan, kelayotgani qabul qiladi. */
export interface CashShiftRow {
  id: string;
  status: CashShiftStatus;
  countedAt: string;
  countedByName: string | null;
  expected: string;
  counted: string;
  /** sanalgan − bo'lishi kerak (kamomad manfiy). */
  difference: string;
  note: string | null;
  resolvedAt: string | null;
  resolvedByName: string | null;
  resolveNote: string | null;
  canAccept: boolean;
  canCancel: boolean;
}

export interface CashShiftList {
  /** Umumiy quti va kamida ikki kassir — aks holda smena ko'rsatilmaydi. */
  enabled: boolean;
  canCount: boolean;
  /** Hozir kassada bo'lishi kerak (ko'rish huquqi bo'lmasa `null`). */
  expected: string | null;
  rows: CashShiftRow[];
}
