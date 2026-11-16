import { useState } from "react";
import { Check } from "lucide-react";
import { InfoCallout, UserAvatar } from "@/components/common";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import {
  suggestionLine,
  useCreateTransfer,
  useTransferTargets,
  type DispatchLeg,
} from "@/modules/dispatch";

/**
 * Buyurtmani BOSHQA HAYDOVCHIGA berish — taklif. Ro'yxatda faqat bugun
 * ishdagilar, tavsiya tartibida (reysiga qo'shilsa qancha yo'l, kim
 * kechikadi). Hamkasb «Qabul qildim» demaguncha buyurtma beruvchida qoladi.
 */
export function TransferOrderDialog({
  open,
  onOpenChange,
  orderId,
  orderNumber,
  leg,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  orderId: string;
  orderNumber: number;
  leg: DispatchLeg;
}) {
  const { t } = useTranslation();
  const [toId, setToId] = useState("");
  const [note, setNote] = useState("");
  const targets = useTransferTargets(orderId, leg, open);
  const close = () => {
    onOpenChange(false);
    setToId("");
    setNote("");
  };
  const create = useCreateTransfer(close);
  const options = targets.data?.options ?? [];

  return (
    <Dialog open={open} onOpenChange={(v) => !v && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {t("dispatch.transfer.title")} — № {orderNumber}
          </DialogTitle>
          <DialogDescription>{t("dispatch.transfer.hint")}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {targets.isLoading ? (
            <p className="text-sm text-muted-foreground">{t("dispatch.suggest.loading")}</p>
          ) : options.length === 0 ? (
            <InfoCallout tone="info">{t("dispatch.transfer.empty")}</InfoCallout>
          ) : (
            <div className="space-y-1.5">
              {options.map((o) => {
                const selected = toId === o.driverId;
                return (
                  <button
                    key={o.driverId}
                    type="button"
                    onClick={() => setToId(o.driverId)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                      selected
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-border hover:bg-muted/50 dark:border-white/15",
                    )}
                  >
                    <UserAvatar avatarUrl={o.avatarUrl} fullName={o.name} className="size-8 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{o.name}</span>
                        {o.best ? (
                          <Badge variant="success" className="text-[10px]">
                            {t("dispatch.suggest.best")}
                          </Badge>
                        ) : null}
                      </span>
                      <span className="line-clamp-2 block text-xs text-muted-foreground">
                        {suggestionLine(
                          t,
                          o,
                          (targets.data?.hasLocation ?? false) && !targets.data?.laterDay,
                          targets.data?.overdue,
                        )}
                      </span>
                    </span>
                    {selected ? <Check className="size-4 shrink-0 text-primary" /> : null}
                  </button>
                );
              })}
            </div>
          )}
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t("dispatch.transfer.note")}</p>
            <Textarea
              rows={2}
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close}>
            {t("common.actions.cancel")}
          </Button>
          <Button
            type="button"
            disabled={!toId || create.isPending}
            onClick={() =>
              create.mutate({ orderId, leg, toDriverId: toId, note: note.trim() || undefined })
            }
          >
            {create.isPending ? t("common.actions.saving") : t("dispatch.transfer.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
