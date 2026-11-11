import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Kim/nima ochdi yoki yopdi: haydovchining o'z tugmasi, davomat, yoki
 * haydovchining O'ZI qilgan ish amali — yo'lga chiqdi (`trip`), mashinani
 * o'zi oldi (`vehicle`). Ish qilayotgan odam «ish kuni boshlanmagan» bo'lib
 * turmasin (productionda safardagi haydovchi shunday ko'ringan).
 */
export const DRIVER_DUTY_SOURCES = ['button', 'attendance', 'trip', 'vehicle'] as const;
export type DriverDutySource = (typeof DRIVER_DUTY_SOURCES)[number];

/**
 * Haydovchining ISH KUNI — «Ishni boshlash» → «Ishni tugatish». Tizim
 * buyurtmani faqat ish kunini boshlagan haydovchiga beradi (Tookan /
 * Onfleet'dagi «On duty» bilan bir xil ma'no). Ilgari «ishda» TAXMIN edi:
 * mashina olgan yoki bugun biror amal qilgan haydovchi ishda sanalardi.
 *
 * Davomatdan ATAYLAB alohida: davomat — korxona tanlovi (yuz, joy, ish
 * haqi), ish kuni esa har haydovchida bor. Davomat yoqilgan bo'lsa
 * «Ishga keldim» shu yozuvni o'zi ochadi, «Ishdan ketdim» — yopadi.
 */
@Entity('driver_duty_days')
@Index('UQ_driver_duty_days_day', ['userId', 'workDate'], { unique: true })
export class DriverDutyDay {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** Toshkent kuni, `YYYY-MM-DD`. */
  @Column({ name: 'work_date', type: 'date' })
  workDate: string;

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  @Column({ name: 'start_source', type: 'varchar', length: 16 })
  startSource: DriverDutySource;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  @Column({ name: 'end_source', type: 'varchar', length: 16, nullable: true })
  endSource: DriverDutySource | null;

  /** Ishni boshlagan joy — reys hisobi uchun (telefon joy berganda). */
  @Column({ name: 'start_lat', type: 'double precision', nullable: true })
  startLat: number | null;

  @Column({ name: 'start_lng', type: 'double precision', nullable: true })
  startLng: number | null;

  /**
   * «Oxirgi buyurtmalar»: haydovchi hali ishda, qo'lidagilarni tugatadi,
   * tizim unga yangi bermaydi. Ish kuni yopilishi EMAS — qaytarib yoqiladi.
   */
  @Column({ name: 'last_orders_at', type: 'timestamptz', nullable: true })
  lastOrdersAt: Date | null;
}
