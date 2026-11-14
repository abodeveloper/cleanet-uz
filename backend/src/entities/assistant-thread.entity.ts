import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * AI yordamchi SUHBATI — serverda, xodimning hamma qurilmasida bir xil.
 * Ilgari faqat brauzer xotirasida 24 soat turardi: kecha kompyuterda
 * boshlangan suhbat ertaga yo'q, telefonda umuman ko'rinmasdi.
 *
 * Xabarlar — ekran ko'rinishi (matn, havolalar, grafik, amal kartasi
 * holati) JSONB'da: suhbat bitta odamniki, ko'pi bilan 40 xabar, alohida
 * qator kerak emas. Id — mijoz beradi (`crypto.randomUUID`), oflayn
 * boshlangan suhbat ham keyin o'sha id bilan yoziladi.
 *
 * O'chirish YUMSHOQ (`deleted_at`) — «Qaytarish» uchun; 30 kundan eski
 * va o'chirilganidan 1 kun o'tgani har kecha butunlay o'chadi.
 */
@Entity('assistant_threads')
@Index('IDX_assistant_threads_user', ['userId', 'updatedAt'])
export class AssistantThread extends BaseTenantEntity {
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** Xodim qo'ygan nom; bo'sh — birinchi savoldan. */
  @Column({ type: 'varchar', length: 120, nullable: true })
  title: string | null;

  /** Ro'yxat uchun — birinchi savol (qidiruv va nom zaxirasi). */
  @Column({ name: 'first_question', type: 'varchar', length: 200, default: '' })
  firstQuestion: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  messages: unknown[];

  @Column({ name: 'message_count', type: 'int', default: 0 })
  messageCount: number;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;
}
