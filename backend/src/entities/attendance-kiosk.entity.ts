import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Korxonadagi DAVOMAT QURILMASI — eshik oldidagi planshet yoki kamerali
 * noutbuk. Xodim sessiyasi EMAS: uning kaliti faqat davomat belgilay oladi,
 * buyurtma, pul yoki sozlamalarni ko'rmaydi.
 *
 * Kalit bazada XESH holida turadi (`token_hash`) — baza sizib chiqsa ham
 * qurilma nomidan belgilab bo'lmasin. Rahbar qurilmani o'chirsa
 * (`revoked_at`) kalit darhol ishlamay qoladi.
 */
@Entity('attendance_kiosks')
@Index(['companyId'])
export class AttendanceKiosk extends BaseTenantEntity {
  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ name: 'token_hash', type: 'varchar', length: 64, unique: true })
  tokenHash: string;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;
}
