import { NotificationChannel } from '../../../common/enums';

// Tashqi kanal orqali (mijozga) yuboriladigan xabar. In-app bildirishnomalardan farqli
// o'laroq bular DB'da inbox sifatida saqlanmaydi — faqat yetkaziladi.
export interface OutboundMessage {
  channel: NotificationChannel;
  to: string; // telefon raqami (SMS) yoki Telegram chat_id
  text: string;
  companyId: string;
  meta?: Record<string, unknown>;
}

// Har bir tashqi kanal shu interfeysni amalga oshiradi. Yangi provayder qo'shish =
// shu interfeysni implement qilib, NotificationsModule providerlariga qo'shish.
export interface ExternalChannel {
  readonly channel: NotificationChannel;
  send(message: OutboundMessage): Promise<void>;
}

// DI token — barcha tashqi kanallarni bitta massiv sifatida inject qilish uchun.
export const EXTERNAL_CHANNELS = Symbol('EXTERNAL_CHANNELS');
