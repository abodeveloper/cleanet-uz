import { useState } from "react";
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
import { useRejectReturnRequest } from "@/modules/dispatch";
import type { LogisticsAttentionItem } from "@/modules/operations";

/**
 * Qaytarish so'rovini RAD ETISH — buyurtma haydovchida qoladi, unga xabar
 * (izoh bilan) boradi. «Boshqaga berish» bu oynada emas: u oddiy
 * tayinlash oynasi, buyurtma boshqasiga o'tgach so'rov o'zi yopiladi.
 */
export function RejectReturnDialog({
  item,
  onClose,
}: {
  item: LogisticsAttentionItem | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [note, setNote] = useState("");
  const close = () => {
    setNote("");
    onClose();
  };
  const reject = useRejectReturnRequest(close);

  return (
    <Dialog open={!!item} onOpenChange={(v) => !v && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("dispatch.returnReject.title", { number: item?.orderNumber ?? "" })}
          </DialogTitle>
          <DialogDescription>
            {t("dispatch.returnReject.hint", { driver: item?.driverName ?? "" })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-1.5">
          <p className="text-sm font-medium">{t("dispatch.returnReject.note")}</p>
          <Textarea
            rows={2}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("dispatch.returnReject.notePlaceholder")}
          />
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close}>
            {t("common.actions.cancel")}
          </Button>
          <Button
            type="button"
            disabled={!item?.requestId || reject.isPending}
            onClick={() =>
              item?.requestId &&
              reject.mutate({ id: item.requestId, note: note.trim() || undefined })
            }
          >
            {reject.isPending ? t("common.actions.saving") : t("dispatch.returnReject.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
