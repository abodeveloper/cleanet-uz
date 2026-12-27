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
  /** Hamma operatorga bir xil: qo'ng'iroqchada «Umumiy» yorlig'ida (`operator-tab.ts`). */
  shared?: boolean;
  /**
   * Operatorga: ro'yxat o'ziniki (o'zi ochgan yoki operatorsiz ochilgan buyurtmalar) — «Menga tegishli».
   * Bitta buyurtmali xabarda kerak emas: uni `operatorTabs` buyurtmadan o'zi topadi.
   */
  mine?: boolean;
  /**
   * Takrorlanadigan holat («haydovchi yetmayapti») — yangi qator emas, borining
   * o'zi yangilanadi va telefonga qayta ketmaydi. `repeatFor` yo'q — faqat operatorda.
   */
  repeatKey?: string;
  repeatFor?: 'operator' | 'all';
  /** Faqat qo'ng'iroqcha ro'yxatida: oynacha, push va Telegram yo'q. */
  quiet?: boolean;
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
