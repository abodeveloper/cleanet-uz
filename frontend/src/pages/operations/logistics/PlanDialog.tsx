import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { ErrorAlert, InfoCallout } from "@/components/common";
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
import { getErrorMessage } from "@/lib/app-toast";
import { DISPATCH_PLAN_MAX, dispatchBlockKey, useDispatchPlan } from "@/modules/dispatch";
import type { LogisticsOrderCard } from "@/modules/operations";
import { lowerFirst } from "@/modules/text/join-text";
import { L, useAssignMany } from "./logistics-hooks";
import { PhaseBadge } from "./logistics-ui";

const P = `${L}.solve.plan`;

/**
 * «Tavsiya bo'yicha berish»: tizim kimga nima berishni ko'rsatadi, dispetcher
 * keraksizini olib tashlab tasdiqlaydi. Tizim taklif qiladi — odam qaror
 * qiladi; ko'rilgan juftliklarning AYNAN o'zi beriladi.
 */
export function PlanDialog({
  orders,
  waiting,
  onClose,
}: {
  orders: LogisticsOrderCard[];
  /** Hozir ham haydovchisiz turgan ishlar (taxta jonli yangilanadi). */
  waiting: LogisticsOrderCard[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const asked = orders.slice(0, DISPATCH_PLAN_MAX);
  const plan = useDispatchPlan(asked.map((o) => ({ id: o.id, leg: o.phase })));
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const give = useAssignMany(`${P}.done`, onClose);
  const rows = plan.data ?? [];
  // Oyna ochiq turganda boshqa odam bergan ish qayta berilmasin.
  const open = new Set(waiting.map((o) => o.id));
  const ready = rows.filter((r) => r.driver && open.has(r.orderId));
  const none = rows.filter((r) => !r.driver);
  const picked = ready.filter((r) => !off.has(r.orderId));
  // `suggestionLine` bilan bir xil so'zlar: yarim kilometrdan kami — «yo'li ustida».
  const road = (d: { extraKm: number | null; approx: boolean }) =>
    (d.extraKm ?? 0) < 0.5
      ? t("dispatch.suggest.onTheWay")
      : t("dispatch.suggest.extraKm", {
          km: `${d.approx ? "≈" : ""}${d.extraKm!.toLocaleString("ru-RU")}`,
        });
  const toggle = (id: string) =>
    setOff((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(`${P}.title`)}</DialogTitle>
          <DialogDescription>{t(`${P}.hint`)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {plan.isLoading ? (
            <p className="text-sm text-muted-foreground">{t("dispatch.suggest.loading")}</p>
          ) : null}
          {plan.error ? <ErrorAlert message={getErrorMessage(plan.error) ?? ""} /> : null}
          {plan.data && !ready.length ? (
            <InfoCallout tone="warning">{t(`${P}.nobody`)}</InfoCallout>
          ) : null}
          {ready.length ? (
            <ul className="divide-y divide-divider rounded-lg border border-border">
              {ready.map((r) => (
                <li key={r.orderId}>
                  <label className="flex cursor-pointer items-start gap-3 px-3.5 py-3">
                    <Checkbox
                      className="mt-0.5"
                      checked={!off.has(r.orderId)}
                      onCheckedChange={() => toggle(r.orderId)}
                    />
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                        <span className="min-w-0 break-words">
                          № {r.orderNumber}, {r.customerName}
                        </span>
                        <PhaseBadge phase={r.leg} />
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {t(`${P}.to`, { driver: r.driver!.name })}
                        {r.driver!.extraKm != null ? `, ${lowerFirst(road(r.driver!))}` : ""}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : null}
          {none.length ? (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{t(`${P}.none`, { count: none.length })}</p>
              <ul className="space-y-1 text-sm text-muted-foreground">
                {none.map((r) => (
                  <li key={r.orderId}>
                    № {r.orderNumber}, {r.customerName}. {t(dispatchBlockKey(r.block)!)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {orders.length > asked.length ? (
            <InfoCallout tone="info">{t(`${P}.limit`, { count: DISPATCH_PLAN_MAX })}</InfoCallout>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("common.actions.cancel")}
          </Button>
          <Button
            type="button"
            disabled={!picked.length || give.isPending}
            onClick={() =>
              give.mutate(
                picked.map((r) => ({
                  order: { id: r.orderId, orderNumber: r.orderNumber, phase: r.leg },
                  driverId: r.driver!.id,
                })),
              )
            }
          >
            {give.isPending ? t("common.actions.saving") : t(`${P}.submit`, { count: picked.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
