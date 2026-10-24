import { useState } from "react";
import { Bell, Gauge, House, Loader2, Moon } from "lucide-react";
import {
  useSaveVehicleRules,
  useVehicleRules,
  useVehicleZones,
  type VehicleRules,
} from "@/modules/driver-tracking";
import { InfoCallout, LoadingState } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/i18n";

/**
 * Mashina qoidalari — DIALOG (sozlama formasi panelga tiqilmaydi). Ikkalasi ham
 * ixtiyoriy va standartda o'chiq: korxona o'zi yoqadi, o'zi o'chiradi.
 * Yoqilganda tracker nuqtasi qoidaga solishtiriladi — buzilsa xronologiyada
 * hodisa va «Mashinalarni boshqarish» huquqi borlarga xabar.
 */
export function VehicleRulesDialog({ onBack }: { onBack: () => void }) {
  const { data, isLoading } = useVehicleRules(true);
  if (isLoading || !data) {
    return (
      <PanelShell onBack={onBack}>
        <DialogBody>
          <LoadingState bare />
        </DialogBody>
      </PanelShell>
    );
  }
  // Eski server `returnToBase` ni bermaydi — forma standart (o'chiq) bilan.
  const initial: VehicleRules = {
    ...data,
    returnToBase: data.returnToBase ?? { enabled: false, time: "21:00" },
  };
  // Ma'lumot kelgach forma o'sha qiymat bilan bir marta to'ladi.
  return (
    <RulesForm
      key={JSON.stringify(initial)}
      initial={initial}
      onBack={onBack}
    />
  );
}

function PanelShell({
  onBack,
  children,
}: {
  onBack: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open onOpenChange={(open) => !open && onBack()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("vehicles.rules.title")}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function RulesForm({
  initial,
  onBack,
}: {
  initial: VehicleRules;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveVehicleRules();
  const [rules, setRules] = useState<VehicleRules>(initial);
  const dirty = JSON.stringify(rules) !== JSON.stringify(initial);
  const kmhValid = rules.speedLimit.kmh >= 20 && rules.speedLimit.kmh <= 200;
  const hoursValid = Boolean(rules.afterHours.from && rules.afterHours.to);
  const returnValid = Boolean(rules.returnToBase.time);
  // «Bazaga qaytmadi» bazasiz ishlamaydi — buni yoqishdan oldin aytamiz.
  const zones = useVehicleZones();
  const hasBase = zones.data?.zones.some((z) => z.isBase) ?? true;

  const setHours = (patch: Partial<VehicleRules["afterHours"]>) =>
    setRules((r) => ({ ...r, afterHours: { ...r.afterHours, ...patch } }));
  const setSpeed = (patch: Partial<VehicleRules["speedLimit"]>) =>
    setRules((r) => ({ ...r, speedLimit: { ...r.speedLimit, ...patch } }));
  const setReturn = (patch: Partial<VehicleRules["returnToBase"]>) =>
    setRules((r) => ({ ...r, returnToBase: { ...r.returnToBase, ...patch } }));

  return (
    <PanelShell onBack={onBack}>
      <DialogBody className="space-y-3">
        <RuleCard
          icon={Moon}
          title={t("vehicles.rules.afterHours.title")}
          hint={t("vehicles.rules.afterHours.hint")}
          enabled={rules.afterHours.enabled}
          onToggle={(enabled) => setHours({ enabled })}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="vr-from">
                {t("vehicles.rules.afterHours.from")}
              </Label>
              <Input
                id="vr-from"
                type="time"
                value={rules.afterHours.from}
                onChange={(e) => setHours({ from: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vr-to">{t("vehicles.rules.afterHours.to")}</Label>
              <Input
                id="vr-to"
                type="time"
                value={rules.afterHours.to}
                onChange={(e) => setHours({ to: e.target.value })}
              />
            </div>
          </div>
        </RuleCard>

        <RuleCard
          icon={Gauge}
          title={t("vehicles.rules.speed.title")}
          hint={t("vehicles.rules.speed.hint")}
          enabled={rules.speedLimit.enabled}
          onToggle={(enabled) => setSpeed({ enabled })}
        >
          <div className="space-y-1.5">
            <Label htmlFor="vr-kmh">{t("vehicles.rules.speed.limit")}</Label>
            <div className="flex items-center gap-2">
              <Input
                id="vr-kmh"
                type="number"
                min={20}
                max={200}
                value={rules.speedLimit.kmh || ""}
                onChange={(e) =>
                  setSpeed({ kmh: Math.round(Number(e.target.value)) || 0 })
                }
                className="w-28 tabular-nums"
              />
              <span className="text-sm text-muted-foreground">
                {t("vehicles.rules.speed.unit")}
              </span>
            </div>
            {!kmhValid ? (
              <p className="text-xs text-destructive">
                {t("vehicles.rules.speed.range")}
              </p>
            ) : null}
          </div>
        </RuleCard>

        <RuleCard
          icon={House}
          title={t("vehicles.rules.returnToBase.title")}
          hint={t("vehicles.rules.returnToBase.hint")}
          enabled={rules.returnToBase.enabled}
          onToggle={(enabled) => setReturn({ enabled })}
        >
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="vr-return">
                {t("vehicles.rules.returnToBase.time")}
              </Label>
              <Input
                id="vr-return"
                type="time"
                value={rules.returnToBase.time}
                onChange={(e) => setReturn({ time: e.target.value })}
                className="w-32"
              />
            </div>
            {!hasBase ? (
              <InfoCallout tone="warning">
                {t("vehicles.rules.returnToBase.noBase")}
              </InfoCallout>
            ) : null}
          </div>
        </RuleCard>

        <InfoCallout
          tone="info"
          icon={Bell}
          title={t("vehicles.rules.always.title")}
        >
          {t("vehicles.rules.always.text")}
        </InfoCallout>
      </DialogBody>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={save.isPending}
        >
          {t("common.actions.cancel")}
        </Button>
        <Button
          type="button"
          disabled={
            !dirty || !kmhValid || !hoursValid || !returnValid || save.isPending
          }
          onClick={() => save.mutate(rules, { onSuccess: onBack })}
        >
          {save.isPending && <Loader2 className="size-4 animate-spin" />}
          {t("common.actions.save")}
        </Button>
      </DialogFooter>
    </PanelShell>
  );
}

function RuleCard({
  icon: Icon,
  title,
  hint,
  enabled,
  onToggle,
  children,
}: {
  icon: typeof Moon;
  title: string;
  hint: string;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border/60 p-3.5">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={onToggle}
          aria-label={title}
          className="mt-1"
        />
      </div>
      {/* Qiymatlar faqat yoqilganda — o'chiq qoidaning soati ahamiyatsiz. */}
      {enabled ? (
        <div className="mt-3.5 border-t border-border/50 pt-3.5">
          {children}
        </div>
      ) : null}
    </section>
  );
}
