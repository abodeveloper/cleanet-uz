import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from './user.entity';

/**
 * Biznes tahlili topilmasi — HOLAT emas, hayot sikli bor yozuv
 * (`business-findings-rules.ts`). Bitta tekshiruv (`check_id`) bo'yicha
 * korxonada bitta OCHIQ qator (qisman unikal indeks); har tahlilda
 * yangilanadi (`last_seen_at`, daraja, dalillar), muammo yo'qolsa
 * `resolved`. Tarix qoladi — «bu muammo necha marta qaytdi?».
 *
 * «Ko'rdim» (`acknowledged_*`) — rahbar xabardor; ertalabki xabarda
 * takrorlanmaydi. Daraja oshsa belgi yechiladi.
 */
@Entity('business_findings')
@Index('UQ_business_findings_open', ['companyId', 'checkId'], {
  unique: true,
  where: `"status" = 'open'`,
})
@Index('IDX_business_findings_company_status', ['companyId', 'status'])
export class BusinessFinding {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  /** Tekshiruv kodi (`business-health.service.ts` → `checks()`). */
  @Column({ name: 'check_id', type: 'varchar', length: 40 })
  checkId: string;

  @Column({ type: 'varchar', length: 20 })
  area: string;

  /** `critical` | `warning` | `info` — oxirgi tahlildagi. */
  @Column({ type: 'varchar', length: 10 })
  severity: string;

  /** `open` | `resolved`. */
  @Column({ type: 'varchar', length: 10, default: 'open' })
  status: string;

  @Column({ type: 'varchar', length: 300 })
  title: string;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  facts: string[];

  @Column({ type: 'varchar', length: 500, default: '' })
  action: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  href: string | null;

  @Column({
    name: 'first_seen_at',
    type: 'timestamptz',
    default: () => 'now()',
  })
  firstSeenAt: Date;

  @Column({ name: 'last_seen_at', type: 'timestamptz', default: () => 'now()' })
  lastSeenAt: Date;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  @Column({ name: 'acknowledged_at', type: 'timestamptz', nullable: true })
  acknowledgedAt: Date | null;

  @Column({ name: 'acknowledged_by_id', type: 'uuid', nullable: true })
  acknowledgedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'acknowledged_by_id' })
  acknowledgedBy?: User | null;
}
