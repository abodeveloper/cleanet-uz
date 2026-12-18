import { appToast } from '@/lib/app-toast';
import { printOrderSummary } from '@/lib/print-item-labels';
import { itemLabelsApi } from '@/modules/item-labels';

/**
 * Sexdan berilganda buyurtma yorlig'i o'zi chiqadi (yorliq majburiy buyurtmada).
 * Xato berishni bekor qilmaydi: kartadan qayta chop etish mumkin.
 */
export async function printOrderSummaryFor(
  orderId: string,
  t: Parameters<typeof printOrderSummary>[1],
  force = false,
) {
  try {
    if (!force) {
      const checklist = await itemLabelsApi.checklist(orderId);
      if (!checklist.required) return;
    }
    await printOrderSummary(await itemLabelsApi.orderSummary(orderId), t);
  } catch (error) {
    appToast.fromError(error);
  }
}
