import { joinSentences } from '@/modules/text/join-text';
import { useState } from 'react';
import { Check, Loader2, Repeat, X } from 'lucide-react';
import { InfoCallout } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { Label } from '@/components/ui/label';
import { MoneyInput } from '@/components/ui/money-input';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';
import {
  useAcceptShift,
  useCancelShift,
  useCashShifts,
  useCountShift,
  useRejectShift,
  type CashShiftRow,
} from '@/modules/money';

const STATUS_VARIANT = {
  pending: 'warning',
  accepted: 'success',
  rejected: 'danger',
  cancelled: 'muted',
} as const;

function diffLabel(diff: number, ok: string) {
  if (Math.abs(diff) < 0.01) return ok;
  return `${diff > 0 ? '+' : '−'}${formatMoney(Math.abs(diff))}`;
}

/**
 * Smena topshirish (kassa-model.md, 6-qoida) — bitta qutida navbat bilan
 * ishlaydigan kassirlar uchun. KETAYOTGAN kassir pulni sanaydi, KELAYOTGANI
 * qabul qiladi; farq topshirgan kassirga yoziladi (kun oxirida kunni yopgan
 * odamga emas). Ixtiyoriy: korxonada bitta kassir bo'lsa karta umuman
 * chizilmaydi (`enabled`).
 *
 * Ichida amal tugmalari bor — shuning uchun `InfoCallout` emas, karta.
 */
