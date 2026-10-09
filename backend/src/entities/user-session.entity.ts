import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { SessionRevokeReason } from '../common/enums';
import { User } from './user.entity';

/**
 * Kirilgan qurilma — bitta kirish = bitta qator.
 *
 * Ilgari token faqat imzo bo'yicha tekshirilardi va parol o'zgarganda
 * ham ikkinchi qurilma 7 kungacha ishlayverardi: parolni almashtirishdan
 * maqsad aynan begonani chiqarish. Endi tokenda `sid` bor va
 * `JwtStrategy` har so'rovda shu qatorni tekshiradi — `revoked_at`
 * yozilishi bilan qurilma chiqib ketadi.
 *
 * Qator O'CHIRILMAYDI, yopiladi: kim, qachon va nega chiqargani iz
 * bo'lib qoladi.
 */
@Entity('user_sessions')
@Index(['userId', 'revokedAt'])
export class UserSession extends BaseTenantEntity {
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  /** `web` | `ios` | `android` — ro'yxatdagi ikonka uchun. */
  @Column({ type: 'varchar', length: 20 })
  platform: string;

  /** Mobil ilova yuboradi («iPhone 15 Pro»); web'da bo'sh — UA dan o'qiladi. */
  @Column({ name: 'device_name', type: 'varchar', length: 120, nullable: true })
  deviceName: string | null;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent: string | null;

  @Column({ name: 'ip_address', type: 'varchar', length: 64, nullable: true })
  ipAddress: string | null;

  /** Yuz tekshiruvi bilan ochilganmi — faqat ko'rsatish uchun. */
  @Column({ default: false })
  face: boolean;

  @Column({ name: 'last_seen_at', type: 'timestamptz' })
  lastSeenAt: Date;

  @Column({ name: 'last_ip', type: 'varchar', length: 64, nullable: true })
  lastIp: string | null;

  /** Token muddati — o'tgan sessiya ro'yxatda ko'rsatilmaydi. */
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @Column({
    name: 'revoked_reason',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  revokedReason: SessionRevokeReason | null;

  @Column({ name: 'revoked_by_id', type: 'uuid', nullable: true })
  revokedById: string | null;
}
