import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Mijoz e'lonni Kabinetda ko'rdi / tugmasini bosdi — bir odamga bitta qator
 * (takror ochish sanalmaydi). Mehmon (raqamsiz) sanalmaydi — u kim ekani
 * noma'lum. «Murojaat keldi» shundan: tugmani bosgan odamning keyingi
 * 7 kundagi murojaati (`ANNOUNCEMENT_REQUEST_DAYS`).
 */
@Entity('announcement_views')
@Index('UQ_announcement_views_customer', ['announcementId', 'customerId'], { unique: true })
export class AnnouncementView {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'announcement_id', type: 'uuid' })
  announcementId: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @Column({ name: 'viewed_at', type: 'timestamptz', default: () => 'now()' })
  viewedAt: Date;

  @Column({ name: 'clicked_at', type: 'timestamptz', nullable: true })
  clickedAt: Date | null;
}
