import { Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import {
  transferMinutesLeft,
  useAnswerTransfer,
  useMyTransfers,
  type OrderTransfer,
} from "@/modules/dispatch";
import { PhaseBadge } from "../operations/logistics/logistics-ui";

/**
 * Haydovchidan haydovchiga berish takliflari — vazifalar tepasida, faqat
 * bor bo'lsa. Menga kelgani: «Qabul qildim» / «Rad etish»; men yuborgani:
 * kutish va «Bekor qilish». Qabul qilinmaguncha buyurtma beruvchida.
 */
export function TransferRequestsCard() {
  const { t } = useTranslation();
  const { data } = useMyTransfers();
  const answer = useAnswerTransfer();
  const incoming = data?.incoming ?? [];
  const outgoing = data?.outgoing ?? [];
  if (incoming.length === 0 && outgoing.length === 0) return null;

  const meta = (r: OrderTransfer) =>
    [r.customerName, r.address, t("dispatch.transfer.left", { minutes: transferMinutesLeft(r.expiresAt) })]
      .filter(Boolean)
      .join(" · ");

  return (
    <Card className="divide-y divide-border overflow-hidden dark:divide-white/10">
      {incoming.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Repeat className="size-4" />
          </span>
          <div className="min-w-0 flex-1 basis-60">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <span className="truncate">
                {t("dispatch.transfer.incoming", { name: r.fromName, n: r.orderNumber })}
              </span>
              <PhaseBadge phase={r.leg} />
            </p>
            <p className="truncate text-xs text-muted-foreground">{meta(r)}</p>
            {r.note ? <p className="text-xs text-muted-foreground">«{r.note}»</p> : null}
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={answer.isPending}
              onClick={() => answer.mutate({ id: r.id, action: "reject" })}
            >
              {t("dispatch.transfer.reject")}
            </Button>
            <Button
              size="sm"
              disabled={answer.isPending}
              onClick={() => answer.mutate({ id: r.id, action: "accept" })}
            >
              {t("dispatch.transfer.accept")}
            </Button>
          </div>
        </div>
      ))}
      {outgoing.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground dark:bg-white/10">
            <Repeat className="size-4" />
          </span>
          <div className="min-w-0 flex-1 basis-60">
            <p className="text-sm font-medium">
              {t("dispatch.transfer.outgoing", { name: r.toName, n: r.orderNumber })}
            </p>
            <p className="truncate text-xs text-muted-foreground">{meta(r)}</p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            disabled={answer.isPending}
            onClick={() => answer.mutate({ id: r.id, action: "cancel" })}
          >
            {t("dispatch.transfer.cancel")}
          </Button>
        </div>
      ))}
    </Card>
  );
}
