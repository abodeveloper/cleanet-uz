import { useState } from "react";
import { Link } from "react-router-dom";
import { PhoneCall, UserX } from "lucide-react";
import { TimeWindowField } from "@/components/orders/TimeWindowField";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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

const F = "operations.logistics.failedVisits";

/**
 * «Bajarilmagan ishlar»: mijoz topilmagan olib kelishlar. Hal bo'lguncha shu
 * yerda turadi — qo'ng'iroqlar navbatida oddiy qatorlar orasida yo'qolardi va
 * buyurtmaga bog'lanmasdi. Natija: yangi vaqt, haydovchiga berish yoki bekor.
 */
export function FailedVisitsCard({
  rows,
  onAssign,
}: {
  rows: LogisticsFailedVisit[];
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const [timing, setTiming] = useState<LogisticsFailedVisit | null>(null);
  const { orders: canDispatch } = useManagerAccess();
  if (rows.length === 0) return null;
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300">
          <UserX className="size-4" />
        </span>
        <p className="flex-1 text-sm font-semibold">
          {t(`${F}.title`)} ({rows.length})
        </p>
      </div>
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <li key={r.order.id} className="space-y-2 px-4 py-3">
            <div>
              <Link
                to={`/orders/${r.order.id}`}
                className="block truncate text-sm font-semibold hover:underline"
              >
                #{r.order.orderNumber} · {r.order.customerName}
              </Link>
              <p className="text-xs text-muted-foreground">
                {t(`dispatch.returnReason.${r.reason}`)}
                {r.note ? ` · ${r.note}` : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                {t(`${F}.who`, { driver: r.driverName ?? "—", time: formatTimeOf(r.failedAt) })}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {r.order.customerPhone ? (
                <Button asChild size="sm" variant="outline">
                  <a href={`tel:${r.order.customerPhone}`}>
                    <PhoneCall className="size-4" />
                    {r.order.customerPhone}
                  </a>
                </Button>
              ) : null}
              {canDispatch ? (
                <>
              <Button type="button" size="sm" onClick={() => setTiming(r)}>
                {t(`${F}.newTime`)}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => onAssign(r.order)}>
                {t(`${F}.assign`)}
              </Button>
                </>
              ) : null}
              <Button asChild size="sm" variant="ghost">
                <Link to={`/orders/${r.order.id}`}>{t(`${F}.declined`)}</Link>
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {timing ? (
        <NewTimeDialog orderId={timing.order.id} number={timing.order.orderNumber} onClose={() => setTiming(null)} />
      ) : null}
    </Card>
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
