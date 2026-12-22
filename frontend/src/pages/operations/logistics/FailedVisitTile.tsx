import { joinSentences } from "@/modules/text/join-text";
import { useState } from "react";
import { Link } from "react-router-dom";
import { PhoneCall, UserX } from "lucide-react";
import { TimeWindowField } from "@/components/orders/TimeWindowField";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTranslation } from "@/i18n";
import { formatTimeOf } from "@/modules/attendance";
import { useUpdateOrderAdmin } from "@/modules/orders/hooks/useOrders";
import {
  defaultTimeWindowDraft,
  timeWindowDraftError,
  type TimeWindowDraft,
} from "@/modules/orders/utils/time-window";
import type { LogisticsFailedVisit, LogisticsOrderCard } from "@/modules/operations";
import { useManagerAccess } from '@/lib/use-manager-access';
import { AttentionTile } from './logistics-ui';

const F = "operations.logistics.failedVisits";

/**
 * Bajarilmagan ish (mijoz topilmagan olib kelish) — «Haydovchilar» taxtasidagi
 * YAGONA muammolar ro'yxatining bir qatori. Ilgari alohida «Bajarilmagan
 * ishlar» sahifasi edi: dispetcher muammoni ikki joydan izlardi. Hal
 * bo'lguncha shu yerda turadi; natija — yangi vaqt, haydovchiga berish yoki
 * bekor (buyurtma sahifasida).
 */
export function FailedVisitTile({
  row: r,
  onAssign,
}: {
  row: LogisticsFailedVisit;
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const [timing, setTiming] = useState(false);
  const { orders: canDispatch } = useManagerAccess();
  return (
    <AttentionTile
      icon={UserX}
      tone="bad"
      title={t(`${F}.tileTitle`, { n: r.order.orderNumber, customer: r.order.customerName })}
      detail={joinSentences([
        t(`dispatch.returnReason.${r.reason}`) + (r.note ? `: ${r.note}` : ""),
        r.driverName
          ? t(`${F}.who`, { driver: r.driverName, time: formatTimeOf(r.failedAt) })
          : formatTimeOf(r.failedAt),
      ])}
    >
      {r.order.customerPhone ? (
        <Button asChild size="sm" variant="outline">
          <a href={`tel:${r.order.customerPhone}`}>
            <PhoneCall className="size-3.5" />
            {t(`${F}.callCustomer`)}
          </a>
        </Button>
      ) : null}
      <Button asChild size="sm" variant="outline">
        <Link to={`/orders/${r.order.id}`}>{t(`${F}.declined`)}</Link>
      </Button>
      {canDispatch ? (
        <>
          <Button type="button" size="sm" variant="outline" onClick={() => onAssign(r.order)}>
            {t(`${F}.assign`)}
          </Button>
          <Button type="button" size="sm" onClick={() => setTiming(true)}>
            {t(`${F}.newTime`)}
          </Button>
        </>
      ) : null}
      {timing ? (
        <NewTimeDialog orderId={r.order.id} number={r.order.orderNumber} onClose={() => setTiming(false)} />
      ) : null}
    </AttentionTile>
  );
}

function NewTimeDialog({
  orderId,
  number,
  onClose,
}: {
  orderId: string;
  number: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const update = useUpdateOrderAdmin(orderId);
  const [draft, setDraft] = useState<TimeWindowDraft | null>(defaultTimeWindowDraft());
  const error = draft ? timeWindowDraftError(draft) : "timeWindow.errors.date";
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(`${F}.newTimeTitle`, { n: number })}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <TimeWindowField value={draft} onChange={setDraft} optional={false} />
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            disabled={!!error || update.isPending}
            onClick={() => {
              update.mutate({ pickupWindow: draft }, { onSuccess: onClose });
            }}
          >
            {t("common.actions.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
