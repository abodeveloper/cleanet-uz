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
  createdAt: string;
}
