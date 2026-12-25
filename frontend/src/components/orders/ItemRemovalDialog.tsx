import { useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { InfoCallout } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";

export type ItemRemovalMode = "cancel" | "lost";

interface Props {
  mode: ItemRemovalMode | null;
  shortId: string;
  serviceName: string;
  /** Buyurtmada shundan boshqa tirik buyum yo'q. */
  isLastItem?: boolean;
  isLoading: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
}

/**
 * Buyumni buyurtmadan chiqarish — sabab MAJBURIY.
 *
 * Chaqiruvchi `key` bilan qayta yaratadi (har buyum/amal uchun yangi nusxa),
 * shuning uchun sabab maydonini `useEffect` bilan tozalash SHART emas —
 * komponent o'zi toza holatda ochiladi.
 *
 * Bekor qilish va yo'qolish bitta oynada: farqi faqat matnda va oqibatida
 * (yo'qolganda tovon masalasi ochiladi). Sabab majburiy, chunki bu yozuv
 * keyin mijoz bilan nizoda ham, xodim javobgarligida ham dalil bo'ladi.
 *
 * Tuzilma boshqa oynalar bilan bir xil (`RefundDialog` andozasi):
 * `DialogContent` `p-0` bilan keladi, shuning uchun o'rta qism MAJBURIY
 * `DialogBody` ichida bo'ladi — aks holda maydon oyna chetlariga yopishadi.
 */
export function ItemRemovalDialog({
  mode,
  shortId,
  serviceName,
  isLastItem,
  isLoading,
  onOpenChange,
  onConfirm,
}: Props) {
  const { t } = useTranslation();
  const [reason, setReason] = useState("");

  if (!mode) return null;
  const trimmed = reason.trim();

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(`orderDetail.itemRemoval.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`orderDetail.itemRemoval.${mode}.description`, {
              shortId,
              service: serviceName,
            })}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3">
          {mode === "lost" && isLastItem ? (
            <InfoCallout tone="warning">
              {t("orderDetail.itemRemoval.lost.lastItem")}
            </InfoCallout>
          ) : null}
          <div>
          <Label htmlFor="removal-reason" className="mb-1.5 block">
            {t(`orderDetail.itemRemoval.${mode}.reasonLabel`)}
          </Label>
          <Textarea
            id="removal-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t(`orderDetail.itemRemoval.${mode}.reasonPlaceholder`)}
            rows={3}
            maxLength={1000}
          />
          </div>
        </DialogBody>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
          >
            {t("common.actions.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={!trimmed || isLoading}
            onClick={() => onConfirm(trimmed)}
          >
            {isLoading && <Loader2 className="size-4 animate-spin" />}
            {t(`orderDetail.itemRemoval.${mode}.confirm`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
