import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from './user.entity';

/**
 * Haydovchining telefonidan kelgan joy nuqtasi.
 *
 * Faqat haydovchi YO'LDA bo'lganda yoziladi (`driver-tracking-rules.ts`) —
 * shaxsiy vaqt kuzatilmaydi. Muddati o'tgani o'chiriladi
 * (`DRIVER_TRACK_RETENTION_DAYS`). Jadval faqat qo'shiladi, yangilanmaydi —
 * shuning uchun `updated_at` yo'q.
 */
@Entity('driver_location_points')
@Index(['companyId', 'userId', 'recordedAt'])
@Index(['recordedAt'])
export class DriverLocationPoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'double precision' })
  lat: number;

  @Column({ type: 'double precision' })
  lng: number;

  /** Telefon aytgan xatolik (metr). */
  @Column({ type: 'real', nullable: true })
  accuracy: number | null;

  /** Tezlik (m/s), telefon bergan bo'lsa. */
  @Column({ type: 'real', nullable: true })
  speed: number | null;

  /**
   * Manba: `web` — brauzer (haydovchi sahifasi ochiq paytda; sahifa yopilsa
   * tabiiy uziladi), bo'sh — mobil ilova (fonda ham yuboradi).
   */
  @Column({ type: 'varchar', length: 8, nullable: true })
  source: 'web' | null;

  /** Telefonda olingan payt — internet uzilsa nuqtalar keyin keladi. */
  @Column({ name: 'recorded_at', type: 'timestamptz' })
  recordedAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
