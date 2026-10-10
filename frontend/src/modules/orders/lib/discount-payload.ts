import { ruleRowThreshold } from './discount-form';
import type { CreateOrderFormData } from '../schemas/order.schema';
import type { UpdateOrderAdminFormData } from '../schemas/admin-order.schema';

type DiscountFormData = Pick<
  CreateOrderFormData | UpdateOrderAdminFormData,
  | 'discountEnabled'
  | 'servicePriceEnabled'
  | 'discountPercent'
  | 'discountAmount'
  | 'servicePriceOverrides'
>;

/**
 * Ikki mustaqil sozlama:
 * - servicePriceEnabled → kelishilgan birlik narxi (katalogdan past/yuqori)
 * - discountEnabled → buyurtma chegirmasi (foiz / summa)
 */
export function buildDiscountPayload(data: DiscountFormData) {
  return {
    discountType: 'none' as const,
    discountPercent: data.discountEnabled
      ? Number(data.discountPercent) || 0
      : 0,
    discountValue: data.discountEnabled
      ? Number(data.discountAmount) || 0
      : 0,
    servicePriceOverrides: data.servicePriceEnabled
      ? data.servicePriceOverrides
          .filter((row) => row.serviceId && row.unitPrice)
          .map((row) => ({
            serviceId: row.serviceId,
            unitPrice: Number(row.unitPrice),
            // Switch o'chiq bo'lsa shart YO'Q — maydonda eski son qolgan bo'lsa ham.
            minQuantity:
              row.conditional === false ? null : ruleRowThreshold(row) || null,
          }))
      : [],
  };
}
