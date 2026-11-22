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

  /**
   * Kabinet tili (`uz` | `ru` | `uz-cyrl` | `en`) — botdan kengroq. Bo'sh —
   * bot tili. Botda til tanlansa tozalanadi (oxirgi tanlov ustun).
   */
  @Column({ name: 'app_locale', type: 'varchar', length: 10, nullable: true })
  appLocale: string | null;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
