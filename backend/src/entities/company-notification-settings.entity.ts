import {
  Column,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

// Korxonaning bildirishnoma sozlamalari (har korxonaga bitta qator).
// preferences — faqat override'lar: { [topicKey]: { in_app?: bool, sms?: bool, telegram?: bool } }.
// Yozilmagan qiymat = standart (yoniq).
@Entity('company_notification_settings')
export class CompanyNotificationSettings {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ name: 'company_id', type: 'uuid', unique: true })
  companyId: string;

  @Column({ type: 'jsonb', default: {} })
  preferences: Record<string, Record<string, boolean>>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
