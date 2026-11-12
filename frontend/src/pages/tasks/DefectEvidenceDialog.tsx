import { useState } from "react";
import { MultiImageUpload } from "@/components/common";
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
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import { useSetPickupItemEvidence, type DriverTaskItem } from "@/modules/orders";

/**
 * Nuqson isboti — haydovchi mijoz oldida buyumga rasm va izoh biriktiradi
 * (nizoda «gilam olinganda shunday edi» dalili). Haydovchi kartasidan
 * ajratilgan: oyna o'z holatini o'zi ushlaydi.
 */
export function DefectEvidenceDialog({
  item,
  onClose,
}: {
  item: DriverTaskItem | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      {/* Buyum almashsa forma yangidan — saqlangan rasm va izohdan boshlanadi. */}
      {item ? <EvidenceForm key={item.id} item={item} onClose={onClose} /> : null}
    </Dialog>
  );
}

function EvidenceForm({ item, onClose }: { item: DriverTaskItem; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSetPickupItemEvidence();
  const [photos, setPhotos] = useState<string[]>(item.defectPhotos ?? []);
  const [note, setNote] = useState(item.defectNote ?? "");

  const submit = async () => {
    await save.mutateAsync({ itemId: item.id, photos, note: note.trim() || undefined });
    onClose();
  };

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("tasks.driver.defectDialogTitle")}</DialogTitle>
        <DialogDescription>
          {t("tasks.driver.defectDialogDesc", { item: item.shortId ?? "" })}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-3">
        <div className="space-y-1.5">
          <label className="text-sm font-medium">{t("tasks.driver.defectPhotos")}</label>
          <MultiImageUpload value={photos} onChange={setPhotos} />
          <p className="text-xs text-muted-foreground">{t("tasks.driver.defectPhotoHint")}</p>
        </div>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t("tasks.driver.defectNotePlaceholder")}
          rows={3}
        />
      </DialogBody>
      <DialogFooter className="gap-2">
        <Button variant="outline" onClick={onClose}>
          {t("common.actions.cancel")}
        </Button>
        <Button onClick={() => void submit()} disabled={save.isPending}>
          {t("common.actions.save")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
