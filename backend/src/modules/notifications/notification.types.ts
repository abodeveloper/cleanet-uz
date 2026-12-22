import { NotificationCategory, NotificationChannel } from '../../common/enums';

// Router ishlab chiqaradigan bitta in-app bildirishnoma (bir foydalanuvchiga).
export interface RoutedNotification {
  recipientId: string;
  category: NotificationCategory;
  type: string;
  title: string;
  body?: string | null;
  data?: Record<string, unknown> | null;
  /**
   * KUZATUVCHI nusxasi (rahbar/menejer/operator «xabardor bo'lsin»).
   * Shaxsiy sozlama faqat shunga ta'sir qiladi (`notification-levels.ts`);
   * bajaruvchining o'z vazifasi haqidagi xabar hech qachon o'chmaydi.
   */
  watch?: boolean;
  /** Telegram tugmasi matni — `data.url` sahifasini ochadi (`staffLinkButton`). */
  button?: string;
}

// Router ishlab chiqaradigan tashqi xabar (mijozga SMS/Telegram).
export interface RoutedOutbound {
  channel: NotificationChannel;
  topic: string; // qaysi mavzu (sozlama filtri uchun)
  to: string;
  text: string;
  meta?: Record<string, unknown>;
}

// Router natijasi: kimlarga in-app, kimlarga tashqi xabar.
export interface RoutingResult {
  inApp: RoutedNotification[];
  outbound: RoutedOutbound[];
}
