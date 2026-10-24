import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useSaveVehicle, type Vehicle } from "@/modules/driver-tracking";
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
import { useTranslation } from "@/i18n";
import { PlateNumber } from "./PlateNumber";

/**
 * Mashina qo'shish / tahrirlash — DIALOG. Tahrirlashda FAQAT mashinaning
 * o'zi (nomi, davlat raqami): tracker — alohida amal va alohida oyna
 * (`VehicleTrackerDialog`), arxiv — «⋯» menyuda. Ilgari tahrirlash va
 * «Tracker biriktirish» bitta oynani ochardi (faqat kursor joyi boshqa) —
 * foydalanuvchi rad etgan. Qo'shishda tracker IXTIYORIY qadam bo'lib
 * qoladi: mashinani bir oynada to'liq kiritish mumkin bo'lsin.
 * Haydovchi bu yerda YO'Q: u kun ichida almashadi (jurnal).
 */
export function VehicleFormDialog({
  vehicle,
  onCancel,
  onSaved,
}: {
  vehicle: Vehicle | null;
  onCancel: () => void;
  onSaved: (vehicle: Vehicle) => void;
}) {
  const { t } = useTranslation();
  const save = useSaveVehicle();
  const [name, setName] = useState(vehicle?.name ?? "");
  const [plate, setPlate] = useState(vehicle?.plateNumber ?? "");
  const [trackerId, setTrackerId] = useState(vehicle?.tracker?.uniqueId ?? "");
  const [simPhone, setSimPhone] = useState(vehicle?.tracker?.simPhone ?? "");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    save.mutate(
      {
        id: vehicle?.id ?? null,
        input: {
          name: name.trim(),
          plateNumber: plate.trim() || null,
          // Tahrirlashda tracker tegilmaydi — u o'z oynasida o'zgaradi.
          trackerId: vehicle
            ? (vehicle.tracker?.uniqueId ?? null)
            : trackerId.trim() || null,
          simPhone: vehicle
            ? (vehicle.tracker?.simPhone ?? null)
            : trackerId.trim()
              ? simPhone.trim() || null
              : null,
        },
      },
      { onSuccess: onSaved },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>
              {vehicle ? t("vehicles.editTitle") : t("vehicles.add")}
            </DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <Field label={t("vehicles.name")}>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("vehicles.namePlaceholder")}
                maxLength={80}
                autoFocus
              />
            </Field>
            <Field label={t("vehicles.plate")}>
              <Input
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                placeholder={t("vehicles.platePlaceholder")}
                maxLength={20}
                className="font-mono"
              />
              {/* Lavha jonli — format to'g'ri tanilganini odam darrov ko'radi. */}
              {plate.trim() ? (
                <PlateNumber value={plate} size="md" className="mt-2" />
              ) : null}
            </Field>

            {/* Tracker faqat QO'SHISHDA va IXTIYORIY — trackersiz mashina oddiy holat. */}
            {vehicle ? null : (
              <div className="space-y-4 rounded-xl border border-border/60 p-3.5">
                <div>
                  <p className="text-sm font-semibold">
                    {t("vehicles.trackerSection")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("vehicles.trackerSectionHint")}
                  </p>
                </div>
                <Field
                  label={t("vehicles.trackerId")}
                  hint={t("vehicles.trackerIdHint")}
                >
                  <Input
                    value={trackerId}
                    onChange={(e) => setTrackerId(e.target.value)}
                    placeholder={t("vehicles.trackerIdPlaceholder")}
                    maxLength={40}
                    inputMode="numeric"
                    className="font-mono"
                  />
                </Field>
                {trackerId.trim() ? (
                  <Field
                    label={t("vehicles.simPhone")}
                    hint={t("vehicles.simPhoneHint")}
                  >
                    <Input
                      value={simPhone}
                      onChange={(e) => setSimPhone(e.target.value)}
                      placeholder="+998 90 123 45 67"
                      maxLength={30}
                      inputMode="tel"
                      className="font-mono"
                    />
                  </Field>
                ) : null}
              </div>
            )}
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={save.isPending}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" disabled={!name.trim() || save.isPending}>
              {save.isPending && <Loader2 className="size-4 animate-spin" />}
              {t("common.actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
