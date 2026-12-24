import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Mijoz maqolani ochdi — bir odamga bitta qator (takror ochish sanalmaydi).
 * Mehmon (raqamsiz) sanalmaydi: u kim ekani noma'lum.
 */
@Entity('article_views')
@Index('UQ_article_views_customer', ['articleId', 'customerId'], { unique: true })
export class ArticleView {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'article_id', type: 'uuid' })
  articleId: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @Column({ name: 'viewed_at', type: 'timestamptz', default: () => 'now()' })
  viewedAt: Date;
}
