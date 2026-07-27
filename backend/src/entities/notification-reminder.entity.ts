import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

// Vaqtli eslatmalar (scheduler) uchun takrorlanmaslik belgisi.
// reminder_key = masalan "delivery60:<orderId>", "delivery15:<orderId>",
// "followup:<followUpId>", "express:<orderId>". Bir marta yuborilgach qayta yuborilmaydi.
@Entity('notification_reminders')
export class NotificationReminder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Index({ unique: true })
  @Column({ name: 'reminder_key', type: 'varchar', length: 120, unique: true })
  reminderKey: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
