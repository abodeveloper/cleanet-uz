import { useState } from "react";
import { PhoneCall, Users } from "lucide-react";
import { ConfirmDialog } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import { useManagerAccess } from "@/lib/use-manager-access";
import { cn } from "@/lib/utils";
import { useCallDrivers } from "@/modules/dispatch";
import { demandText, type LogisticsDemand } from "@/modules/operations";
import { useDuration } from "./logistics-hooks";

/**
 * «Nechta haydovchi kerak» — sahifa tepasida BITTA qator: xulosa jumla,
 * ostida isboti, yetmasa «Haydovchilarni chaqirish». Ortiqcha haydovchi
 * sokin ko'rinadi — ish haqi asosan buyurtma soniga, bu xavotir emas.
 */
export function DemandStrip({ demand }: { demand: LogisticsDemand }) {
  const { t } = useTranslation();
  const duration = useDuration();
  const call = useCallDrivers();
  const [confirming, setConfirming] = useState(false);
  const text = demandText(demand, t, duration);
  const { orders: canDispatch } = useManagerAccess();
  const canCall = canDispatch && demand.status === "short" && demand.callable > 0;
  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-xl",
          text.tone === "warn"
            ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
            : text.tone === "ok"
              ? "bg-primary/10 text-primary"
              : "bg-muted text-muted-foreground dark:bg-white/10",
        )}
      >
        <Users className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{text.title}</p>
        {text.detail ? (
          <p className="text-xs text-muted-foreground">{text.detail}</p>
        ) : null}
      </div>
      {canCall ? (
        <Button type="button" variant="outline" onClick={() => setConfirming(true)}>
          <PhoneCall className="size-4" />
          {t(`dispatch.call.action`)}
        </Button>
      ) : null}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t(`dispatch.call.title`)}
        description={t(`dispatch.call.text`, { count: demand.callable })}
        confirmVariant="default"
        confirmLabel={t(`dispatch.call.confirm`, { count: demand.callable })}
        isLoading={call.isPending}
        onConfirm={() => call.mutate(undefined, { onSuccess: () => setConfirming(false) })}
      />
    </Card>
  );
}
