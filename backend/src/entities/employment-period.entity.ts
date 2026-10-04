import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';

/**
 * Xodimning ISH DAVRI — ishga kirgan kundan oxirgi ish kunigacha.
 *
 * Asosiy maosh (oklad / kunlik tarif) faqat shu davrlar ICHIDAGI kunlar
 * uchun hisoblanadi (`payroll/employment.ts` → `isEmployedOn`).
 *
 * Nega alohida jadval, `users` ustuni emas: gilam yuvish — mavsumiy ish,
 * xodim ketib, keyingi mavsumda qaytib keladi. Ilgari bitta davr bor edi
 * (`users.created_at` → `users.terminated_at`) va ikki xato berardi:
 *  - qayta faollashtirishda `terminated_at` tozalanar va oradagi kunlar
 *    ORQAGA qarab to'lanardi;
 *  - boshlanish `created_at` ga qotgan edi: tizimga 23-sentabrda
 *    kiritilgan, lekin 1-sentabrdan ishlayotgan xodim 22 kunlik oyligini
 *    ololmasdi.
 *
 * `is_active` bundan MUSTAQIL: u faqat «tizimga kira oladimi» degan savolga
 * javob beradi. Bloklash oylikni to'xtatmaydi, ishdan bo'shatish esa
 * xodimni bloklaydi ham.
 *
 * Sanalar — biznes kuni (Toshkent), ikkalasi ham KIRADI.
 */
@Entity('employment_periods')
@Index(['companyId', 'workerId', 'startedOn'], { unique: true })
export class EmploymentPeriod extends BaseTenantEntity {
  @Column({ name: 'worker_id', type: 'uuid' })
  workerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'worker_id' })
  worker: User;

  /** Ishga kirgan kun (`YYYY-MM-DD`). */
  @Column({ name: 'started_on', type: 'date' })
  startedOn: string;

  /** Oxirgi ish kuni (`YYYY-MM-DD`). `null` — hozir ishlayapti. */
  @Column({ name: 'ended_on', type: 'date', nullable: true })
  endedOn: string | null;

  /** Ishdan ketish sababi — ixtiyoriy, erkin matn. */
  @Column({ name: 'end_reason', type: 'text', nullable: true })
  endReason: string | null;

  @Column({ name: 'ended_by_id', type: 'uuid', nullable: true })
  endedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'ended_by_id' })
  endedBy: User | null;
}
