import { useState } from "react";
import { Bell, Gauge, House, KeyRound, Loader2, Moon } from "lucide-react";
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
    assignment: data.assignment ?? { presenceRadiusM: 300, requestTtlMin: 30 },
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
  const setAssign = (patch: Partial<VehicleRules["assignment"]>) =>
    setRules((r) => ({ ...r, assignment: { ...r.assignment, ...patch } }));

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

        <section className="rounded-xl border border-border/60 p-3.5">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <KeyRound className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {t("vehicles.rules.assignment.title")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("vehicles.rules.assignment.hint")}
              </p>
            </div>
          </div>
          <div className="mt-3.5 space-y-3 border-t border-border/50 pt-3.5">
            <PresetRow
              label={t("vehicles.rules.assignment.radius")}
              value={rules.assignment.presenceRadiusM}
              options={RADIUS_PRESETS}
              format={(n) =>
                n === 0
                  ? t("vehicles.rules.assignment.off")
                  : t("vehicles.rules.assignment.meters", { n })
              }
              onChange={(presenceRadiusM) => setAssign({ presenceRadiusM })}
            />
            <PresetRow
              label={t("vehicles.rules.assignment.ttl")}
              value={rules.assignment.requestTtlMin}
              options={TTL_PRESETS}
              format={(n) => t("vehicles.rules.assignment.minutes", { n })}
              onChange={(requestTtlMin) => setAssign({ requestTtlMin })}
            />
          </div>
        </section>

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

/** Joy tekshiruvi masofasi (0 — tekshirilmaydi) va so'rov muddati — tayyor qiymatlar. */
const RADIUS_PRESETS = [0, 100, 200, 300, 500, 1000];
const TTL_PRESETS = [10, 15, 30, 60, 120];

function PresetRow({
  label,
  value,
  options,
  format,
  onChange,
}: {
  label: string;
  value: number;
  options: number[];
  format: (n: number) => string;
  onChange: (n: number) => void;
}) {
  // Saqlangan qiymat tayyorlar orasida bo'lmasa ham ko'rinsin (tanlangan holda).
  const all = options.includes(value)
    ? options
    : [...options, value].sort((a, b) => a - b);
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-1.5">
        {all.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-pressed={value === n}
            className={
              value === n
                ? "h-8 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground"
                : "h-8 rounded-lg border border-border/70 bg-background px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
            }
          >
            {format(n)}
          </button>
        ))}
      </div>
    </div>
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
