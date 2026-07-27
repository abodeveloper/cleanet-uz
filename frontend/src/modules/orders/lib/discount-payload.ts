import type { CreateOrderFormData } from '../schemas/order.schema';
import type { UpdateOrderAdminFormData } from '../schemas/admin-order.schema';

type DiscountFormData = Pick<
  CreateOrderFormData | UpdateOrderAdminFormData,
  'discountEnabled' | 'discountPercent' | 'discountAmount' | 'servicePriceOverrides'
>;

export function buildDiscountPayload(data: DiscountFormData) {
  if (!data.discountEnabled) {
    return {
      discountType: 'none' as const,
      discountPercent: 0,
      discountValue: 0,
      servicePriceOverrides: [] as { serviceId: string; unitPrice: number }[],
    };
  }

  return {
    discountType: 'none' as const,
    discountPercent: Number(data.discountPercent) || 0,
    discountValue: Number(data.discountAmount) || 0,
    servicePriceOverrides: data.servicePriceOverrides
      .filter((row) => row.serviceId && row.unitPrice)
      .map((row) => ({
        serviceId: row.serviceId,
        unitPrice: Number(row.unitPrice),
      })),
  };
}
