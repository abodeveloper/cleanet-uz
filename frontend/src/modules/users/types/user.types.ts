export type UserPayStructure = 'work_only' | 'base_only' | 'base_and_work';

export interface UserItem {
  id: string;
  fullName: string;
  phone: string;
  role: string;
  isActive: boolean;
  avatarUrl: string | null;
  monthlySalary: string;
  telegramChatId: string | null;
  telegramUsername: string | null;
  /** IP telefoniyadagi ichki raqam (masalan '101'). */
  telephonyExtension: string | null;
  /** Hozir SSE orqali ulanganmi. */
  isOnline?: boolean;
  /** Oxirgi faollik (ISO). */
  lastSeenAt?: string | null;
  /** Birinchi kirish (ISO). `null` — hisob ochilgan, lekin HALI KIRMAGAN. */
  firstLoginAt?: string | null;
  createdAt: string;
  /** Ish haqi rejasi turi — reja yo‘q bo‘lsa null. */
  payStructure?: UserPayStructure | null;
  /**
   * Ish haqi rejasi rahbar tomonidan saqlanmagan — xodim ishga qo'yilmaydi
   * (backend `company-readiness.ts`). Rahbarda yo'q.
   */
  payPlanMissing?: boolean;
  /**
   * Yuzi kiritilmagan — faqat «Yuz orqali kirish» yoqilgan korxonada
   * keladi (o'shanda bunday xodim tizimga KIRA OLMAYDI).
   */
  faceMissing?: boolean;
  /**
   * Ishdan ketgan kun (oxirgi ish kuni) — ochiq ish davri yo'q bo'lsa.
   * Bloklashdan ALOHIDA: bloklangan xodim ishlayotgan bo'lishi mumkin.
   * Faqat ro'yxatda keladi.
   */
  leftOn?: string | null;
  /** Haydovchining doimiy mashinasi (`vehicles.default_driver_id`). */
  defaultVehicle?: { id: string; name: string; plateNumber: string | null } | null;
  /** Kassirning mas'ul kassasi (`money_places`, `cash_drawer`). */
  cashDrawer?: { id: string; name: string | null } | null;
  /**
   * Amaldagi davomat jadvali — faqat davomat YOQILGAN korxonada keladi.
   * `locationChecked: null` — joy tekshiruvi umuman qo'llanmaydi.
   */
  attendance?: UserAttendanceSummary | null;
}

export interface UserAttendanceSummary {
  exempt: boolean;
  workStart: number;
  workEnd: number;
  workDays: number[];
  ownHours: boolean;
  ownDays: boolean;
  locationChecked: boolean | null;
  locationOwn: boolean;
}
