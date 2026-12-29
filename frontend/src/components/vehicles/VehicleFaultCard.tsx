import { useState } from "react";
import { Check, OctagonX, TriangleAlert, Warehouse, Wrench } from "lucide-react";
import { ConfirmDialog } from "@/components/common";
import { Button } from "@/components/ui/button";
import { useFormatDate, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { useDecideFault, useVehicleFixed } from "@/modules/dispatch";
import type { VehicleFault } from "@/modules/driver-tracking";

const B = "dispatch.breakdown";

type Ask = "stop" | "return" | "fixed";

/** Mashina sahifasida: haydovchi yozgan nosozlik va uni yopadigan tugma. */
export function VehicleFaultCard({ fault: f, canEdit }: { fault: VehicleFault; canEdit: boolean }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const [ask, setAsk] = useState<Ask | null>(null);
  const decide = useDecideFault();
  const fixed = useVehicleFixed();
  const waiting = f.kind === "unsafe" && !f.decision;
  const minor = f.kind === "minor";
  const Icon = f.kind === "unsafe" ? TriangleAlert : Wrench;
  const done = { onSuccess: () => setAsk(null) };
  return (
    <div className="space-y-3 rounded-xl border border-border p-3.5">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg",
            minor
              ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
              : "bg-red-500/10 text-red-700 dark:text-red-300",
          )}
        >
          <Icon className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{t(faultLabel(f))}</p>
          {f.note ? <p className="mt-0.5 break-words text-sm">«{f.note}»</p> : null}
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t(`${B}.reportedBy`, { name: f.driverName ?? "", time: formatDateTime(f.reportedAt) })}
          </p>
        </div>
      </div>
      {canEdit ? (
        <div className="space-y-2">
          {waiting ? (
            <>
              <Button type="button" className="w-full" onClick={() => setAsk("stop")}>
                <OctagonX />
                {t(`${B}.decide.stop`)}
              </Button>
              <Button type="button" variant="outline" className="w-full" onClick={() => setAsk("return")}>
                <Warehouse />
                {t(`${B}.decide.return`)}
              </Button>
            </>
          ) : null}
          <Button
            type="button"
            variant={waiting || minor ? "outline" : "default"}
            className="w-full"
            onClick={() => setAsk("fixed")}
          >
            <Check />
            {t(`${B}.fixedShort`)}
          </Button>
        </div>
      ) : null}
      <ConfirmDialog
        open={ask !== null}
        onOpenChange={(open) => !open && setAsk(null)}
        title={
          ask === "fixed"
            ? t(`${B}.fixedTitle`)
            : t(`${B}.decide.${ask ?? "stop"}Title`, { driver: f.driverName ?? "" })
        }
        description={ask === "fixed" ? t(`${B}.fixedManager`) : t(`${B}.decide.${ask ?? "stop"}Text`)}
        confirmVariant="default"
        confirmLabel={ask === "fixed" ? t(`${B}.fixedShort`) : t(`${B}.decide.${ask ?? "stop"}`)}
        isLoading={decide.isPending || fixed.isPending}
        onConfirm={() => {
          if (ask === "fixed") fixed.mutate(f.id, done);
          else if (ask) decide.mutate({ faultId: f.id, decision: ask }, done);
        }}
      />
    </div>
  );
}

/** Ro'yxat qatorida: sahifani ochmasdan «Tuzaldi». */
export function FaultFixedButton({ faultId }: { faultId: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const fixed = useVehicleFixed();
  return (
    <span onClick={(e) => e.stopPropagation()}>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Check />
        {t(`${B}.fixedShort`)}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t(`${B}.fixedTitle`)}
        description={t(`${B}.fixedManager`)}
        confirmVariant="default"
        confirmLabel={t(`${B}.fixedShort`)}
        isLoading={fixed.isPending}
        onConfirm={() => fixed.mutate(faultId, { onSuccess: () => setOpen(false) })}
      />
    </span>
  );
}

/** Ro'yxatda ham, sahifada ham bitta jumla. */
export function faultLabel(f: Pick<VehicleFault, "kind" | "decision">): string {
  if (f.kind === "unsafe") return f.decision ? `${B}.label.returning` : `${B}.label.unsafe`;
  return `${B}.label.${f.kind}`;
}
