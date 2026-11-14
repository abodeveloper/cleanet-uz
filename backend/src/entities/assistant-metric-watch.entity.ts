import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * AI yordamchi orqali qo'yilgan KO'RSATKICH kuzatuvi — «bugungi tushum
 * 1 mln dan kam bo'lsa ayt». Xabar FAQAT qo'ygan odamga. Har kun BIR MARTA
 * hukm qilinadi: `last_day` atomar yoziladi (`IS DISTINCT FROM` sharti).
 * Qoidalar — `metric-watch-rules.ts`.
 */
@Entity('assistant_metric_watches')
@Index('IDX_assistant_metric_watches_open', ['stoppedAt', 'startsOn'])
export class AssistantMetricWatch extends BaseTenantEntity {
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** `MetricKey`. */
  @Column({ type: 'varchar', length: 30 })
  metric: string;

  /** `below` | `above`. */
  @Column({ type: 'varchar', length: 10 })
  direction: string;

  @Column({ type: 'numeric', precision: 16, scale: 2 })
  threshold: string;

  /** «Kam bo'lsa» tekshiruv soati (Toshkent, kun ichidagi daqiqa). */
  @Column({ name: 'check_minute', type: 'int', nullable: true })
  checkMinute: number | null;

  @Column({ type: 'boolean', default: false })
  daily: boolean;

  /** Birinchi va oxirgi tekshiruv kuni (Toshkent, `YYYY-MM-DD`). */
  @Column({ name: 'starts_on', type: 'varchar', length: 10 })
  startsOn: string;

  @Column({ name: 'ends_on', type: 'varchar', length: 10 })
  endsOn: string;

  /** Hukm qilingan oxirgi kun — shu kuni qayta tekshirilmaydi. */
  @Column({ name: 'last_day', type: 'varchar', length: 10, nullable: true })
  lastDay: string | null;

  @Column({
    name: 'last_value',
    type: 'numeric',
    precision: 16,
    scale: 2,
    nullable: true,
  })
  lastValue: string | null;

  @Column({ name: 'fired_count', type: 'int', default: 0 })
  firedCount: number;

  @Column({ name: 'stopped_at', type: 'timestamptz', nullable: true })
  stoppedAt: Date | null;

  /** `done` | `expired` | `replaced` | `stopped` | `no_access`. */
  @Column({ name: 'stop_reason', type: 'varchar', length: 20, nullable: true })
  stopReason: string | null;
}
