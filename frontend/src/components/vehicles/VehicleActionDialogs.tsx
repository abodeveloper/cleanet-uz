import { useArchiveVehicle, type Vehicle } from "@/modules/driver-tracking";
import { ConfirmDialog } from "@/components/common";
import { useTranslation } from "@/i18n";
import { VehicleDriverDialog } from "./VehicleDriverDialog";
import { VehicleEngineDialog } from "./VehicleEngineDialog";
import { VehicleFormDialog } from "./VehicleFormDialog";
import { VehicleTrackerDialog } from "./VehicleTrackerDialog";

/** Mashina ustidagi amal — jadval menyusi va mashina sahifasi bir xil ochadi. */
export type VehicleAction =
  | { kind: "create" }
  | { kind: "edit" | "tracker" | "driver" | "archive"; vehicle: Vehicle }
  | { kind: "engine"; vehicle: Vehicle; engineAction: "stop" | "resume" };

/**
 * Amal oynalari BITTA joyda: «Mashinalar» jadvali ham, mashina sahifasi ham
 * shu komponentni chizadi — ikki nusxa yozilsa oynalar ajralib ketardi.
 */
export function VehicleActionDialogs({
  action,
  onClose,
  onSaved,
  onArchived,
}: {
  action: VehicleAction | null;
  onClose: () => void;
  onSaved?: (vehicle: Vehicle) => void;
  onArchived?: () => void;
}) {
  const { t } = useTranslation();
  const archive = useArchiveVehicle();
  if (!action) return null;

  if (action.kind === "create" || action.kind === "edit") {
    const vehicle = action.kind === "create" ? null : action.vehicle;
    return (
      <VehicleFormDialog
        key={vehicle?.id ?? "new"}
        vehicle={vehicle}
        onCancel={onClose}
        onSaved={(v) => {
          onClose();
          onSaved?.(v);
        }}
      />
    );
  }
  // Tracker — o'z oynasi: tahrirlash bilan bir xil oyna EMAS.
  if (action.kind === "tracker") {
    return <VehicleTrackerDialog vehicle={action.vehicle} onClose={onClose} />;
  }
  if (action.kind === "driver") {
    return <VehicleDriverDialog vehicle={action.vehicle} onClose={onClose} />;
  }
  if (action.kind === "engine") {
    return (
      <VehicleEngineDialog
        vehicle={action.vehicle}
        action={action.engineAction}
        onClose={onClose}
      />
    );
  }
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t("vehicles.archiveConfirm.title", { name: action.vehicle.name })}
      description={t("vehicles.archiveConfirm.description")}
      isLoading={archive.isPending}
      confirmLabel={t("vehicles.archive")}
      confirmVariant="default"
      onConfirm={() =>
        archive.mutate(action.vehicle.id, {
          onSuccess: () => {
            onClose();
            onArchived?.();
          },
        })
      }
    />
  );
}
