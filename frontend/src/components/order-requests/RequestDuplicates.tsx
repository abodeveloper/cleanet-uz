import { useState } from 'react';
import { Combine } from 'lucide-react';
import { toast } from 'sonner';
import { InfoCallout } from '@/components/common';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { useFormatDate, useTranslation } from '@/i18n';
import {
  useMergeOrderRequest,
  useOrderRequestDuplicates,
  type OrderRequestDuplicate,
} from '@/modules/order-requests';

const K = 'orderRequests.inbox.duplicates';

/**
 * Shu odamning BOSHQA ochiq murojaati — bitta odam ikki kanaldan yozgan
 * (masalan, Instagram'da raqamini aytdi, Telegram'da ham murojaati bor).
 * «Shu yerga qo'shish» ikkinchisining yozishmasi, izohi va eslatmalarini shu
 * murojaatga ko'chiradi va uni yopadi. Ko'p hollarda bo'lmaydi: yangi xabar
 * odamning ochiq murojaatiga o'zi qo'shiladi.
 */
export function RequestDuplicates({
  requestId,
  canWork,
  onOpen,
}: {
  requestId: string;
  canWork: boolean;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data } = useOrderRequestDuplicates(requestId);
  const merge = useMergeOrderRequest();
  const [confirm, setConfirm] = useState<OrderRequestDuplicate | null>(null);
  const list = data ?? [];
  if (list.length === 0) return null;

  const run = async (other: OrderRequestDuplicate) => {
    try {
      await merge.mutateAsync({ id: requestId, otherId: other.id });
      toast.success(t(`${K}.done`));
      setConfirm(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <InfoCallout tone="warning" title={t(`${K}.title`)}>
      <p>{t(`${K}.hint`)}</p>
      <ul className="mt-2 space-y-1.5">
        {list.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 flex-1">
              <span className="font-medium">{t(`orderRequests.sources.${d.source}`)}</span>
              <span className="text-muted-foreground"> · {formatDateTime(d.createdAt)}</span>
            </span>
            <span className="flex gap-1">
              <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => onOpen(d.id)}>
                {t(`${K}.open`)}
              </Button>
              {canWork ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2"
                  onClick={() => setConfirm(d)}
                >
                  <Combine className="size-3.5" />
                  {t(`${K}.merge`)}
                </Button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => (!o ? setConfirm(null) : undefined)}
        title={t(`${K}.confirmTitle`)}
        description={t(`${K}.confirmText`)}
        confirmLabel={t(`${K}.merge`)}
        isLoading={merge.isPending}
        confirmVariant="default"
        onConfirm={() => (confirm ? void run(confirm) : undefined)}
      />
    </InfoCallout>
  );
}
