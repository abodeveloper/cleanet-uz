import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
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
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import {
  useQuickReplies,
  useSaveQuickReplies,
  type QuickReply,
} from "@/modules/order-requests";

const K = "orderRequests.inbox.quick";

/**
 * Tez javoblar — korxonaga bitta ro'yxat (rahbar va menejer sozlaydi).
 * Operator «Yozishmalar» da nomini bosadi yoki «/» yozib tanlaydi; matn
 * maydonga tushadi va yuborishdan oldin o'zgartiriladi.
 */
export function QuickRepliesDialog({ onClose }: { onClose: () => void }) {
  const { data } = useQuickReplies();
  // Forma yuklangan ro'yxatdan bir marta boshlanadi.
  return data ? <QuickRepliesEditor initial={data} onClose={onClose} /> : null;
}

function QuickRepliesEditor({
  initial,
  onClose,
}: {
  initial: QuickReply[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveQuickReplies();
  const [rows, setRows] = useState<QuickReply[]>(initial);

  const patch = (i: number, p: Partial<QuickReply>) =>
    setRows((r) => r.map((x, k) => (k === i ? { ...x, ...p } : x)));

  const submit = async () => {
    try {
      await save.mutateAsync(rows);
      toast.success(t(`${K}.saved`));
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <Dialog open onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t(`${K}.title`)}</DialogTitle>
          <DialogDescription>{t(`${K}.description`)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid max-h-[60vh] gap-3 overflow-y-auto">
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t(`${K}.empty`)}</p>
          ) : null}
          {rows.map((r, i) => (
            <div key={r.id} className="grid gap-1.5 rounded-lg border border-border p-2.5">
              <div className="flex gap-2">
                <Input
                  value={r.title}
                  maxLength={40}
                  placeholder={t(`${K}.titlePlaceholder`)}
                  onChange={(e) => patch(i, { title: e.target.value })}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t(`${K}.remove`)}
                  onClick={() => setRows((x) => x.filter((_, k) => k !== i))}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <Textarea
                rows={2}
                value={r.text}
                maxLength={900}
                placeholder={t(`${K}.textPlaceholder`)}
                onChange={(e) => patch(i, { text: e.target.value })}
              />
            </div>
          ))}
          {rows.length < 50 ? (
            <Button
              variant="outline"
              className="justify-self-start"
              onClick={() =>
                setRows((x) => [
                  ...x,
                  { id: `n${Date.now().toString(36)}`, title: "", text: "" },
                ])
              }
            >
              <Plus className="size-4" />
              {t(`${K}.add`)}
            </Button>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t(`${K}.cancel`)}
          </Button>
          <Button onClick={() => void submit()} disabled={save.isPending}>
            {t(`${K}.save`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
