import { useCallback, useState } from 'react';
import { ArrowRight, CalendarClock, Hourglass, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { useInDialog } from '@/components/ui/dialog';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  describeRateDiffParts,
  visibleRateDiffs,
  rateChangeToast,
  useCancelRateChange,
  useRateChanges,
  type RateChangeOutcome,
  type RateChangeRow,
  type RateChangeSource,
} from '@/modules/payroll';

/** Bitta kartada ko'rinadigan qatorlar — qolgani «yana N ta». */
const VISIBLE_LINES = 4;

/**
 * Hali kuchga KIRMAGAN tarif o'zgarishlari — tahrir joyining tepasida.
 *
 * Rejalashtirilgan o'zgarishdan keyin formada ESKI qiymat turadi (u hali
 * amalda). Bu ro'yxat bo'lmasa rahbar «saqlanmadi-ku» deb qayta kiritardi;
 * shu yerda yangi qiymat, sanasi va kimga ta'sir qilishi ko'rinadi va
 * kerak bo'lsa bekor qilinadi.
 *
 * Qiymat «eski → YANGI» bo'lib ustunda turadi: bitta satrga yozilgan
 * gapda ko'z qaysi raqam eski, qaysi yangi ekanini qidirardi.
 */
export function PendingRateChanges({
  workerId,
  sources,
  canCancel = true,
  className,
}: {
  /** Faqat shu xodimning shaxsiy tarif o'zgarishlari. */
  workerId?: string;
  /** Qaysi manbalar ko'rsatilsin (berilmasa — hammasi). */
  sources?: RateChangeSource[];
  canCancel?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const { data } = useRateChanges(workerId);
  const cancel = useCancelRateChange();
  const inDialog = useInDialog();
  const [confirm, setConfirm] = useState<RateChangeRow | null>(null);

  const rows = (data ?? []).filter(
    (r) => !sources || sources.includes(r.source),
  );
  if (!rows.length) return null;

  const fmt = (n: number) => formatNumber(n);

  const confirmDialog = (
    <ConfirmDialog
      open={!!confirm}
      onOpenChange={(open) => !open && setConfirm(null)}
      title={t('rateChange.pending.cancelTitle')}
      description={t('rateChange.pending.cancelDescription')}
      confirmLabel={t('rateChange.pending.cancel')}
      isLoading={cancel.isPending}
      onConfirm={() => {
        if (!confirm) return;
        cancel.mutate(confirm.id, { onSettled: () => setConfirm(null) });
      }}
    />
  );

  // Dialogda — IXCHAM, sariq («kutilmoqda») blok. Sahifadagi katta oq
  // karta (sarlavha + izoh + ichki karta) oyna ichida qo'shni so'nik
  // panellardan rangi bilan ajralib, joyning yarmini egallardi. Oyna BITTA
  // xodimniki — ism va «1 ta xodimga ta'sir qiladi» takror, chiqmaydi.
  if (inDialog) {
    return (
      <div
        className={cn(
          'rounded-xl border border-amber-200/80 bg-amber-50/70 dark:border-amber-500/25 dark:bg-amber-500/8',
          className,
        )}
      >
        <div className="flex items-center gap-2 px-3.5 pt-3 text-sm font-medium text-amber-800 dark:text-amber-200">
          <Hourglass className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">{t('rateChange.pending.title')}</span>
        </div>
        <div className="divide-y divide-amber-200/70 px-3.5 dark:divide-amber-500/20">
          {rows.map((row) => {
            const diffs = visibleRateDiffs(row.changes);
            return (
              <div key={row.id} className="flex items-start gap-3 py-2.5">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs font-medium text-amber-800/80 dark:text-amber-200/80">
                    {t('rateChange.pending.since', {
                      date: formatDateAbsolute(row.effectiveAt),
                    })}
                    {row.createdByName ? (
                      <span className="font-normal"> · {row.createdByName}</span>
                    ) : null}
                  </p>
                  {diffs.map((diff) => {
                    const parts = describeRateDiffParts(diff, t, fmt);
                    return (
                      <p key={diff.key} className="text-sm leading-snug">
                        <span className="font-medium">{parts.label}</span>
                        {parts.sub ? (
                          <span className="text-muted-foreground"> · {parts.sub}</span>
                        ) : null}
                        {parts.to != null ? (
                          <span className="tabular-nums text-muted-foreground">
                            {' '}
                            {parts.from} → <span className="font-semibold text-foreground">{parts.to}</span>
                          </span>
                        ) : null}
                      </p>
                    );
                  })}
                </div>
                {canCancel ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 shrink-0 px-2 text-xs text-muted-foreground hover:text-destructive"
                    onClick={() => setConfirm(row)}
                  >
                    <X className="size-3.5" />
                    {t('rateChange.pending.cancel')}
                  </Button>
                ) : null}
              </div>
            );
          })}
        </div>
        {confirmDialog}
      </div>
    );
  }

  return (
    // `@container`: sozlamalar sahifasida ham, xodim tarifi dialogida ham —
    // qatorlar kartaning o'z kengligiga qarab yig'iladi.
    <Card className={cn('@container', className)}>
      <SectionHeader
        icon={Hourglass}
        title={t('rateChange.pending.title')}
        description={t('rateChange.pending.description')}
        action={
          <span className="rounded-full bg-amber-500/12 px-2.5 py-1 text-xs font-semibold tabular-nums text-amber-700 dark:text-amber-300">
            {t('rateChange.pending.count', { count: rows.length })}
          </span>
        }
      />
      <CardContent className="space-y-3">
        {rows.map((row) => {
          const diffs = visibleRateDiffs(row.changes);
          const shown = diffs.slice(0, VISIBLE_LINES);
          const more = diffs.length - shown.length;
          return (
            <div
              key={row.id}
              className="overflow-hidden rounded-xl border border-border/60 bg-muted/20 dark:border-white/10"
            >
              <div className="flex flex-col gap-3 border-b border-border/50 px-4 py-3.5 @md:flex-row @md:items-start @md:justify-between @md:gap-4 dark:border-white/10">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <CalendarClock className="size-4" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-medium leading-snug tracking-tight">
                      {t('rateChange.pending.since', {
                        date: formatDateAbsolute(row.effectiveAt),
                      })}
                      {row.workerName ? (
                        <>
                          <Sep className="mx-2" />
                          <span className="text-muted-foreground">{row.workerName}</span>
                        </>
                      ) : null}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-relaxed text-muted-foreground">
                      <Users className="size-3.5" />
                      <span>
                        {t('rateChange.pending.affected', {
                          count: row.affectedCount,
                        })}
                      </span>
                      {row.createdByName ? (
                        <>
                          <Sep />
                          <span>{row.createdByName}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>
                {canCancel ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full shrink-0 text-muted-foreground hover:border-destructive/40 hover:text-destructive @md:w-auto"
                    onClick={() => setConfirm(row)}
                  >
                    <X className="size-3.5" />
                    {t('rateChange.pending.cancel')}
                  </Button>
                ) : null}
              </div>

              <div className="divide-y divide-border/50 dark:divide-white/10">
                {shown.map((diff) => {
                  const parts = describeRateDiffParts(diff, t, fmt);
                  return (
                    <div
                      key={diff.key}
                      className="flex flex-col gap-1.5 px-4 py-3 @md:flex-row @md:items-center @md:justify-between @md:gap-4"
                    >
                      <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm leading-snug">
                        <span className="wrap-break-word font-medium">
                          {parts.label}
                        </span>
                        {parts.sub ? (
                          <>
                            <Sep />
                            <span className="text-muted-foreground">
                              {parts.sub}
                            </span>
                          </>
                        ) : null}
                      </span>
                      {parts.to != null ? (
                        <span className="flex shrink-0 flex-wrap items-center gap-2 text-sm tabular-nums">
                          <span className="text-muted-foreground line-through decoration-muted-foreground/50">
                            {parts.from}
                          </span>
                          <ArrowRight className="size-3.5 text-muted-foreground" />
                          <span className="rounded-md bg-primary/10 px-2 py-0.5 font-semibold text-primary">
                            {parts.to}
                          </span>
                        </span>
                      ) : null}
                    </div>
                  );
                })}
                {more > 0 ? (
                  <p className="px-4 py-2.5 text-xs text-muted-foreground">
                    {t('rateChange.pending.more', { count: more })}
                  </p>
                ) : null}
              </div>
            </div>
          );
        })}
      </CardContent>

      {confirmDialog}
    </Card>
  );
}

/** Ajratgich «|» — so'nik, hisob sahifasidagi bilan bir xil. */
function Sep({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`select-none text-muted-foreground/40 ${className ?? ''}`}
    >
      |
    </span>
  );
}

/**
 * Saqlashdan keyingi xabar: «Yangi tarif 24-sentabrdan kuchga kiradi ·
 * 5 ta xodimga xabar yuborildi». Umumiy «Saqlandi» o'rniga — aks holda
 * rahbar formada eski qiymatni ko'rib, saqlanmadi deb o'ylardi.
 */
export function useRateChangeToast() {
  const { formatDateAbsolute } = useFormatDate();
  return useCallback(
    (outcome: RateChangeOutcome | null | undefined): boolean => {
      const toast = rateChangeToast(outcome);
      if (!toast) return false;
      appToast.success(toast.key, {
        count: toast.count,
        date: toast.at ? formatDateAbsolute(toast.at) : '',
      });
      return true;
    },
    [formatDateAbsolute],
  );
}