export function ShiftHandoverCard({ placeId }: { placeId: string }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data } = useCashShifts(placeId);
  const accept = useAcceptShift();
  const cancel = useCancelShift();
  const [counting, setCounting] = useState(false);
  const [rejecting, setRejecting] = useState<CashShiftRow | null>(null);

  if (!data?.enabled) return null;
  const pending = data.rows.find((r) => r.status === 'pending') ?? null;
  // Tarix — faqat yakunlangan topshirishlar, oxirgi uchtasi (to'liq iz
  // kassa tarixida: farq qatori «Smena topshirishdagi farq» bo'lib turadi).
  const recent = data.rows.filter((r) => r.status === 'accepted').slice(0, 3);
  if (!pending && !data.canCount && !recent.length) return null;
  const busy = accept.isPending || cancel.isPending;

  return (
    <Card>
      <CardContent className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Repeat className="size-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{t('cashboxes.shift.title')}</p>
              <p className="text-sm text-muted-foreground">{t('cashboxes.shift.hint')}</p>
            </div>
          </div>
          {data.canCount && !pending ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setCounting(true)}>
              <Repeat className="size-3.5" />
              {t('cashboxes.shift.action')}
            </Button>
          ) : null}
        </div>

        {pending ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/40 px-4 py-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-medium">
                {t('cashboxes.shift.pendingLine', {
                  name: pending.countedByName ?? '—',
                  counted: formatMoney(Number(pending.counted)),
                })}
              </p>
              <p className="text-xs text-muted-foreground">
                {joinSentences([
                  formatDateTime(pending.countedAt),
                  t('cashboxes.shift.expected', { amount: formatMoney(Number(pending.expected)) }),
                  t('cashboxes.shift.diff', {
                    diff: diffLabel(Number(pending.difference), t('cashboxes.shift.diffOk')),
                  }),
                  pending.note,
                ])}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {pending.canAccept ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => setRejecting(pending)}
                  >
                    <X className="size-3.5" />
                    {t('cashboxes.reject')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => accept.mutate(pending.id)}
                  >
                    {accept.isPending ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Check className="size-3.5" />
                    )}
                    {t('cashboxes.shift.accept')}
                  </Button>
                </>
              ) : pending.canCancel ? (
                <>
                  <Badge variant="warning" className="whitespace-nowrap">
                    {t('cashboxes.shift.waiting')}
                  </Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => cancel.mutate(pending.id)}
                  >
                    {t('cashboxes.cancel')}
                  </Button>
                </>
              ) : (
                <Badge variant="warning" className="whitespace-nowrap">
                  {t('cashboxes.shift.waiting')}
                </Badge>
              )}
            </div>
          </div>
        ) : null}

        {recent.length ? (
          <ul className="divide-y divide-border/60 text-sm">
            {recent.map((r) => {
              const diff = Number(r.difference);
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="min-w-0">
                    {t('cashboxes.shift.doneLine', {
                      from: r.countedByName ?? '—',
                      to: r.resolvedByName ?? '—',
                    })}
                    <span className="block text-xs text-muted-foreground">
                      {[r.resolvedAt ? formatDateTime(r.resolvedAt) : null, r.note]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        'font-semibold tabular-nums',
                        diff < -0.005 && 'text-destructive',
                      )}
                    >
                      {diffLabel(diff, t('cashboxes.shift.diffOk'))}
                    </span>
                    <Badge variant={STATUS_VARIANT[r.status]} className="whitespace-nowrap">
                      {t(`cashboxes.shift.status.${r.status}`)}
                    </Badge>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}
      </CardContent>

      <CountDialog
        open={counting}
        onClose={() => setCounting(false)}
        placeId={placeId}
        expected={data.expected != null ? Number(data.expected) : null}
      />
      <RejectShiftDialog shift={rejecting} onClose={() => setRejecting(null)} />
    </Card>
  );
}

function CountDialog({
  open,
  onClose,
  placeId,
  expected,
}: {
  open: boolean;
  onClose: () => void;
  placeId: string;
  expected: number | null;
}) {
  const { t } = useTranslation();
  const count = useCountShift();
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const value = Number(counted);
  const has = counted.trim() !== '' && Number.isFinite(value);
  const diff = has && expected != null ? value - expected : null;
  // Farq bilan topshirishda sabab majburiy (server ham rad etadi).
  const noteMissing = diff != null && Math.abs(diff) >= 0.01 && note.trim().length < 2;
  const close = () => {
    setCounted('');
    setNote('');
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cashboxes.shift.dialogTitle')}</DialogTitle>
          <DialogDescription>{t('cashboxes.shift.dialogDesc')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label>{t('cashboxes.shift.countedLabel')}</Label>
              {expected != null ? (
                <span className="text-xs text-muted-foreground">
                  {t('cashboxes.shift.expected', { amount: formatMoney(expected) })}
                </span>
              ) : null}
            </div>
            <MoneyInput
              value={counted}
              onChange={setCounted}
              className="h-11 text-lg font-semibold tabular-nums"
            />
            {diff != null ? (
              <p
                className={cn(
                  'text-xs',
                  Math.abs(diff) < 0.01
                    ? 'text-muted-foreground'
                    : diff < 0
                      ? 'text-destructive'
                      : 'text-amber-700 dark:text-amber-400',
                )}
              >
                {t('cashboxes.shift.diff', { diff: diffLabel(diff, t('cashboxes.shift.diffOk')) })}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label>
              {t('cashboxes.shift.noteLabel')}
              {diff != null && Math.abs(diff) >= 0.01 ? (
                <span className="text-destructive"> *</span>
              ) : null}
            </Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('cashboxes.shift.notePlaceholder')}
            />
          </div>
          <InfoCallout tone="info">{t('cashboxes.shift.dialogHint')}</InfoCallout>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={count.isPending}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            disabled={!has || noteMissing || count.isPending}
            onClick={() =>
              count.mutate(
                { placeId, countedCash: value, note: note.trim() || undefined },
                { onSuccess: close },
              )
            }
          >
            {count.isPending && <Loader2 className="size-4 animate-spin" />}
            {t('cashboxes.shift.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejectShiftDialog({
  shift,
  onClose,
}: {
  shift: CashShiftRow | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const reject = useRejectShift();
  const [note, setNote] = useState('');
  const close = () => {
    setNote('');
    onClose();
  };
  return (
    <Dialog open={!!shift} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cashboxes.shift.rejectTitle')}</DialogTitle>
          <DialogDescription>{t('cashboxes.shift.rejectDesc')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('cashboxes.shift.rejectPlaceholder')}
            autoFocus
          />
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={reject.isPending}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={reject.isPending || note.trim().length < 2}
            onClick={() =>
              shift && reject.mutate({ id: shift.id, note: note.trim() }, { onSuccess: close })
            }
          >
            {reject.isPending && <Loader2 className="size-4 animate-spin" />}
            {t('cashboxes.reject')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
