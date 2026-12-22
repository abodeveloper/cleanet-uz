import { joinSentences } from '@/modules/text/join-text';
import { useState } from 'react';
import { BriefcaseBusiness, Loader2, LogOut, Pencil, RotateCcw, UserPlus } from 'lucide-react';
import { DateField } from '@/components/ui/date-field';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { InfoCallout, LoadingState } from '@/components/common';
import {
  firstEditableDay,
  durationText,
  gapBefore,
  isPeriodLocked,
  periodDuration,
  rehireBounds,
  terminateBounds,
  useEmployment,
  useRehire,
  useTerminateEmployment,
  useUpdateEmploymentPeriod,
  type EmploymentPeriodItem,
} from '@/modules/users';
import { todayIso } from '@/modules/payroll/open-period';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

export type EmploymentAction = 'terminate' | 'rehire';

/**
 * Xodimning ISH DAVRI — asosiy maosh faqat shu kunlar uchun hisoblanadi.
 *
 * «Bloklash» dan ALOHIDA: bloklash faqat kirishni yopadi, bu yerda esa
 * oylik chegarasi. Ilgari ikkalasi bitta tugmada edi va vaqtincha
 * bloklangan xodimning oyligi to'xtardi.
 *
 * Sana chegaralarini ekran faqat TAKLIF qiladi (`modules/users/employment.ts`),
 * qaror serverda: kesishma va muhrlangan oy tekshiruvi.
 */
