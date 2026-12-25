import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * AI yordamchi shu xodim haqida DOIM eslab turadigan bitta gap («Eslab qol:
 * hisobotni qisqa yoz»). Faqat xodimning o'z so'zi, faqat o'ziga ko'rinadi.
 */
@Entity('assistant_memories')
@Index('IDX_assistant_memories_user', ['userId', 'createdAt'])
export class AssistantMemory extends BaseTenantEntity {
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 200 })
  text: string;
}
