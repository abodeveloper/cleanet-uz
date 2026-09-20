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
  createdAt: string;
  /** Ish haqi rejasi turi — reja yo‘q bo‘lsa null. */
  payStructure?: UserPayStructure | null;
}
