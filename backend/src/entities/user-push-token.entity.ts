import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';

/**
 * Xodimning mobil qurilmasi (Expo push tokeni).
 *
 * Bir xodimda bir nechta qurilma bo'lishi mumkin (telefon + planshet),
 * shuning uchun bu alohida jadval. Token qurilmaga bog'langan: boshqa
 * xodim shu telefonga kirsa, token unga ko'chadi — shuning uchun `token`
 * global unikal va yangi egasiga qayta biriktiriladi.
 */
@Entity('user_push_tokens')
@Index(['companyId', 'userId'])
export class UserPushToken extends BaseTenantEntity {
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  /** Expo push tokeni: «ExponentPushToken[xxxxx]». */
  @Column({ type: 'varchar', length: 200, unique: true })
  token: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  platform: string | null;

  /**
   * Qaysi kirish (`user_sessions`) ro'yxatdan o'tkazgan. Sessiya yopilganda
   * token ham o'chiriladi — aks holda chiqarib yuborilgan telefon buyurtma
   * xabarlarini olishda davom etardi. Eski yozuvlarda bo'sh.
   */
  @Column({ name: 'session_id', type: 'uuid', nullable: true })
  sessionId: string | null;

  /** Oxirgi ro'yxatdan o'tish — eskirgan qurilmalarni tozalash uchun. */
  @Column({ name: 'last_seen_at', type: 'timestamptz' })
  lastSeenAt: Date;
}
