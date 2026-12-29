import { useState } from "react";
import { Car, Check, Footprints, KeyRound, Loader2, Star } from "lucide-react";
import {
  blockAllowsRequest,
  minutesLeft,
  needsRequest,
  orderPickOptions,
  pickBlockText,
  pickKind,
  pickKindText,
  useCancelVehicleRequest,
  usePickMyVehicle,
  useRequestMyVehicle,
  type MyVehicleState,
  type PickKind,
  type VehiclePickOutcome,
} from "@/modules/driver-tracking";
import { InfoCallout } from "@/components/common";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useOnValueChange } from "@/hooks/useOnValueChange";
import { cn } from "@/lib/utils";
import { useNow } from "@/hooks/useNow";
import { useTranslation } from "@/i18n";
import { getDriverLocation } from "./driver-location";
import { PlateNumber } from "./PlateNumber";

const NONE = "__none__";

type Blocked = Extract<VehiclePickOutcome, { status: "blocked" }> & {
  vehicleId: string;
};

/**
 * «Bugun qaysi mashinadasiz?» — haydovchi o'zi tanlaydi.
 *
 * Qoidalar serverda (`vehicle-assignment-rules.ts`), ekran faqat aniq
 * aytadi: o'zi oladigan mashina — «Olish» (yonida bo'lsa); band yoki
 * boshqaning doimiy mashinasi — «So'rov yuborish» (hozirgi / doimiy
 * haydovchi yoki rahbar tasdiqlaydi). Ilgari band mashina ham tanlanar va
 * egasini so'ramasdan undan tortib olinardi. Joy kerak bo'lsa (tracker bor)
 * tugma bosilganda so'raladi; uzoqda yoki aniqlanmasa — sababi va
 * «So'rov yuborish» (ish to'xtab qolmaydi, qarorni odam beradi).
 */
