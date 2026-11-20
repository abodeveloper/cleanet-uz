import { useState } from "react";
import { Languages, Plus, Trash2 } from "lucide-react";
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
import {
  QUICK_REPLY_SAMPLES,
  QUICK_REPLY_TOKENS,
} from "@/modules/order-requests/utils/quick-replies";

const K = "orderRequests.inbox.quick";

/**
 * Tez javoblar — korxonaga bitta ro'yxat (rahbar va menejer sozlaydi).
 * Operator «Yozishmalar» da nomini bosadi yoki «/» yozib tanlaydi; matn
 * maydonga tushadi va yuborishdan oldin o'zgartiriladi.
 */
export function QuickRepliesDialog({
  onClose,
  draft,
}: {
  onClose: () => void;
  /** Yozish maydonidan «Tez javob qilib saqlash» — yangi qator shu matn bilan. */
  draft?: string;
}) {
  const { data } = useQuickReplies();
  // Forma yuklangan ro'yxatdan bir marta boshlanadi.
  return data ? (
    <QuickRepliesEditor
      initial={
        draft?.trim()
          ? [...data, { id: newId(), title: "", text: draft.trim() }]
          : data
      }
      onClose={onClose}
    />
  ) : null;
}

const newId = () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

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
  // Ruscha maydon — matni bor qatorda doim, boshqasida «Ruscha matn» bosilganda.
  const [ruOpen, setRuOpen] = useState<Set<string>>(
    () => new Set(initial.filter((r) => r.textRu).map((r) => r.id)),
  );
  const unused = QUICK_REPLY_SAMPLES.filter(
    (sample) => !rows.some((r) => r.title.trim() === sample.title),
  );
  const addSample = (sample: (typeof QUICK_REPLY_SAMPLES)[number]) => {
    const id = newId();
    setRows((x) => [...x, { id, ...sample }]);
    if (sample.textRu) setRuOpen((o) => new Set(o).add(id));
  };
  // So'z kursor turgan joyga qo'yiladi (oxiriga emas).
  const insertToken = (i: number, field: "text" | "textRu", token: string) => {
    const el = document.getElementById(`qr-${field}-${rows[i].id}`) as HTMLTextAreaElement | null;
    const value = rows[i][field] ?? "";
    const at = el?.selectionStart ?? value.length;
    patch(i, { [field]: value.slice(0, at) + token + value.slice(el?.selectionEnd ?? at) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + token.length, at + token.length);
    });
  };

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
          {unused.length ? (
            <div className="grid gap-1.5 rounded-lg bg-muted/40 p-2.5">
              <p className="text-xs font-medium text-muted-foreground">{t(`${K}.samples`)}</p>
              <div className="flex flex-wrap gap-1.5">
                {unused.map((sample) => (
                  <Button
                    key={sample.title}
                    size="sm"
                    variant="outline"
                    className="h-7 px-2.5 text-xs"
                    disabled={rows.length >= 50}
                    onClick={() => addSample(sample)}
                  >
                    <Plus className="size-3.5" />
                    {sample.title}
                  </Button>
                ))}
              </div>
            </div>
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
                id={`qr-text-${r.id}`}
                rows={2}
                value={r.text}
                maxLength={900}
                placeholder={t(`${K}.textPlaceholder`)}
                onChange={(e) => patch(i, { text: e.target.value })}
              />
              {ruOpen.has(r.id) ? (
                <Textarea
                  id={`qr-textRu-${r.id}`}
                  rows={2}
                  value={r.textRu ?? ""}
                  maxLength={900}
                  placeholder={t(`${K}.textRuPlaceholder`)}
                  onChange={(e) => patch(i, { textRu: e.target.value })}
                />
              ) : null}
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-muted-foreground">{t(`${K}.insert`)}</span>
                {QUICK_REPLY_TOKENS.map((token) => (
                  <button
                    key={token}
                    type="button"
                    className="rounded border border-border px-1.5 text-[11px] text-muted-foreground hover:bg-muted"
                    onClick={() => insertToken(i, "text", token)}
                  >
                    {token}
                  </button>
                ))}
                {!ruOpen.has(r.id) ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto h-6 px-2 text-xs"
                    onClick={() => setRuOpen((o) => new Set(o).add(r.id))}
                  >
                    <Languages className="size-3.5" />
                    {t(`${K}.addRu`)}
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
          {rows.length < 50 ? (
            <Button
              variant="outline"
              className="justify-self-start"
              onClick={() =>
                setRows((x) => [...x, { id: newId(), title: "", text: "" }])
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
