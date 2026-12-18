import { useState } from 'react';
import { ConfirmDialog } from '@/components/common';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { printItemLabels } from '@/lib/print-item-labels';
import {
  usePrintLabels,
  useReissueLabel,
  useSkipLabels,
  type ItemLabel,
} from '@/modules/item-labels';
import { usePrintLocale } from './use-print-locale';

/**
 * Yorliq chiqarish: hammasi, bittasi, «Printer ishlamadi» va «Yorliqlar
 * chiqdimi?» savoli. Sex qabuli (`ItemLabelChecklist`) va haydovchi kartasi
 * bir xil yo'ldan o'tadi. `dialogs` — chaqiruvchi bir marta chizadi.
 */
export function useLabelPrinting(orderId: string) {
  const { t } = useTranslation();
  const printLocale = usePrintLocale();
  const print = usePrintLabels(orderId);
  const skip = useSkipLabels(orderId);
  const reprint = useReissueLabel(orderId);
  // Tizim printer qog'oz chiqarganini bilmaydi — faqat chop etish
  // yuborilganini. Shuning uchun odamdan so'raladi: chiqmagan bo'lsa yangi
  // kod bilan qayta chiqadi (eski kod o'ladi, ikki yorliq bir xil bo'lmaydi).
  const [checkIds, setCheckIds] = useState<string[] | null>(null);
  const [skipOpen, setSkipOpen] = useState(false);
  const [skipReason, setSkipReason] = useState('');

  /** `false` — yorliq chiqmadi (xato aytilgan). */
  const send = async (load: () => Promise<ItemLabel[]>) => {
    try {
      const labels = await load();
      await printItemLabels(labels, printLocale);
      setCheckIds(labels.map((l) => l.itemId));
      return true;
    } catch (error) {
      appToast.fromError(error);
      return false;
    }
  };
  const printAll = () => send(() => print.mutateAsync());
  const reissue = (itemIds: string[]) =>
    send(async () => {
      const labels: ItemLabel[] = [];
      for (const itemId of itemIds) {
        labels.push(...(await reprint.mutateAsync({ itemId })));
      }
      return labels;
    });

  return {
    printAll,
    reissue,
    askPrinterFailed: () => {
      setSkipReason('');
      setSkipOpen(true);
    },
    isPending: print.isPending || reprint.isPending,
    dialogs: (
      <>
        <ConfirmDialog
          open={!!checkIds}
          onOpenChange={(open) => !open && setCheckIds(null)}
          title={t('itemLabels.printCheckTitle')}
          description={t('itemLabels.printCheckHint', { n: checkIds?.length ?? 0 })}
          confirmLabel={t('itemLabels.printCheckRetry')}
          confirmVariant="default"
          dismissLabel={t('itemLabels.printCheckOk')}
          isLoading={reprint.isPending}
          onConfirm={() => {
            if (checkIds) void reissue(checkIds);
          }}
        />
        <ConfirmDialog
          open={skipOpen}
          onOpenChange={setSkipOpen}
          title={t('itemLabels.printerFailed')}
          description={t('itemLabels.printerFailedHint')}
          confirmLabel={t('common.actions.confirm')}
          confirmVariant="default"
          confirmDisabled={!skipReason.trim()}
          isLoading={skip.isPending}
          onConfirm={async () => {
            await skip.mutateAsync(skipReason);
            setSkipOpen(false);
          }}
        >
          <Input
            value={skipReason}
            onChange={(e) => setSkipReason(e.target.value)}
            placeholder={t('itemLabels.printerFailedReason')}
          />
        </ConfirmDialog>
      </>
    ),
  };
}
