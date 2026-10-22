import { useState } from "react";
import { Archive, Loader2 } from "lucide-react";
import {
  useArchiveVehicle,
  useSaveVehicle,
  type Vehicle,
} from "@/modules/driver-tracking";
import { ConfirmDialog } from "@/components/common";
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

/**
 * Mashina qo'shish / tahrirlash — tizimdagi boshqa formalar kabi DIALOG.
 * O'ng panel faqat ro'yxat va mashina uchun: forma panelga tiqilganda kichik
 * ekranda xarita ostiga tushib qolardi (foydalanuvchi rad etgan).
 * Haydovchi bu yerda YO'Q: u mashinaning xususiyati emas, kun ichida
 * almashadi — mashina panelidagi «Almashtirish» bilan jurnalga yoziladi.
 * Oyna ochilganda yaratiladi (shartli render), shuning uchun maydonlar har
 * doim o'sha mashina bilan to'ladi.
 */
export function VehicleFormDialog({
  vehicle,
  onCancel,
  onSaved,
  onArchived,
}: {
  vehicle: Vehicle | null;
  onCancel: () => void;
  onSaved: (vehicle: Vehicle) => void;
  onArchived: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveVehicle();
  const archive = useArchiveVehicle();
  const [name, setName] = useState(vehicle?.name ?? "");
  const [plate, setPlate] = useState(vehicle?.plateNumber ?? "");
  const [trackerId, setTrackerId] = useState(vehicle?.tracker?.uniqueId ?? "");
  const [simPhone, setSimPhone] = useState(vehicle?.tracker?.simPhone ?? "");
  const [confirmArchive, setConfirmArchive] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    save.mutate(
      {
        id: vehicle?.id ?? null,
        input: {
          name: name.trim(),
          plateNumber: plate.trim() || null,
          trackerId: trackerId.trim() || null,
          simPhone: trackerId.trim() ? simPhone.trim() || null : null,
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
            </Field>

            {/* Tracker IXTIYORIY — trackersiz mashina oddiy holat. */}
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
          </DialogBody>

          <DialogFooter className="sm:justify-between">
            {/* Arxiv — chap chetda, kichik: kamdan-kam va qaytariladigan amal. */}
            {vehicle ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setConfirmArchive(true)}
                className="text-muted-foreground"
              >
                <Archive className="size-4" />
                {t("vehicles.archive")}
              </Button>
            ) : (
              <span className="hidden sm:block" />
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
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
            </div>
          </DialogFooter>
        </form>

        <ConfirmDialog
          open={confirmArchive}
          onOpenChange={setConfirmArchive}
          title={t("vehicles.archiveConfirm.title", {
            name: vehicle?.name ?? "",
          })}
          description={t("vehicles.archiveConfirm.description")}
          isLoading={archive.isPending}
          confirmLabel={t("vehicles.archive")}
          confirmVariant="default"
          onConfirm={() =>
            vehicle &&
            archive.mutate(vehicle.id, {
              onSuccess: () => {
                setConfirmArchive(false);
                onArchived();
              },
            })
          }
        />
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
