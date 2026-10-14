import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * Telegram chatining doimiy tanlovlari (hozircha — til).
 *
 * Session'dan ALOHIDA: session har amaldan keyin tozalanadi, til esa
 * qolishi kerak. Mijoz jadvaliga ham yozilmaydi — bazada hali yo'q mehmon
 * (narxlarni ko'rayotgan bo'lajak mijoz) ham tilni tanlaydi. Kalit faqat
 * chat: odamning tili bot almashganda o'zgarmaydi.
 */
@Entity('telegram_chat_prefs')
export class TelegramChatPref {
  @PrimaryColumn({ name: 'chat_id', length: 64 })
  chatId: string;

  @Column({ length: 8 })
  locale: string;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
