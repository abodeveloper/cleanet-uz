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
 *
 * ULASH KODI bilan ulanadi: rahbar o'z kompyuterida kod oladi, planshetda
 * esa `/kiosk` da shu kod kiritiladi. Shungacha `token_hash` bo'sh.
 * Ilgari rahbar planshetning O'ZIDA o'z paroli bilan tizimga kirishi
 * kerak edi — sexdagi ekranga rahbar parolini yozish noqulay va xavfli.
 */
@Entity('attendance_kiosks')
@Index(['companyId'])
export class AttendanceKiosk extends BaseTenantEntity {
  @Column({ type: 'varchar', length: 80 })
  name: string;

  /** Ulanguncha `null`. */
  @Column({ name: 'token_hash', type: 'varchar', length: 64, unique: true, nullable: true })
  tokenHash: string | null;

  /** Ulash kodi xeshi — faqat ulanmagan qurilmada, bir martalik. */
  @Column({ name: 'pairing_code_hash', type: 'varchar', length: 64, nullable: true, unique: true })
  pairingCodeHash: string | null;

  @Column({ name: 'pairing_expires_at', type: 'timestamptz', nullable: true })
  pairingExpiresAt: Date | null;

  @Column({ name: 'paired_at', type: 'timestamptz', nullable: true })
  pairedAt: Date | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;
}
