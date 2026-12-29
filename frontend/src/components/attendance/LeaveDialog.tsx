import { useState } from 'react';
import { useFormatDate, useTranslation } from '@/i18n';
import { ChoiceRow, ConfirmDialog } from '@/components/common';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { appToast } from '@/lib/app-toast';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  ATTENDANCE_LEAVE_KINDS,
  leaveResult,
  useCancelLeave,
  useLeavePreview,
  useSaveLeave,
  type AttendanceLeave,
  type AttendanceLeaveKind,
} from '@/modules/attendance';

/**
 * Ta'til yozish va o'zgartirish. Haq OLDINDAN tanlanmaydi va usiz saqlanmaydi:
 * rahbar har safar o'zi hal qiladi (owner 2026-12-30). Natija (necha kun,
 * qancha pul, qachon chiqadi) serverdan keladi va saqlashdan oldin aytiladi.
 */
export function LeaveDialog({
  userId,
  fullName,
  leave,
  onClose,
}: {
  userId: string;
  fullName: string;
  /** Berilsa — o'zgartirish. */
  leave?: AttendanceLeave;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const [kind, setKind] = useState<AttendanceLeaveKind | null>(leave?.kind ?? null);
  const [from, setFrom] = useState(leave?.from ?? '');
  const [to, setTo] = useState(leave?.to ?? '');
  const [paid, setPaid] = useState<boolean | null>(leave?.paid ?? null);
  const [note, setNote] = useState(leave?.note ?? '');
  const [cancelling, setCancelling] = useState(false);
  const save = useSaveLeave();
  const cancel = useCancelLeave();

  const rangeOk = Boolean(from && to && from <= to);
  const preview = useLeavePreview(
    rangeOk ? { userId, from, to, leaveId: leave?.id } : null,
  );
  const data = rangeOk ? preview.data : undefined;
  const asksPay = !data || data.basis !== 'none';
  const ready =
    kind !== null && rangeOk && Boolean(data) && (!asksPay || paid !== null) && !save.isPending;
  const result = data
    ? leaveResult(data, asksPay ? paid : null, leave ? leave.paid : null)
    : null;

  const submit = () => {
    if (!kind) return;
    save.mutate(
      {
        id: leave?.id,
        userId,
        kind,
        from,
        to,
        paid: asksPay ? paid : null,
        note: note.trim() || null,
      },
      {
        onSuccess: () => {
          appToast.success('attendance.leave.savedToast');
          onClose();
        },
        onError: (err) => appToast.fromError(err),
      },
    );
  };

  const basis = data?.basis === 'worked' ? 'worked' : 'every';
  const label = 'text-xs font-medium text-muted-foreground';

  return (
    <>
      <Dialog open={!cancelling} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t(leave ? 'attendance.leave.editTitle' : 'attendance.leave.add')}
            </DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <p className="text-sm font-semibold">{fullName}</p>

            <div className="space-y-1.5">
              <p className={label}>{t('attendance.leave.kindLabel')}</p>
              <div className="grid grid-cols-3 gap-2" role="radiogroup">
                {ATTENDANCE_LEAVE_KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={kind === k}
                    onClick={() => setKind(k)}
                    className={cn(
                      'min-h-10 rounded-xl px-1.5 py-1.5 text-sm leading-tight font-medium transition outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                      kind === k
                        ? 'bg-primary/10 font-semibold ring-1 ring-primary/40'
                        : 'bg-muted/40 hover:bg-muted/70',
                    )}
                  >
                    {t(`attendance.leave.kind.${k}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0 space-y-1.5">
                <p className={label}>{t('attendance.leave.from')}</p>
                <DateField
                  required
                  // Telefonda ikki ustun tor: to'liq sana kesilib qolmasin.
                  className="gap-1.5 px-2 text-sm sm:px-3"
                  value={from}
                  aria-label={t('attendance.leave.from')}
                  onChange={(v) => {
                    setFrom(v);
                    // Bir kunlik ta'til — eng ko'p uchraydigani; oxirgi kun
                    // birinchisidan oldin ham qolib ketmasin.
                    if (!to || to < v) setTo(v);
                  }}
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <p className={label}>{t('attendance.leave.to')}</p>
                <DateField
                  required
                  // Telefonda ikki ustun tor: to'liq sana kesilib qolmasin.
                  className="gap-1.5 px-2 text-sm sm:px-3"
                  value={to}
                  min={from || undefined}
                  aria-label={t('attendance.leave.to')}
                  onChange={setTo}
                />
              </div>
            </div>

            {asksPay && (
              <div className="space-y-1.5">
                <p className={label}>{t('attendance.leave.payLabel')}</p>
                <div className="space-y-2" role="radiogroup">
                  <ChoiceRow
                    checked={paid === true}
                    title={t('attendance.leave.paid')}
                    hint={t(`attendance.leave.payHint.${basis}.paid`)}
                    onSelect={() => setPaid(true)}
                  />
                  <ChoiceRow
                    checked={paid === false}
                    title={t('attendance.leave.unpaid')}
                    hint={t(`attendance.leave.payHint.${basis}.unpaid`)}
                    onSelect={() => setPaid(false)}
                  />
                </div>
              </div>
            )}

            <label className="block space-y-1.5">
              <span className={label}>{t('attendance.leave.note')}</span>
              <Input
                value={note}
                maxLength={300}
                placeholder={t('attendance.leave.notePlaceholder')}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>

            {preview.isError && rangeOk && (
              <p className="text-sm text-destructive">{t('attendance.leave.previewError')}</p>
            )}
            {data && result && (
              <div
                className={cn(
                  'space-y-1 rounded-xl px-3.5 py-3 text-sm',
                  result.tone === 'warn'
                    ? 'bg-amber-100 dark:bg-amber-400/12'
                    : 'bg-muted/50',
                )}
              >
                <p className="font-semibold">{t(result.title.key, result.title.params)}</p>
                {result.lines.map((line) => (
                  <p key={line.key} className="text-foreground/80">
                    {t(line.key, {
                      ...line.params,
                      ...(line.amount != null ? { amount: formatMoney(line.amount) } : {}),
                    })}
                  </p>
                ))}
                {data.returnsOn && (
                  <p className="text-foreground/80">
                    {t('attendance.leave.returns', {
                      date: formatDateAbsolute(`${data.returnsOn}T12:00:00+05:00`),
                    })}
                  </p>
                )}
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            {leave ? (
              <Button
                type="button"
                variant="outline"
                className="text-destructive"
                onClick={() => setCancelling(true)}
              >
                {t('attendance.leave.cancel')}
              </Button>
            ) : (
              <Button type="button" variant="outline" onClick={onClose}>
                {t('common.actions.cancel')}
              </Button>
            )}
            <Button type="button" disabled={!ready} onClick={submit}>
              {t('common.actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {leave && (
        <ConfirmDialog
          open={cancelling}
          onOpenChange={(open) => !open && setCancelling(false)}
          title={t('attendance.leave.cancelTitle')}
          description={t(
            leave.paid === false
              ? 'attendance.leave.cancelTextUnpaid'
              : 'attendance.leave.cancelText',
          )}
          confirmLabel={t('attendance.leave.cancel')}
          dismissLabel={t('attendance.leave.keep')}
          isLoading={cancel.isPending}
          onConfirm={() =>
            cancel.mutate(leave.id, {
              onSuccess: () => {
                appToast.success('attendance.leave.cancelledToast');
                onClose();
              },
              onError: (err) => appToast.fromError(err),
            })
          }
        />
      )}
    </>
  );
}
