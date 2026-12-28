import { useState } from "react";
import { TimeWindowField } from "@/components/orders/TimeWindowField";
import { InfoCallout } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTranslation } from "@/i18n";
import {
  useAssignDeliveryDriver,
  useUpdateOrderAdmin,
} from "@/modules/orders/hooks/useOrders";
import {
  defaultTimeWindowDraft,
  timeWindowDraftError,
  type TimeWindowDraft,
} from "@/modules/orders/utils/time-window";
import type { LogisticsOrderCard } from "@/modules/operations";
import { L } from "./logistics-hooks";

/**
 * Mijoz bilan yangi vaqt — olib kelishda ham, yetkazishda ham bitta oyna.
 * Haydovchi o'zgarmaydi; u yo'lda bo'lib vaqt surilsa, server uni keyingi
 * manzilga bo'shatadi.
 */
export function NewTimeDialog({
  order,
  onClose,
}: {
  order: LogisticsOrderCard;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const pickup = useUpdateOrderAdmin(order.id);
  const delivery = useAssignDeliveryDriver(order.id);
  const [draft, setDraft] = useState<TimeWindowDraft | null>(defaultTimeWindowDraft());
  const error = draft ? timeWindowDraftError(draft) : "timeWindow.errors.date";
  const pending = pickup.isPending || delivery.isPending;
  const save = () => {
    if (order.phase === "pickup") {
      pickup.mutate({ pickupWindow: draft }, { onSuccess: onClose });
    } else {
      delivery.mutate({ deliveryWindow: draft, toastIntent: "update" }, { onSuccess: onClose });
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(`${L}.solve.newTime.title`, { n: order.orderNumber })}</DialogTitle>
          <DialogDescription>
            {t(`${L}.solve.newTime.${order.phase}`, { customer: order.customerName })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <TimeWindowField value={draft} onChange={setDraft} optional={false} />
          {order.driverId ? (
            <InfoCallout tone="info">{t(`${L}.solve.newTime.driverKept`)}</InfoCallout>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" disabled={!!error || pending} onClick={save}>
            {t("common.actions.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
