import { toast } from 'sonner';
import { translate } from '@/i18n/translate';
import { printItemLabels } from '@/lib/print-item-labels';
import { appToast } from '@/lib/app-toast';
import { itemLabelsApi } from '@/modules/item-labels';

type PrintLocale = Parameters<typeof printItemLabels>[1];

/**
 * Yakuniy yorliq. Yorliq majburiy bo'lmagan buyurtmada hech narsa chiqmaydi.
 * Xato qadoqlashni bekor qilmaydi: buyum allaqachon qadoqlangan.
 */
export async function printFinalLabel(orderId: string, itemId: string, locale: PrintLocale) {
  try {
    const checklist = await itemLabelsApi.checklist(orderId);
    if (!checklist.required) return;
    await printItemLabels(await itemLabelsApi.final(itemId), locale);
  } catch (error) {
    appToast.fromError(error);
  }
}

/**
 * Qadoqlash tugadi — yorliq O'ZI chiqmaydi, tugma taklif qilinadi (egasi
 * 2026-12-11: «hammasi tekshirilgandan keyin bosilganda chiqsin»). Xabar
 * bosilguncha turadi: karta navbatdan ketadi, tugmani unda ko'rsatib bo'lmaydi.
 * Yopib yuborilsa — «Bajarilgan»dagi «Yakuniy yorliqni chop etish».
 */
export async function offerFinalLabel(
  orderId: string,
  itemId: string,
  shortId: string,
  locale: PrintLocale,
) {
  try {
    if (!(await itemLabelsApi.checklist(orderId)).required) return;
  } catch (error) {
    appToast.fromError(error);
    return;
  }
  toast(translate('itemLabels.finalReady', { id: shortId }), {
    id: `final-label:${itemId}`,
    description: translate('itemLabels.finalReadyHint'),
    duration: Infinity,
    closeButton: true,
    classNames: { actionButton: '!bg-primary !text-primary-foreground' },
    action: {
      label: translate('itemLabels.finalPrint'),
      onClick: () => void printFinalLabel(orderId, itemId, locale),
    },
  });
}
