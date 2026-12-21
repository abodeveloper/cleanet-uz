import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ChartColumn,
  HandCoins,
  Wallet,
  Coins,
  TrendingUp,
  Gift,
  TriangleAlert,
  Info,
  type LucideIcon,
} from 'lucide-react';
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
import { cn, formatMoney } from '@/lib/utils';
import { formatNumber } from '@/lib/number-format';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  useMyPayBreakdown,
  useWorkerPayBreakdown,
  rewashApplicableForRole,
  type WorkerPayBreakdownApi,
} from '@/modules/payroll';
import { PenaltyPeriodGroups } from '@/components/payroll/PenaltyPeriodGroups';
import { InfoCallout, LoadingState } from '@/components/common';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fromIso: string;
  toIso: string;
  /** Admin/kassir: boshqa xodim. `selfMode` da shart emas. */
  workerId?: string;
  workerName?: string;
  /** Xodim o‘z hisobi — `/payroll/me/breakdown` */
  selfMode?: boolean;
  /** Allaqachon xodim hisobida bo‘lsa — havolani yashirish */
  hideAccountLink?: boolean;
  /**
   * false — yopish oldidan: faqat hali hisobga olinmagan haq (jadval bilan bir xil).
   * true (default) — davrdagi to‘liq haq (yopilganidan keyin tafsilot uchun).
   */
  includePaid?: boolean;
};

function IconLine({
  icon: Icon,
  label,
  value,
  hint,
  below,
  tone = 'neutral',
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  /** Qator ostidagi qo'shimcha blok — masalan baza bo'laklari. */
  below?: ReactNode;
  tone?: 'plus' | 'minus' | 'total' | 'neutral';
}) {
  const box =
    tone === 'plus'
      ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-400'
      : tone === 'minus'
        ? 'bg-red-100 text-red-600 dark:bg-red-400/12 dark:text-red-400'
        : tone === 'total'
          ? 'bg-primary/15 text-primary'
          : 'bg-muted text-muted-foreground';
  const valueClass =
    tone === 'plus'
      ? 'text-emerald-600'
      : tone === 'minus'
        ? 'text-red-600'
        : tone === 'total'
          ? 'font-semibold text-foreground'
          : 'text-foreground';

  return (
    <div className="flex items-start gap-3 py-2.5">
      <div
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg',
          box,
        )}
      >
        <Icon className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className={cn('shrink-0 text-sm tabular-nums', valueClass)}>
            {value}
          </p>
        </div>
        {hint ? (
          <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground/80">
            {hint}
          </p>
        ) : null}
        {below}
      </div>
    </div>
  );
}

