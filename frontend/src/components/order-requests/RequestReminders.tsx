import { useState } from 'react';
import { BellRing, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useFormatDate, useTranslation } from '@/i18n';
import {
  useAddOrderRequestReminder,
  useCancelOrderRequestReminder,
  useOrderRequestReminders,
} from '@/modules/order-requests';
import { useAuthStore } from '@/stores/auth-store';
import { CallbackPicker } from './request-parts';
import { FactCard } from './RequestLeadFacts';

const K = 'orderRequests.inbox.reminders';

/**
 * Murojaatdagi ESLATMALAR — kichik vazifalar («ertaga 10:00 da rasm
 * yuborish»). Xabar vaqti kelganda qo'ygan odamga keladi va bosilsa shu
 * murojaat ochiladi; ro'yxatni murojaat bilan ishlaydigan hamma ko'radi.
 * Qayta qo'ng'iroq vaqti EMAS — u natija oynasidagi «Keyinroq» (holat va
 * «Vaqti keldi» ko'rinishi shundan).
 */
export function RequestReminders({ requestId, canWork }: { requestId: string; canWork: boolean }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const me = useAuthStore((s) => s.user);
  const { data: reminders } = useOrderRequestReminders(requestId);
  const cancel = useCancelOrderRequestReminder();
  const [open, setOpen] = useState(false);
  const list = reminders ?? [];

  return (
    <FactCard
      title={t(`${K}.title`)}
      icon={BellRing}
      action={
        canWork ? (
          <Button
            size="sm"
            variant="ghost"
            className="-my-1 h-7 px-2 text-xs text-primary hover:text-primary"
            onClick={() => setOpen(true)}
          >
            <Plus className="size-3.5" />
            {t(`${K}.add`)}
          </Button>
        ) : null
      }
    >
      {list.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t(`${K}.empty`)}</p>
      ) : (
        <ul className="space-y-1">
          {list.map((r) => (
            <li key={r.id} className="flex items-start gap-2 rounded-md bg-muted/50 px-2 py-1.5 text-xs">
              <BellRing className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block break-words font-medium">{r.text}</span>
                <span className="text-muted-foreground">
                  {formatDateTime(r.dueAt)} · {r.author.fullName}
                </span>
              </span>
              {canWork && (r.author.id === me?.id || me?.role === 'company_admin') ? (
                <button
                  type="button"
                  aria-label={t(`${K}.remove`)}
                  className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() =>
                    cancel
                      .mutateAsync({ id: requestId, reminderId: r.id })
                      .catch((err) => toast.error(err instanceof Error ? err.message : String(err)))
                  }
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {open ? <AddReminderDialog requestId={requestId} onClose={() => setOpen(false)} /> : null}
    </FactCard>
  );
}

function AddReminderDialog({ requestId, onClose }: { requestId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const add = useAddOrderRequestReminder();
  const [text, setText] = useState('');
  const [when, setWhen] = useState<Date | null>(null);

  const submit = async () => {
    if (!text.trim() || !when) return;
    try {
      await add.mutateAsync({ id: requestId, text: text.trim(), dueAt: when.toISOString() });
      toast.success(t(`${K}.saved`));
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <Dialog open onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t(`${K}.dialogTitle`)}</DialogTitle>
          <DialogDescription>{t(`${K}.dialogHint`)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-3">
          <Input
            autoFocus
            value={text}
            maxLength={300}
            onChange={(e) => setText(e.target.value)}
            placeholder={t(`${K}.placeholder`)}
          />
          <CallbackPicker value={when} onChange={setWhen} label={t(`${K}.when`)} />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('orderRequests.inbox.quick.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={!text.trim() || !when || add.isPending}>
            {t(`${K}.save`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
