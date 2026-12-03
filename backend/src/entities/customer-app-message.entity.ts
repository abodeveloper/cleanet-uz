import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { Customer } from './customer.entity';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/** Xabar turi — Kabinetdagi belgi shundan (matn emas). */
export type CustomerFeedKind =
  | 'on_way'
  | 'arrived'
  | 'ready'
  | 'schedule'
  | 'done'
  | 'debt'
  | 'pickup_reminder'
  /** So'rov natijasi: javob bermadi, yopildi. */
  | 'request'
  /** So'rov bo'yicha buyurtma ochildi. */
  | 'opened'
  /** Buyurtma bekor qilindi. */
  | 'cancelled'
  /** To'lov qaytarildi. */
  | 'refund'
  /** To'lov qabul qilindi (Click, qarz). */
  | 'paid'
  /** Kabinetdan yuborilgan so'rov qabul qilindi (natija — `request` / `opened`). */
  | 'received'
  /** Kabinetga birinchi kirish (maxfiylik roziligi) — bir marta. */
  | 'welcome'
  /** Sovg'a yoki bonus tushdi / yonadi — bosilsa «Bonusingiz». */
  | 'gift'
  | 'other';

/** Ikki tildagi qiymat (bot tillari) — HTML EMAS, oddiy matn. */
export type FeedText = { uz: string; ru: string };
export type FeedFacts = { uz: [string, string][]; ru: [string, string][] };

/**
 * Mijozga yuborilgan xabar — Kabinetdagi «Xabarlar» uchun. Bot chatidagi
 * xabarning nusxasi; Telegram'siz mijozda (SMS / brauzer) yoki bot
 * bloklanganda ham yoziladi — Kabinet o'zi alohida kanal (2026-12-02:
 * ilgari faqat Telegram qabul qilgani yozilardi, Telegram'siz mijozda
 * «Xabarlar» bo'sh qolardi).
 * Matn HTML'siz, ikki tilda alohida (sarlavha, faktlar, izoh) — ilova
 * Telegram belgilarini chizmaydi. `dedupe_key` — navbat qayta urinsa ikkinchi
 * qator yozilmasin. `CUSTOMER_FEED_DAYS` kundan keyin o'chiriladi.
 */
@Entity('customer_app_messages')
@Index('IDX_customer_app_messages_customer', [
  'companyId',
  'customerId',
  'createdAt',
])
@Index('UQ_customer_app_messages_dedupe', ['dedupeKey'], {
  unique: true,
  where: '"dedupe_key" IS NOT NULL',
})
export class CustomerAppMessage extends BaseTenantEntity {
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'customer_id',
    foreignKeyConstraintName: 'FK_customer_app_messages_customer',
  })
  customer?: Customer;

  @Column({ name: 'order_id', type: 'uuid', nullable: true })
  orderId: string | null;

  @Column({ name: 'order_number', type: 'int', nullable: true })
  orderNumber: number | null;

  @Column({ type: 'varchar', length: 24 })
  kind: CustomerFeedKind;

  @Column({ type: 'jsonb' })
  title: FeedText;

  @Column({ type: 'jsonb', nullable: true })
  facts: FeedFacts | null;

  @Column({ type: 'jsonb', nullable: true })
  note: FeedText | null;

  @Column({ name: 'dedupe_key', type: 'varchar', length: 200, nullable: true })
  dedupeKey: string | null;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt: Date | null;
}