function AccrualBody({
  data,
  unpaidOnly,
}: {
  data: WorkerPayBreakdownApi;
  unpaidOnly?: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  // Lavozim nomi: yuvuvchi/qadoqlovchi — «Tsex xodimi».
  const { positions: roles } = useLabels();
  const c = data.composition;
  const b = data.base;
  const showRewash = rewashApplicableForRole(data.role, data.rewashApplicable);
  const hasRewashAmount = showRewash && Number(c.rewashPenalty) > 0;
  const penaltyLines = hasRewashAmount ? (data.penaltyLines ?? []) : [];

  const baseHint =
    b.wageType === 'daily' || b.wageType === 'daily_fixed'
      ? t(b.wageType === 'daily_fixed' ? 'payBreakdown.baseDailyFixedHint' : 'payBreakdown.baseDailyHint', {
          rate: formatMoney(b.dailyRate),
          days: b.workDays,
        })
      : t('payBreakdown.baseMonthlyHint', {
          monthly: formatMoney(b.baseMonthly),
          periodDays: b.periodDays,
          daysInMonth: b.daysInMonth,
        });

  // Tarif davr o'rtasida o'zgargan bo'lsa baza bo'laklarga bo'linadi.
  const segments = data.baseSegments ?? [];

  const modeLabel = data.rewashPenaltyMode
    ? t(`payrollSettings.rewashModes.${data.rewashPenaltyMode}`)
    : '—';

  return (
    <div className="space-y-4">
      <div className="flex gap-2.5 rounded-xl border border-border/50 bg-muted/25 px-3 py-2.5">
        <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t('payBreakdown.modelIntro')}
        </p>
      </div>

      {unpaidOnly ? (
        <InfoCallout tone="warning">
          {t('payBreakdown.unpaidOnlyNote')}
        </InfoCallout>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">{t('payBreakdown.accrualTitle')}</p>
        <span className="shrink-0 whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
          {roles[data.role] ?? data.role}
        </span>
      </div>

      <div className="divide-y divide-border/50 rounded-xl border border-border/60 px-3">
        <IconLine
          icon={Coins}
          label={t('payBreakdown.base')}
          value={formatMoney(c.baseAmount)}
          hint={segments.length > 1 ? undefined : baseHint}
          /* Bo'lak BITTA bo'lsa eski qisqa izoh yetadi. Bir nechta bo'lsa
             u yolg'on bo'lardi — «150 000 × 9 kun» deb yozilar, aslida
             kunlarning bir qismi boshqa tarifda edi. */
          below={
            segments.length > 1 ? (
              <ul className="mt-1 space-y-0.5">
                {segments.map((seg) => (
                  <li
                    key={`${seg.from}-${seg.to}`}
                    className="flex items-baseline justify-between gap-2 text-[11px] text-muted-foreground"
                  >
                    <span className="min-w-0 truncate">
                      {t('payBreakdown.baseSegment', {
                        from: formatDateAbsolute(seg.from),
                        to: formatDateAbsolute(seg.to),
                        rate: formatNumber(seg.rate),
                        days: String(seg.days),
                      })}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatMoney(seg.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : undefined
          }
        />
        <IconLine
          icon={TrendingUp}
          label={t('payBreakdown.variable')}
          value={formatMoney(c.variableAmount)}
          tone={Number(c.variableAmount) > 0 ? 'plus' : 'neutral'}
          hint={t('payBreakdown.variableHint')}
        />
        {Number(c.payrollBonus) > 0 ? (
          <IconLine
            icon={Gift}
            label={t('payBreakdown.payrollBonus')}
            value={`+ ${formatMoney(c.payrollBonus)}`}
            tone="plus"
            hint={t('payBreakdown.payrollBonusHint')}
          />
        ) : null}
        {/* Faqat SUMMASI bor bo'lsa — ya'ni eski, jarima ish haqidan
            ushlangan davrlarda. Yangi davrlarda jarima hisobdan
            ayiriladi va bu oynaga kirmaydi; qatorni baribir chizsak
            «Bu davrda jarima yo'q» deb YOLG'ON yozardi — xodim o'sha
            oyda jarima olgan bo'lsa ham. */}
        {hasRewashAmount ? (
          <IconLine
            icon={TriangleAlert}
            label={t('payBreakdown.rewashPenalty')}
            value={`− ${formatMoney(c.rewashPenalty)}`}
            tone="minus"
            hint={t('payBreakdown.rewashPenaltyHint', {
              mode: modeLabel,
              amount: formatMoney(data.rewashPenaltyFixed ?? 0),
              count: data.rewashCount ?? '0',
            })}
          />
        ) : null}
        <IconLine
          icon={Wallet}
          label={t('payBreakdown.earned')}
          value={formatMoney(c.earned)}
          tone="total"
          hint={t('payBreakdown.earnedHint')}
        />
      </div>

      {penaltyLines.length > 0 ? (
        <PenaltyPeriodGroups lines={penaltyLines} variant="list" />
      ) : null}
    </div>
  );
}

/** Faqat modal — davrda hisoblangan ish haqi (yopish tarkibi). */
export function WorkerPayBreakdownDialog({
  open,
  onOpenChange,
  workerId = '',
  workerName = '',
  fromIso,
  toIso,
  selfMode = false,
  hideAccountLink = false,
  includePaid = true,
}: Props) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const enabled = open && !!fromIso && !!toIso;

  const adminQ = useWorkerPayBreakdown(
    workerId,
    fromIso,
    toIso,
    enabled && !selfMode && !!workerId,
    includePaid,
  );
  const selfQ = useMyPayBreakdown(fromIso, toIso, enabled && selfMode);

  const { data, isLoading, isError } = selfMode ? selfQ : adminQ;
  const title =
    workerName || data?.workerName || t('payBreakdown.title');

  // Davr chegarasi — «Ertaga» emas, aniq sana (`PayrollPage` bilan bir xil).
  const periodLabel =
    fromIso && toIso
      ? `${formatDateAbsolute(fromIso)} — ${formatDateAbsolute(toIso)}`
      : '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {periodLabel
              ? `${t('payBreakdown.accrualTitle')} · ${periodLabel}`
              : t('payBreakdown.accrualTitle')}
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          {isLoading ? (
            <LoadingState bare />
          ) : isError || !data ? (
            <p className="py-6 text-sm text-destructive">
              {t('common.error.generic')}
            </p>
          ) : (
            <AccrualBody data={data} unpaidOnly={!includePaid} />
          )}
        </DialogBody>

        {!selfMode && workerId ? (
          <DialogFooter className="gap-2 sm:justify-start">
            {/* Bu havola KPI hisobotini ochadi. Ilgari u sidebar
                menyusining nomi bilan («Xodimlar») atalar va tugma
                «xodimlar ro'yxatiga o'tish» deb o'qilardi. Xodim
                sahifasidagi AYNAN shu havola «Ish statistikasi» deyiladi
                — nom bir xil bo'lsin. */}
            <Button variant="outline" asChild>
              <Link
                to={`/users/${workerId}?tab=results&from=${fromIso.slice(0, 10)}&to=${toIso.slice(0, 10)}`}
              >
                <ChartColumn className="size-4" />
                {t('payBreakdown.openWorkStats')}
              </Link>
            </Button>
            {!hideAccountLink ? (
              <Button variant="outline" asChild>
                <Link to={`/users/${workerId}?tab=account`}>
                  <HandCoins className="size-4" />
                  {t('payBreakdown.openAccount')}
                </Link>
              </Button>
            ) : null}
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
