import { useState } from "react";
import { Car, Check, Footprints, Loader2 } from "lucide-react";
import {
  orderPickOptions,
  usePickMyVehicle,
  type MyVehicleState,
} from "@/modules/driver-tracking";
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
import { useOnValueChange } from "@/hooks/useOnValueChange";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";

const NONE = "__none__";

/**
 * «Bugun qaysi mashinadasiz?» — haydovchining o'zi tanlaydi. Oxirgi haydagan
 * mashina oldindan tanlangan (odatda bir bosish); band mashina ham tanlanadi
 * — kimda ekani yoziladi va unga o'tadi; «Mashinasiz» — shaxsiy mashina yoki
 * piyoda (aks holda odam yolg'on mashina tanlashga majbur bo'lardi).
 */
export function VehiclePickDialog({
  open,
  onOpenChange,
  state,
  dismissLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: MyVehicleState;
  /** «Keyinroq» (ish boshlanganda so'ralganda) yoki «Bekor qilish». */
  dismissLabel: string;
}) {
  const { t } = useTranslation();
  const pick = usePickMyVehicle();
  const [choice, setChoice] = useState<string>(NONE);

  useOnValueChange(open, (isOpen) => {
    if (isOpen)
      setChoice(state.current?.vehicleId ?? state.suggestedId ?? NONE);
  });

  const submit = () =>
    pick.mutate(choice === NONE ? null : choice, {
      onSuccess: () => onOpenChange(false),
    });

  const options = orderPickOptions(state);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("vehicles.mine.question")}</DialogTitle>
          <DialogDescription>
            {t("vehicles.mine.questionHint")}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <ul className="space-y-2">
            {options.map((v) => (
              <Option
                key={v.id}
                selected={choice === v.id}
                onSelect={() => setChoice(v.id)}
                icon={Car}
                title={v.name}
                badge={v.plateNumber}
                note={
                  v.takenBy
                    ? t("vehicles.mine.takenBy", { name: v.takenBy })
                    : v.id === state.suggestedId
                      ? t("vehicles.mine.lastUsed")
                      : t("vehicles.mine.free")
                }
                warn={Boolean(v.takenBy)}
              />
            ))}
            <Option
              selected={choice === NONE}
              onSelect={() => setChoice(NONE)}
              icon={Footprints}
              title={t("vehicles.mine.noVehicle")}
              note={t("vehicles.mine.noVehicleHint")}
            />
          </ul>
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pick.isPending}
          >
            {dismissLabel}
          </Button>
          <Button type="button" onClick={submit} disabled={pick.isPending}>
            {pick.isPending && <Loader2 className="size-4 animate-spin" />}
            {t("vehicles.mine.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Option({
  selected,
  onSelect,
  icon: Icon,
  title,
  badge,
  note,
  warn,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: typeof Car;
  title: string;
  badge?: string | null;
  note: string;
  warn?: boolean;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
          selected
            ? "border-primary bg-primary/5"
            : "border-border/70 hover:bg-muted/50",
        )}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <Icon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="truncate text-sm font-semibold">{title}</span>
            {badge ? (
              <span className="shrink-0 font-mono text-xs text-muted-foreground">
                {badge}
              </span>
            ) : null}
          </span>
          <span
            className={cn(
              "block truncate text-xs",
              warn ? "text-amber-600" : "text-muted-foreground",
            )}
          >
            {note}
          </span>
        </span>
        <span
          className={cn(
            "flex size-5 shrink-0 items-center justify-center rounded-full border",
            selected
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border",
          )}
        >
          {selected ? <Check className="size-3" /> : null}
        </span>
      </button>
    </li>
  );
}
