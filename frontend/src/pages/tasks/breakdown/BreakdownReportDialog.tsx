import { useState } from "react";
import { ClipboardList, Loader2, TriangleAlert, Truck, Wrench, type LucideIcon } from "lucide-react";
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
import { getDriverLocation } from "@/components/vehicles/driver-location";
import { useTranslation } from "@/i18n";
import { appToast } from "@/lib/app-toast";
import { cn } from "@/lib/utils";
import { useReportFault, type FaultKind } from "@/modules/dispatch";
import { usePauseDriverTrip } from "@/modules/orders/hooks/useDriverTrip";
import { TRIP_PAUSE_MINUTES } from "@/modules/orders/utils/driver-trip";

const B = "dispatch.breakdown";
type Choice = "self" | FaultKind;

const CHOICES: { key: Choice; icon: LucideIcon; tone: string }[] = [
  { key: "self", icon: Wrench, tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  { key: "stuck", icon: Truck, tone: "bg-red-500/10 text-red-700 dark:text-red-300" },
  { key: "unsafe", icon: TriangleAlert, tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  { key: "minor", icon: ClipboardList, tone: "bg-muted text-muted-foreground dark:bg-white/10" },
];

/**
 * «Mashina buzildi» — bitta savol, to'rt javob: javobning o'zi kimga borishini
 * hal qiladi. «O'zim tuzataman» — odatdagi to'xtash («Ta'mir»), u endi
 * «To'xtash» oynasida takrorlanmaydi.
 */
export function BreakdownReportDialog({
  open,
  onOpenChange,
  hasVehicle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Mashinasi belgilanmagan haydovchining kichik nosozligi hech qayerga yozilmaydi. */
  hasVehicle: boolean;
}) {
  const { t } = useTranslation();
  const report = useReportFault();
  const pause = usePauseDriverTrip();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [note, setNote] = useState("");
  const [minutes, setMinutes] = useState<number>(30);
  const [locating, setLocating] = useState(false);
  const busy = report.isPending || pause.isPending || locating;
  const needsNote = choice === "unsafe" || choice === "minor";

  const close = () => {
    onOpenChange(false);
    setChoice(null);
    setNote("");
  };
  const submit = async () => {
    if (!choice) return;
    if (choice === "self") {
      pause.mutate({ reason: "repair", minutes }, { onSuccess: close });
      return;
    }
    setLocating(true);
    // Gilamni oladigan hamkasbi shu nuqtaga boradi; joy kelmasa ham xabar ketadi.
    const at = choice === "minor" ? null : await getDriverLocation(5_000);
    setLocating(false);
    report.mutate(
      { kind: choice, note: note.trim() || undefined, ...(at ? { lat: at.lat ?? undefined, lng: at.lng ?? undefined } : {}) },
      {
        onSuccess: () => {
          if (choice === "minor") appToast.success(`${B}.minorSaved`);
          close();
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? onOpenChange(true) : close())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t(`${B}.question`)}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-2">
            {CHOICES.filter((c) => hasVehicle || c.key !== "minor").map(({ key, icon: Icon, tone }) => (
              <button
                key={key}
                type="button"
                aria-pressed={choice === key}
                onClick={() => setChoice(key)}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border px-3 py-3 text-left transition-colors",
                  choice === key
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "border-border hover:bg-muted/50 dark:border-white/15",
                )}
              >
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", tone)}>
                  <Icon className="size-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold leading-snug">
                    {t(`${B}.choice.${key}.title`)}
                  </span>
                  <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">
                    {t(`${B}.choice.${key}.hint`)}
                  </span>
                </span>
              </button>
            ))}
          </div>
          {choice === "self" ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">{t("tasks.driver.trip.pauseMinutes")}</p>
              <div className="grid grid-cols-4 gap-2">
                {TRIP_PAUSE_MINUTES.map((m) => (
                  <Button
                    key={m}
                    type="button"
                    variant="outline"
                    aria-pressed={minutes === m}
                    className={cn("px-1", minutes === m && "border-primary bg-primary/5 ring-1 ring-primary")}
                    onClick={() => setMinutes(m)}
                  >
                    {t("tasks.driver.trip.minutes", { count: m })}
                  </Button>
                ))}
              </div>
            </div>
          ) : choice ? (
            <div className="space-y-1.5">
              <Label htmlFor="breakdown-note">
                {t(needsNote ? `${B}.note` : `${B}.noteOptional`)}
              </Label>
              <Input
                id="breakdown-note"
                value={note}
                maxLength={300}
                placeholder={t(`${B}.notePlaceholder.${choice}`)}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            className="w-full"
            disabled={!choice || busy || (needsNote && !note.trim())}
            onClick={() => void submit()}
          >
            {busy ? <Loader2 className="animate-spin" /> : null}
            {t(`${B}.submit.${choice ?? "stuck"}`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
