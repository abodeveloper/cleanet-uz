import { printItemLabels } from '@/lib/print-item-labels';
import { appToast } from '@/lib/app-toast';
import { itemLabelsApi } from '@/modules/item-labels';

/**
 * Qadoqlash tugagach yakuniy yorliq o'zi chiqadi. Yorliq majburiy bo'lmagan
 * buyurtmada hech narsa chiqmaydi. Xato qadoqlashni bekor qilmaydi: buyum
 * allaqachon qadoqlangan, yorliqni sexdagi kartadan qayta olish mumkin.
 */
export async function printFinalLabel(
  orderId: string,
  itemId: string,
  t: Parameters<typeof printItemLabels>[1],
) {
  try {
    const checklist = await itemLabelsApi.checklist(orderId);
    if (!checklist.required) return;
    printItemLabels(await itemLabelsApi.final(itemId), t);
  } catch (error) {
    appToast.fromError(error);
  }
}
