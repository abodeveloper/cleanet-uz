import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Murojaatdagi ICHKI izoh — faqat xodimlar ko'radi («Yozishmalar»da suhbat
 * orasida sariq qator). Mijozga ham, AI agentiga ham BERILMAYDI: shuning
 * uchun `instagram_messages` ga emas, alohida jadvalga yoziladi.
 */
@Entity('order_request_notes')
@Index(['requestId', 'createdAt'])
export class OrderRequestNote extends BaseTenantEntity {
  @Column({ name: 'request_id', type: 'uuid' })
  requestId: string;

  @Column({ name: 'author_id', type: 'uuid', nullable: true })
  authorId: string | null;

  @Column({ type: 'text' })
  text: string;
}
