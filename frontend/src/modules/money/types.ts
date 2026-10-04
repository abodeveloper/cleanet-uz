export type MoneyPlaceKind = 'cash_drawer' | 'owner_cash' | 'bank' | 'card' | 'click';
export type MoneyTransferStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled';

/** Kassa (pul joyi). Balans `null` — bu kassaning pulini ko'rish huquqi yo'q. */
export interface MoneyPlace {
  id: string;
  kind: MoneyPlaceKind;
  /** Faqat kartada («Humo •1234»). */
  name?: string | null;
  userId: string | null;
  userName: string | null;
  mine: boolean;
  balance: string | null;
  pendingIn: string | null;
  pendingOut: string | null;
  /** Bo'sh pul: balans − topshirilib, hali qabul qilinmagani. */
  available: string | null;
  /** Shu kassadan pul topshira oladi (va unga kelganini qabul qiladi). */
  canSend: boolean;
  /**
   * Boshlang'ich qoldiq — tizimgacha shu joyda bo'lgan pul. `null` —
   * ko'rsatilmaydi (rahbar emas yoki Click hisobi).
   */
  openingBalance?: string | null;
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

export interface CreateMoneyTransferInput {
  fromPlaceId: string;
  toPlaceId: string;
  amount: number;
  note?: string;
}