export function VehiclePickDialog({
  open,
  onOpenChange,
  state,
  dismissLabel,
  title,
  notice = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: MyVehicleState;
  /** «Keyinroq» (ish boshlanganda so'ralganda) yoki «Bekor qilish». */
  dismissLabel: string;
  /** Buzilgan mashinadan boshqasiga o'tishda boshqa savol. */
  title?: string;
  notice?: string | null;
}) {
  const { t } = useTranslation();
  const pick = usePickMyVehicle();
  const request = useRequestMyVehicle();
  const cancel = useCancelVehicleRequest();
  const [choice, setChoice] = useState<string>(NONE);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [note, setNote] = useState("");
  const [locating, setLocating] = useState(false);
  const now = useNow(open);

  useOnValueChange(open, (isOpen) => {
    if (!isOpen) return;
    const usable = (id: string | null | undefined) =>
      state.vehicles.some((v) => v.id === id && !v.broken) ? id : null;
    setChoice(usable(state.current?.vehicleId) ?? usable(state.suggestedId) ?? NONE);
    setBlocked(null);
    setNote("");
  });

  const currentId = state.current?.vehicleId ?? null;
  const options = orderPickOptions(state);
  const selected = options.find((v) => v.id === choice) ?? null;
  const kind: PickKind | null = selected ? pickKind(selected, currentId) : null;
  const blockedHere = blocked && blocked.vehicleId === choice ? blocked : null;
  // Yo'ldagi buyurtma to'sig'ini so'rov yechmaydi — buyurtmani yakunlash kerak.
  const hardBlocked = Boolean(blockedHere && !blockAllowsRequest(blockedHere.block));
  const requestMode = Boolean(
    kind && (needsRequest(kind) || (blockedHere && !hardBlocked)),
  );
  const busy = pick.isPending || request.isPending || locating;
  const outgoing = state.outgoing ?? null;

  const choose = (id: string) => {
    setChoice(id);
    setBlocked(null);
  };

  const locate = async () => {
    if (!selected?.checksPresence) return null;
    setLocating(true);
    try {
      return await getDriverLocation();
    } finally {
      setLocating(false);
    }
  };

  const submit = async () => {
    if (choice === NONE) {
      pick.mutate(
        { vehicleId: null, location: await getDriverLocation(8_000) },
        {
          onSuccess: (data) => {
            if (data.outcome?.status === "blocked") {
              setBlocked({ ...data.outcome, vehicleId: NONE });
              return;
            }
            onOpenChange(false);
          },
        },
      );
      return;
    }
    if (!selected || kind === "current") {
      onOpenChange(false);
      return;
    }
    const location = await locate();
    if (requestMode) {
      request.mutate(
        { vehicleId: selected.id, location, note: note.trim() || null },
        { onSuccess: () => onOpenChange(false) },
      );
      return;
    }
    pick.mutate(
      { vehicleId: selected.id, location },
      {
        onSuccess: (data) => {
          const outcome = data.outcome;
          if (outcome?.status === "blocked") {
            setBlocked({ ...outcome, vehicleId: selected.id });
            return;
          }
          onOpenChange(false);
        },
      },
    );
  };

  const primaryLabel = locating
    ? t("vehicles.mine.locating")
    : choice === NONE
      ? t("vehicles.mine.noVehicleBtn")
      : kind === "current"
        ? t("vehicles.mine.confirm")
        : requestMode
          ? t("vehicles.mine.requestBtn")
          : t("vehicles.mine.take");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title ?? t("vehicles.mine.question")}</DialogTitle>
          <DialogDescription>
            {t("vehicles.mine.questionHint")}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {notice ? <InfoCallout tone="warning">{notice}</InfoCallout> : null}
          {outgoing ? (
            <div className="flex items-center gap-3 rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-2.5 dark:border-amber-900/60 dark:bg-amber-400/12">
              <KeyRound className="size-4 shrink-0 text-amber-600" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {t("vehicles.handover.outgoing", {
                    vehicle: outgoing.vehicleName,
                  })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("vehicles.handover.waiting", {
                    minutes: minutesLeft(outgoing.expiresAt, now),
                  })}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={cancel.isPending}
                onClick={() => cancel.mutate(outgoing.id)}
              >
                {t("vehicles.handover.cancel")}
              </Button>
            </div>
          ) : null}

          <ul className="space-y-2">
            {options.map((v) => {
              const k = pickKind(v, currentId);
              return (
                <Option
                  key={v.id}
                  selected={choice === v.id}
                  onSelect={() => choose(v.id)}
                  icon={k === "mine" || k === "current" ? Star : Car}
                  title={v.name}
                  badge={v.plateNumber}
                  note={pickKindText(t, v, k)}
                  tone={
                    k === "occupied"
                      ? "warn"
                      : k === "mine" || k === "current"
                        ? "primary"
                        : "muted"
                  }
                  tag={needsRequest(k) ? t("vehicles.mine.byRequest") : null}
                />
              );
            })}
            <Option
              selected={choice === NONE}
              onSelect={() => choose(NONE)}
              icon={Footprints}
              title={t("vehicles.mine.noVehicle")}
              note={t("vehicles.mine.noVehicleHint")}
            />
          </ul>

          {blockedHere ? (
            <InfoCallout tone="warning">
              {pickBlockText(t, blockedHere.block, blockedHere)}
            </InfoCallout>
          ) : selected && kind && needsRequest(kind) ? (
            <InfoCallout tone="info">
              {t("vehicles.mine.needsRequestHint", {
                who: t(
                  kind === "occupied"
                    ? "vehicles.mine.needsRequestHolder"
                    : "vehicles.mine.needsRequestRegular",
                ),
              })}
            </InfoCallout>
          ) : null}

          {requestMode ? (
            <div className="space-y-1.5">
              <Label htmlFor="vehicle-request-note">
                {t("vehicles.handover.noteLabel")}
              </Label>
              <Input
                id="vehicle-request-note"
                value={note}
                maxLength={200}
                placeholder={t("vehicles.handover.notePlaceholder")}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            {dismissLabel}
          </Button>
          <Button
            type="button"
            onClick={() => void submit()}
            disabled={busy || hardBlocked}
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            {primaryLabel}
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
  tone = "muted",
  tag,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: typeof Car;
  title: string;
  badge?: string | null;
  note: string;
  tone?: "muted" | "warn" | "primary";
  /** Izoh ostidagi kichik yorliq («So'rov yuborish» — so'rov bilan olinadi). */
  tag?: string | null;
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
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg",
            tone === "primary" ? "bg-primary/10 text-primary" : "bg-muted",
          )}
        >
          <Icon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          {/* 360 px da nom, raqam va yorliq bir qatorga sig'maydi: o'raladi. */}
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="break-words text-sm font-semibold">{title}</span>
            <PlateNumber value={badge} />
          </span>
          <span
            className={cn(
              "mt-0.5 block text-xs leading-snug",
              tone === "warn"
                ? "text-amber-600"
                : tone === "primary"
                  ? "text-primary"
                  : "text-muted-foreground",
            )}
          >
            {note}
          </span>
          {tag ? (
            <span className="mt-1.5 inline-block rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              {tag}
            </span>
          ) : null}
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
