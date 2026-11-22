import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Service } from './service.entity';

/**
 * Korxona portfoliosi — «oldin / keyin» juftligi, mijoz botida va Mini
 * App'da ko'rsatiladi.
 *
 * Tizimdagi buyurtma rasmlariga BOG'LANMAYDI va bu ataylab (foydalanuvchi
 * bilan kelishilgan): portfolio — korxona tanlab joylaydigan reklama, ish
 * jarayonining yozuvi emas.
 */
@Entity('portfolio_items')
@Index(['companyId', 'sortOrder'])
export class PortfolioItem extends BaseTenantEntity {
  @Column({ name: 'before_photo', type: 'varchar', length: 512 })
  beforePhoto: string;

  @Column({ name: 'after_photo', type: 'varchar', length: 512 })
  afterPhoto: string;

  /** Bot albomi uchun «oldin | keyin» birlashtirilgan rasm (serverda yasaladi). */
  @Column({ name: 'combined_photo', type: 'varchar', length: 512, nullable: true })
  combinedPhoto: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  title: string | null;

  /** Ish haqida 1–2 jumla (nima bo'lgan, nima qilindi) — Mini App'da nom ostida. */
  @Column({ type: 'varchar', length: 300, nullable: true })
  description: string | null;

  /** Ixtiyoriy — Mini App'da narx va «Buyurtma berish» shu xizmatdan. */
  @Column({ name: 'service_id', type: 'uuid', nullable: true })
  serviceId: string | null;

  @ManyToOne(() => Service, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'service_id' })
  service?: Service | null;

  @Column({ type: 'boolean', default: true })
  published: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;
}
