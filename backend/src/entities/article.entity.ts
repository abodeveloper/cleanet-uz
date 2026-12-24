import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Service } from './service.entity';

export type ArticleStatus = 'draft' | 'published';

/** Maqolaning bir qismi: kichik sarlavha, matn va ixtiyoriy rasm. */
export type ArticleSection = { title: string; text: string; photo: string | null };

/**
 * Mijozlarga foydali maslahat («Gilam uzoq xizmat qilishi uchun 5 ta qoida»).
 * E'londan farqi: MUDDATI YO'Q, uzun va qismlarga bo'lingan — shuning uchun
 * alohida jadval (e'lonning 800 belgisi va «Amal qiladi» kuni maqolaga
 * to'g'ri kelmasdi; egasi 2026-12-24).
 */
@Entity('articles')
@Index('IDX_articles_company_status', ['companyId', 'status'])
export class Article extends BaseTenantEntity {
  @Column({ type: 'varchar', length: 120 })
  title: string;

  /** Bir gap — bosh sahifada va botda shu ko'rinadi. */
  @Column({ type: 'varchar', length: 300, default: '' })
  summary: string;

  /** `/uploads/articles/<korxona>/…` — faqat o'z yuklamasi. */
  @Column({ type: 'varchar', length: 512, nullable: true })
  photo: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  sections: ArticleSection[];

  /** Maqola ostida shu xizmatga «Buyurtma berish» turadi. */
  @Column({ name: 'service_id', type: 'uuid', nullable: true })
  serviceId: string | null;

  @ManyToOne(() => Service, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'service_id' })
  service?: Service | null;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: ArticleStatus;

  /** Birinchi chiqarilgan payt — tahrir uni o'zgartirmaydi. */
  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;
}
