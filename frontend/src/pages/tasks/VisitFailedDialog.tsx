import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ChoiceRow, InfoCallout } from "@/components/common";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import { VISIT_FAILED_REASONS, type VisitFailedReason } from "@/modules/dispatch";
import { useFailPickupVisit } from "@/modules/orders/hooks/useOrders";

/**
 * Mijoz topilmadi: sabab tanlanadi, ish operatorning qo'ng'iroq navbatiga
 * ketadi. Boshqa vaqt kelishilgan bo'lsa — bu oyna emas, «Yangi vaqt».
 */
export function VisitFailedDialog({
  open,
  onOpenChange,
  orderId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  orderId: string;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState<VisitFailedReason>("no_answer");
  const [note, setNote] = useState("");
  const fail = useFailPickupVisit();
  const noteMissing = reason === "other" && !note.trim();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dispatch.visitFailed.title")}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-2">
          {VISIT_FAILED_REASONS.map((r) => (
            <ChoiceRow
              key={r}
              checked={reason === r}
              title={t(`dispatch.returnReason.${r}`)}
              hint=""
              onSelect={() => setReason(r)}
            />
          ))}
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("dispatch.visitFailed.note")}
            rows={2}
          />
          <InfoCallout tone="info">{t("dispatch.visitFailed.hint")}</InfoCallout>
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            disabled={noteMissing || fail.isPending}
            onClick={() =>
              fail.mutate(
                { orderId, reason, note: note.trim() || undefined },
                { onSuccess: () => onOpenChange(false) },
              )
            }
          >
            {t("dispatch.visitFailed.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