export function EmploymentCard({
  workerId,
  canManage,
  action,
  onActionChange,
  className,
}: {
  workerId: string;
  /** O'zini bo'shatib bo'lmaydi — o'z sahifasida faqat ko'rish. */
  canManage: boolean;
  /** Tashqaridan (sahifa menyusidan) ochilgan oyna. */
  action: EmploymentAction | null;
  onActionChange: (action: EmploymentAction | null) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const { data: info, isLoading } = useEmployment(workerId);
  const [editing, setEditing] = useState<EmploymentPeriodItem | null>(null);

  if (isLoading || !info) return <LoadingState kind="data" />;

  const open = info.periods.find((p) => p.endedOn === null) ?? null;
  const today = todayIso();
  const durationLabel = (d: { months: number; days: number }) => {
    const { key, params } = durationText(d);
    return t(key, params);
  };

  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardHeader className="flex flex-col gap-3 space-y-0 pb-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <BriefcaseBusiness className="size-4" />
          </span>
          <div className="min-w-0">
            <CardTitle className="text-base sm:text-lg">{t('users.employment.title')}</CardTitle>
            <CardDescription className="mt-0.5">{t('users.employment.hint')}</CardDescription>
          </div>
        </div>
        {canManage ? (
          open ? (
            <Button
              variant="outline"
              size="sm"
              className="w-full shrink-0 sm:w-auto"
              onClick={() => onActionChange('terminate')}
            >
              <LogOut className="size-4" />
              {t('users.employment.terminate')}
            </Button>
          ) : (
            <Button
              size="sm"
              className="w-full shrink-0 sm:w-auto"
              onClick={() => onActionChange('rehire')}
            >
              <UserPlus className="size-4" />
              {t('users.employment.rehire')}
            </Button>
          )
        ) : null}
      </CardHeader>

      <CardContent className="space-y-4">
        {/* VAQT CHIZIG'I — yangisi tepada. Har davr: nuqta (hozirgisi
            yashil), sana oralig'i va DAVOMIYLIGI; davrlar orasida tanaffus
            («oylik hisoblanmagan»). Ilgari tepada «… dan ishlaydi» qatori
            birinchi yozuvni aynan takrorlar, ro'yxat esa qancha ishlagani
            va oradagi uzilishni aytmasdi. */}
        <ol className="relative">
          {info.periods.map((p, index) => {
            const locked = isPeriodLocked(p, info);
            const isOpen = p.endedOn === null;
            const isLastItem = index === info.periods.length - 1;
            const gap = gapBefore(info.periods, index);
            const meta = [
              p.endReason ? t('users.employment.reasonLine', { reason: p.endReason }) : null,
              p.endedByName ? t('users.employment.byLine', { name: p.endedByName }) : null,
            ].filter(Boolean);
            return (
              <li key={p.id} className="relative">
                <div className="relative pl-9">
                  {/* Nuqta QATOR o'rtasida — ilgari tepaga yopishib turar va
                      sana bilan bir chiziqda emasdi. */}
                  <span
                    aria-hidden
                    className={cn(
                      'absolute left-0 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full ring-4 ring-card',
                      isOpen
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    <span
                      className={cn(
                        'size-2 rounded-full',
                        isOpen ? 'bg-emerald-500' : 'bg-muted-foreground/60',
                      )}
                    />
                  </span>

                  {/* Har davr bir xil qator: ramka, bitta balandlik, amal
                      o'ng tomonda sana bilan BIR chiziqda. Ochiq davr faqat
                      rang bilan ajraladi. */}
                  <div
                    className={cn(
                      'flex min-h-12 items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 ring-1',
                      isOpen
                        ? 'bg-emerald-500/[0.06] ring-emerald-500/25'
                        : 'bg-muted/25 ring-border/60 dark:ring-white/10',
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="text-sm font-semibold tabular-nums text-foreground">
                          <span className="whitespace-nowrap">
                            {formatDateAbsolute(p.startedOn)}
                          </span>
                          <span className="mx-1.5 font-normal text-muted-foreground">→</span>
                          {p.endedOn ? (
                            <span className="whitespace-nowrap">
                              {formatDateAbsolute(p.endedOn)}
                            </span>
                          ) : (
                            <span className="font-medium text-emerald-700 dark:text-emerald-400">
                              {t('users.employment.now')}
                            </span>
                          )}
                        </p>
                        <span className="whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                          {durationLabel(periodDuration(p, today))}
                        </span>
                      </div>
                      {meta.length ? (
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                          {joinSentences(meta)}
                        </p>
                      ) : null}
                    </div>
                    {canManage && !locked ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 shrink-0 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => setEditing(p)}
                      >
                        <Pencil className="size-3.5" />
                        <span className="hidden sm:inline">{t('users.employment.editDates')}</span>
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Chiziq — keyingi (eskiroq) davrgacha; tanaffus bo'lsa uzuq
                    va yonida oradagi kunlar. */}
                {!isLastItem ? (
                  <div className="relative flex min-h-4 items-center pl-9">
                    <span
                      aria-hidden
                      className={cn(
                        'absolute left-[11px] -top-2 -bottom-2 w-px',
                        gap ? 'border-l border-dashed border-border' : 'bg-border',
                      )}
                    />
                    {gap ? (
                      <p className="py-2 text-xs text-muted-foreground">
                        {t('users.employment.gap', { days: gap })}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>

        {info.sealedThrough ? (
          <InfoCallout tone="primary">
            {t('users.employment.sealedHint', {
              date: formatDateAbsolute(info.sealedThrough),
            })}
          </InfoCallout>
        ) : null}
      </CardContent>

      <TerminateDialog
        workerId={workerId}
        open={action === 'terminate'}
        onOpenChange={(v) => onActionChange(v ? 'terminate' : null)}
        bounds={terminateBounds(info, today)}
        today={today}
      />
      <RehireDialog
        workerId={workerId}
        open={action === 'rehire'}
        onOpenChange={(v) => onActionChange(v ? 'rehire' : null)}
        min={rehireBounds(info).min}
        today={today}
      />
      <EditPeriodDialog
        workerId={workerId}
        period={editing}
        onClose={() => setEditing(null)}
        min={firstEditableDay(info)}
        today={today}
        isLast={editing?.id === info.periods[0]?.id}
      />
    </Card>
  );
}

function TerminateDialog({
  workerId,
  open,
  onOpenChange,
  bounds,
  today,
}: {
  workerId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bounds: { min?: string; max: string };
  today: string;
}) {
  const { t } = useTranslation();
  const terminate = useTerminateEmployment(workerId);
  const [endedOn, setEndedOn] = useState(today);
  const [reason, setReason] = useState('');

  const submit = async () => {
    await terminate.mutateAsync({ endedOn, reason: reason.trim() || undefined });
    setReason('');
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) setEndedOn(today);
        onOpenChange(v);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('users.employment.terminateTitle')}</DialogTitle>
          <DialogDescription>{t('users.employment.terminateDescription')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t('users.employment.endedOn')}</Label>
            <DateField
              min={bounds.min}
              max={bounds.max}
              value={endedOn}
              onChange={(next) => setEndedOn(next)}
            />
            <p className="text-xs text-muted-foreground">{t('users.employment.endedOnHint')}</p>
          </div>
          <div className="space-y-1.5">
            <Label>{t('users.employment.reason')}</Label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('users.employment.reasonPlaceholder')}
            />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            variant="destructive"
            disabled={!endedOn || terminate.isPending}
            onClick={() => void submit()}
          >
            {terminate.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            {t('users.employment.terminate')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RehireDialog({
  workerId,
  open,
  onOpenChange,
  min,
  today,
}: {
  workerId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  min?: string;
  today: string;
}) {
  const { t } = useTranslation();
  const rehire = useRehire(workerId);
  const [startedOn, setStartedOn] = useState(today);

  const submit = async () => {
    await rehire.mutateAsync({ startedOn });
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) setStartedOn(today);
        onOpenChange(v);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('users.employment.rehireTitle')}</DialogTitle>
          <DialogDescription>{t('users.employment.rehireDescription')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-1.5">
          <Label>{t('users.employment.startedOn')}</Label>
          <DateField
            min={min}
            value={startedOn}
            onChange={(next) => setStartedOn(next)}
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button disabled={!startedOn || rehire.isPending} onClick={() => void submit()}>
            {rehire.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            {t('users.employment.rehire')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Sanani TUZATISH — kiritishdagi xato. Oxirgi yopilgan davrda
 * «Bo'shatishni bekor qilish» ham bor: xato bosilgan bo'shatish.
 */
function EditPeriodDialog({
  workerId,
  period,
  onClose,
  min,
  today,
  isLast,
}: {
  workerId: string;
  period: EmploymentPeriodItem | null;
  onClose: () => void;
  min?: string;
  today: string;
  isLast: boolean;
}) {
  const { t } = useTranslation();
  const update = useUpdateEmploymentPeriod(workerId);
  const [startedOn, setStartedOn] = useState('');
  const [endedOn, setEndedOn] = useState('');
  const [openedFor, setOpenedFor] = useState<string | null>(null);

  // Oyna har ochilganda davrning o'z qiymatlari bilan boshlanadi.
  if (period && openedFor !== period.id) {
    setOpenedFor(period.id);
    setStartedOn(period.startedOn);
    setEndedOn(period.endedOn ?? '');
  }
  if (!period && openedFor !== null) setOpenedFor(null);

  const save = async (payload: { startedOn?: string; endedOn?: string | null }) => {
    if (!period) return;
    await update.mutateAsync({ periodId: period.id, ...payload });
    onClose();
  };

  return (
    <Dialog open={!!period} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('users.employment.editTitle')}</DialogTitle>
          <DialogDescription>{t('users.employment.editDescription')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t('users.employment.startedOn')}</Label>
            <DateField
              min={min}
              value={startedOn}
              onChange={(next) => setStartedOn(next)}
            />
          </div>
          {period?.endedOn ? (
            <div className="space-y-1.5">
              <Label>{t('users.employment.endedOn')}</Label>
              <DateField
                min={min}
                max={today}
                value={endedOn}
                onChange={(next) => setEndedOn(next)}
              />
            </div>
          ) : null}
        </DialogBody>
        <DialogFooter className="gap-2 sm:justify-between">
          {period?.endedOn && isLast ? (
            <Button
              variant="outline"
              disabled={update.isPending}
              onClick={() => void save({ endedOn: null })}
            >
              <RotateCcw className="size-4" />
              {t('users.employment.undoTerminate')}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              disabled={!startedOn || update.isPending}
              onClick={() =>
                void save({
                  startedOn: startedOn !== period?.startedOn ? startedOn : undefined,
                  endedOn:
                    period?.endedOn && endedOn && endedOn !== period.endedOn ? endedOn : undefined,
                })
              }
            >
              {update.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              {t('common.actions.save')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
