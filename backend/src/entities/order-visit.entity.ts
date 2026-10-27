import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Order } from './order.entity';

/**
 * Haydovchining mijozga TASHRIFI — buyurtma bosqichi (`leg`) bo'yicha bitta
 * qator: olib kelish (`pickup`) yoki yetkazish (`delivery`).
 *
 * Joy nuqtalari 30 kunda o'chadi, nizoda esa dalil keyin ham kerak — shuning
 * uchun natija alohida saqlanadi. Ikki bosqichda to'ldiriladi:
 * - JONLI (har daqiqa): mijoz nuqtasidan 150 m ichiga kirgan payt
 *   (`arrived_at`), 2 daqiqa turgach tasdiq (`confirmed_at` — shunda
 *   `DRIVER_ARRIVED` hodisasi bir marta yoziladi), chiqib ketgan payt;
 * - YAKUNIY (bosqich tugagach): nuqtalardan aniq qayta hisob, «Oldim» /
 *   «Topshirdim» paytidagi masofa (`action_distance_m`) va mijoz joyi
 *   kiritilmagan bo'lsa — haydovchi to'xtagan joy taklifi (`suggest_*`).
 */
@Entity('order_visits')
@Unique('UQ_order_visits_leg', ['orderId', 'leg'])
@Index('IDX_order_visits_company', ['companyId', 'createdAt'])
export class OrderVisit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order?: Order;

  /** `VisitLeg`: `pickup` | `delivery`. */
  @Column({ type: 'varchar', length: 10 })
  leg: string;

  @Column({ name: 'driver_id', type: 'uuid', nullable: true })
  driverId: string | null;

  /** Joy qaysi mashina trackeridan (telefon bo'lsa — bo'sh). «Xaritada ko'rish» shu mashina sahifasiga. */
  @Column({ name: 'vehicle_id', type: 'uuid', nullable: true })
  vehicleId: string | null;

  @Column({ name: 'arrived_at', type: 'timestamptz', nullable: true })
  arrivedAt: Date | null;

  @Column({ name: 'confirmed_at', type: 'timestamptz', nullable: true })
  confirmedAt: Date | null;

  @Column({ name: 'left_at', type: 'timestamptz', nullable: true })
  leftAt: Date | null;

  @Column({ name: 'min_distance_m', type: 'real', nullable: true })
  minDistanceM: number | null;

  /** `tracker` | `phone`; bo'sh — joy ma'lumoti yo'q edi. */
  @Column({ type: 'varchar', length: 8, nullable: true })
  source: string | null;

  /** «Mashinaga oldim» (olib kelish) yoki «Topshirdim» (yetkazish) bosilgan payt. */
  @Column({ name: 'action_at', type: 'timestamptz', nullable: true })
  actionAt: Date | null;

  /** O'sha paytda mijozdan masofa (m); joy bo'lmasa — bo'sh. */
  @Column({ name: 'action_distance_m', type: 'real', nullable: true })
  actionDistanceM: number | null;

  /** Mijoz joyi kiritilmagan edi — haydovchi «oldim» paytida to'xtagan joy (operator tasdiqlaydi). */
  @Column({ name: 'suggest_lat', type: 'double precision', nullable: true })
  suggestLat: number | null;

  @Column({ name: 'suggest_lng', type: 'double precision', nullable: true })
  suggestLng: number | null;

  /**
   * Haydovchi «Yetib keldim» bosgan payt — uning o'z bayonoti, joydan
   * aniqlangan tashrifdan alohida (yakuniy hisob uni qayta yozmaydi).
   * Mijozga xabar shu paytda ketadi.
   */
  @Column({ name: 'button_at', type: 'timestamptz', nullable: true })
  buttonAt: Date | null;

  /** Tugma paytidagi joydan tasdiqlangan mijoz nuqtasigacha; joy/nuqta yo'q — `null`. */
  @Column({ name: 'button_distance_m', type: 'real', nullable: true })
  buttonDistanceM: number | null;

  /** Yakuniy hisob qilindi — jonli skaner bu qatorga endi tegmaydi. */
  @Column({ name: 'finalized_at', type: 'timestamptz', nullable: true })
  finalizedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
