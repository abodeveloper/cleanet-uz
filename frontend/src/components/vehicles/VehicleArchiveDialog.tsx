import { Archive, Loader2, RotateCcw } from "lucide-react";
import {
  useArchivedVehicles,
  useRestoreVehicle,
} from "@/modules/driver-tracking";
import { LoadingState } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFormatDate, useTranslation } from "@/i18n";

/**
 * Arxivdagi mashinalar (sotilgan, ishdan chiqqan). O'chirilmagan — yo'l va
 * haydovchilar tarixi qoladi; adashib arxivlangani qaytariladi. DIALOG —
 * o'ng panel faqat ro'yxat va mashina uchun.
 */
export function VehicleArchiveDialog({
  canEdit,
  onBack,
}: {
  canEdit: boolean;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const { data = [], isLoading } = useArchivedVehicles(true);
  const restore = useRestoreVehicle();

  return (
    <Dialog open onOpenChange={(open) => !open && onBack()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("vehicles.archiveTitle")}</DialogTitle>
        </DialogHeader>
        <DialogBody className="px-0 py-0 pb-2">
          {isLoading ? (
            <LoadingState bare />
          ) : data.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
              <Archive className="size-6 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                {t("vehicles.archiveEmpty")}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border/50">
              {data.map((v) => (
                <li key={v.id} className="flex items-center gap-3 px-6 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="truncate text-sm font-semibold">
                        {v.name}
                      </span>
                      {v.plateNumber ? (
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                          {v.plateNumber}
                        </span>
                      ) : null}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {t("vehicles.archivedOn", {
                        date: formatDateAbsolute(v.archivedAt!),
                      })}
                    </span>
                  </span>
                  {canEdit ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => restore.mutate(v.id)}
                      disabled={restore.isPending}
                    >
                      {restore.isPending && restore.variables === v.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="size-3.5" />
                      )}
                      {t("vehicles.restore")}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
