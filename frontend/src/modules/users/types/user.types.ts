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
  createdAt: string;
}
