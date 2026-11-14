import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Mijoz botidagi AI savol-javobi. Uch vazifa:
 *  - suhbat xotirasi (shu chatning oxirgi savol-javoblari promptga);
 *  - kunlik chegara sanog'i (chat va korxona bo'yicha);
 *  - rahbar uchun iz: AI nimaga javob berolmadi (keyingi bosqich).
 * `CUSTOMER_AI_LOG_DAYS` kundan keyin o'chiriladi.
 *
 * `outcome`: `answered` — AI javobi ketdi; `rejected` — javob tekshiruvdan
 * o'tmadi (asossiz raqam, havola) — shablon; `failed` — model xatosi;
 * `limit` — chegara (model chaqirilmagan).
 */
export type CustomerBotAiOutcome = 'answered' | 'rejected' | 'failed' | 'limit';

@Entity('customer_bot_ai_messages')
@Index('IDX_customer_bot_ai_messages_chat', [
  'companyId',
  'chatId',
  'createdAt',
])
export class CustomerBotAiMessage extends BaseTenantEntity {
  @Column({ name: 'chat_id', type: 'varchar', length: 64 })
  chatId: string;

  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId: string | null;

  @Column({ type: 'text' })
  question: string;

  @Column({ type: 'text', nullable: true })
  answer: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  intent: string | null;

  @Column({ type: 'varchar', length: 16 })
  outcome: CustomerBotAiOutcome;
}
