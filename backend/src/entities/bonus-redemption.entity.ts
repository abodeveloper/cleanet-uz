import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Buyurtma qaysi bonus lotidan qancha olgan (`modules/bonus/order-bonus.ts`).
 * Buyurtma qayta hisoblansa yoki bekor bo'lsa — aynan o'sha lotlarga qaytadi.
 */
@Entity('bonus_redemptions')
@Index('IDX_bonus_redemptions_order', ['orderId'])
@Index('IDX_bonus_redemptions_customer', ['companyId', 'customerId'])
export class BonusRedemption extends BaseTenantEntity {
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @Column({ name: 'lot_id', type: 'uuid' })
  lotId: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: string;
}
