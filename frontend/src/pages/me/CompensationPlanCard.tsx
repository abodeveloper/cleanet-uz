import {
  Briefcase,
  CalendarClock,
  CalendarDays,
  Coins,
  Headphones,
  Info,
  Percent,
  Tags,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { CompensationPlan } from '@/modules/payroll';
import { formatMoney, formatNumber, cn } from '@/lib/utils';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  compensationPlanWorkItems,
  currentRateSince,
  currentRateState,
  describeRateChanges,
  resolvePayStructure,
  upcomingRateChange,
  type BaseRateHistoryRow,
  type PlanWorkItem,
  type PlanWorkKind,
} from '@/modules/payroll';
import { todayIso } from '@/modules/payroll/open-period';
import { PayStructureBadge } from '@/components/payroll/PayStructureBadge';
import { BaseRateHistoryBlock } from '@/components/payroll/BaseRateHistoryBlock';

const WORK_ICONS: Record<PlanWorkKind, LucideIcon> = {
  percent: Percent,
  fixed: Coins,
  service: Tags,
  info: Info,
};

function WorkHighlightTiles({ items }: { items: PlanWorkItem[] }) {
  const highlighted = items.filter((i) => i.highlight);
  if (highlighted.length === 0) return null;

  return (
    <div
      className={cn(
        'grid gap-2',
        highlighted.length === 1
          ? 'grid-cols-1'
          : 'grid-cols-1 min-[360px]:grid-cols-2',
      )}
    >
      {highlighted.map((item) => {
        const h = item.highlight!;
        return (
          <div
            key={`${item.kind}-${h.caption}`}
            className="rounded-xl bg-background/80 px-3 py-3 ring-1 ring-border/60 dark:bg-background/40"
          >
            <p className="text-[11px] font-medium text-muted-foreground">
              {h.caption}
            </p>
            <p className="mt-1 flex items-baseline gap-0.5 tabular-nums tracking-tight">
              <span className="text-2xl font-semibold text-foreground">
                {h.value}
              </span>
              {h.unit ? (
                <span className="text-sm font-semibold text-primary">
                  {h.unit}
                </span>
              ) : null}
            </p>
            {h.note ? (
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {h.note}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function WorkItemList({ items }: { items: PlanWorkItem[] }) {
  const plain = items.filter((i) => !i.highlight);
  if (plain.length === 0) return null;

  return (
    <ul className="space-y-2">
      {plain.map((item) => {
        const ItemIcon = WORK_ICONS[item.kind];
        return (
          <li
            key={`${item.kind}-${item.text}`}
            className="flex items-start gap-2.5 text-sm leading-snug"
          >
            <span
              className={cn(
                'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md',
                item.kind === 'percent' &&
                  'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
                item.kind === 'fixed' &&
                  'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400',
                item.kind === 'service' && 'bg-primary/10 text-primary',
                item.kind === 'info' && 'bg-muted text-muted-foreground',
              )}
            >
              <ItemIcon className="size-3.5" />
            </span>
            <span className="min-w-0 flex-1 wrap-break-word pt-0.5">
              {item.text}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Ish haqim — to‘liq kenglikdagi tarif kartasi (barcha rollar). */
export function CompensationPlanCard({
  plan,
  roleLabel,
  title,
  hint,
  actions,
  className,
  baseRates,
}: {
  plan: CompensationPlan | null | undefined;
  roleLabel?: string;
  /** Admin sahifasida «Ish haqi rejasi» deb yozish uchun. */
  title?: string;
  hint?: string;
  actions?: ReactNode;
  className?: string;
  /**
   * Asosiy tarif TARIXI — «nimadan nimaga va qachondan».
   *
   * Berilmasa blok umuman chizilmaydi (masalan ruxsati yo'q ekranda).
   * Ilgari bu ma'lumot faqat tahrir oynasining ichida bor edi va maosh
   * turi o'zgarganini ham, yangi tarif qaysi kundan ishlashini ham
   * kartadan bilib bo'lmasdi.
   */
  baseRates?: BaseRateHistoryRow[] | null;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const { serviceUnits } = useLabels();

  if (!plan) {
    return (
      <Card className={cn('overflow-hidden', className)}>
        <CardContent className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-semibold">
                {title ?? t('myPay.planTitle')}
              </p>
              <p className="text-xs text-muted-foreground">
                {hint ?? t('myReports.planAskAdmin')}
              </p>
            </div>
            {actions ? (
              <div className="w-full shrink-0 sm:w-auto">{actions}</div>
            ) : null}
          </div>
        </CardContent>
      </Card>
    );
  }

  const r = plan.resolved;
  /** Yagona manba — resolve; ustundagi qiymat zaxira. */
  const workRatesOn =
    (r.workRatesEnabled ?? plan.workRatesEnabled) !== false;
  const workItems = compensationPlanWorkItems(plan, t);
  const rates = workRatesOn ? (plan.serviceRates ?? []) : [];
  const role = plan.workerRole;
  const inherits = plan.inheritRates !== false;

  const workOnly = r.wageType === 'none';
  const baseOnly = !workOnly && !workRatesOn;
  const payStructure = resolvePayStructure({
    wageType: r.wageType,
    workRatesEnabled: workRatesOn,
  });
  // Amaldagi tarif QAYSI KUNDAN, va kelajakda boshlanadigani bormi.
  // Ikkinchisi muhim: rahbar oldindan kelishilgan oshirishni kiritib
  // qo'yishi mumkin va u kartada «amaldagi» bo'lib ko'rinsa, xodim bugun
  // ko'proq oladi deb o'ylardi.
  const todayKey = todayIso();
  const rateChanges = describeRateChanges(baseRates);
  const activeSince = currentRateSince(baseRates, todayKey);
  const upcoming = upcomingRateChange(rateChanges, todayKey);
  // BUGUNGI holat rejadan emas, TARIXDAN. Reja «24-sentabrdan kunlik»
  // deb saqlangan zahoti qator `daily` bo'ladi, 23-sentabrda esa hisob
  // hali oylik bo'yicha ketadi — karta «Kunlik 100 000» deb yolg'on
  // sarlavha ko'rsatardi.
  const activeState = upcoming
    ? currentRateState(baseRates, todayKey)
    : null;

  // Sarlavhada BUGUN amal qilayotgani turadi (kelajakdagi o'zgarish
  // bo'lsa — eskisi), yangisini esa banner aytadi.
  const shownWage = activeState?.wageType ?? r.wageType;
  const shownAmount =
    activeState?.amount ??
    (r.wageType === 'daily' ? r.dailyRate : r.baseMonthly);
  const baseLabel = workOnly
    ? t('myPay.planBaseNone')
    : shownWage === 'daily'
      ? t('myPay.planBaseDaily')
      : t('myPay.planBaseMonthly');
  const baseValue =
    workOnly || shownAmount <= 0 ? null : formatMoney(shownAmount);
  const baseSuffix =
    shownWage === 'daily' ? t('myPay.planPerDay') : t('myPay.planPerMonth');
  const baseDisplay = workOnly
    ? t('myPay.planBaseNoneValue')
    : (baseValue ?? '—');

  const WorkIcon =
    role === 'driver'
      ? Truck
      : role === 'operator'
        ? Headphones
        : Tags;

  // Izoh xodimning HAQIQIY shartini aytadi, rolning umumiy imkoniyatini
  // emas: asosiy maoshi yo'q haydovchiga «asosiy maosh + foiz» deyish
  // yolg'on edi (foydalanuvchi shuni ko'rsatgan).
  const sexRole =
    role === 'washer' || role === 'packager' || role === 'on_site_washer';
  const roleHintKey = baseOnly
    ? role === 'cashier'
      ? 'compensationPlan.roleHintCashier'
      : role === 'company_admin'
        ? 'compensationPlan.roleHintAdmin'
        : 'compensationPlan.roleHintBaseOnly'
    : role === 'cashier'
      ? 'compensationPlan.roleHintCashier'
      : role === 'company_admin'
        ? 'compensationPlan.roleHintAdmin'
        : role === 'manager'
          ? workOnly
            ? 'compensationPlan.roleHintManagerWorkOnly'
            : 'compensationPlan.roleHintManager'
          : role === 'driver'
            ? workOnly
              ? 'compensationPlan.roleHintDriverWorkOnly'
              : 'compensationPlan.roleHintDriver'
            : role === 'operator'
              ? workOnly
                ? 'compensationPlan.roleHintOperatorWorkOnly'
                : 'compensationPlan.roleHintOperator'
              : sexRole
                ? workOnly
                  ? 'compensationPlan.roleHintUnitWorkOnly'
                  : 'compensationPlan.roleHintUnit'
                : null;

  const showCompletedNote =
    workRatesOn &&
    (role === 'operator' ||
      role === 'driver' ||
      role === 'washer' ||
      role === 'packager' ||
      role === 'on_site_washer' ||
      role === 'manager');


  const infoNotes = [
    roleHintKey ? t(roleHintKey) : null,
    !workOnly && shownWage === 'daily'
      ? t('compensationPlan.dailyBaseNote')
      : null,
    showCompletedNote ? t('payBreakdown.completedOnlyNote') : null,
    actions ? t('compensationPlan.bonusHint') : null,
  ].filter((n): n is string => Boolean(n));

  return (
    <Card className={cn('min-w-0 overflow-hidden', className)}>
      <CardContent className="space-y-5 p-3.5 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-semibold tracking-tight">
                {title ?? t('myPay.planTitle')}
              </p>
              {roleLabel ? (
                <Badge
                  variant="muted"
                  className="rounded-md px-1.5 py-0 text-[10px] font-normal"
                >
                  {roleLabel}
                </Badge>
              ) : null}
              <PayStructureBadge
                structure={payStructure}
                size="sm"
                className="max-w-full"
              />
            </div>
            {hint ? (
              <p className="text-xs text-muted-foreground">{hint}</p>
            ) : null}
          </div>
          {actions ? (
            <div className="w-full shrink-0 sm:w-auto">{actions}</div>
          ) : null}
        </div>

        <div
          className={cn(
            'grid gap-3',
            baseOnly ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2',
          )}
        >
          {/* Asosiy maosh */}
          <div
            className={cn(
              'flex flex-col justify-between rounded-2xl px-4 py-4',
              workOnly
                ? 'bg-muted/40 ring-1 ring-border/50'
                : 'bg-sky-50/80 ring-1 ring-sky-200/70 dark:bg-sky-950/30 dark:ring-sky-800/40',
            )}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-xl',
                  workOnly
                    ? 'bg-background text-muted-foreground ring-1 ring-border/60'
                    : 'bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300',
                )}
              >
                {workOnly ? (
                  <Briefcase className="size-4" strokeWidth={1.75} />
                ) : shownWage === 'daily' ? (
                  <CalendarDays className="size-4" strokeWidth={1.75} />
                ) : (
                  <Coins className="size-4" strokeWidth={1.75} />
                )}
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {baseLabel}
              </p>
            </div>

            <div className="mt-4 min-w-0">
              <p
                className={cn(
                  'wrap-break-word leading-snug tracking-tight',
                  workOnly
                    ? 'text-base font-semibold text-foreground'
                    : 'text-xl font-semibold tabular-nums text-foreground sm:text-2xl',
                )}
              >
                {baseDisplay}
                {!workOnly && baseValue ? (
                  <span className="ml-1.5 text-sm font-normal text-muted-foreground">
                    {baseSuffix}
                  </span>
                ) : null}
              </p>
              {/* QAYSI KUNDAN — summa yolg'iz turganda «bu qachondan
                  beri shunaqa?» degan savol javobsiz qolardi. */}
              {!workOnly && baseValue && activeSince ? (
                <p className="mt-1.5 text-xs font-medium text-primary">
                  {t('compensationPlan.history.since', {
                    date: formatDateAbsolute(activeSince),
                  })}
                </p>
              ) : null}
              {workOnly ? (
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {t('myReports.planWorkOnly')}
                </p>
              ) : baseOnly ? (
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {t('myReports.planBaseOnly')}
                </p>
              ) : !baseValue ? (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {t('myReports.planNoBase')}
                </p>
              ) : null}
            </div>
          </div>

          {/* Ish bo‘yicha — faqat ish tariflari yoqilganda */}
          {!baseOnly ? (
            <div className="flex flex-col rounded-2xl bg-primary/10 px-4 py-4 ring-1 ring-primary/15">
              <div className="mb-3 flex items-center gap-2.5">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <WorkIcon className="size-4" strokeWidth={1.75} />
                </div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('myPay.planWorkTitle')}
                </p>
              </div>

              {workItems.length > 0 ? (
                <div className="space-y-3">
                  <WorkHighlightTiles items={workItems} />
                  <WorkItemList items={workItems} />
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">—</p>
              )}
            </div>
          ) : null}
        </div>

        {infoNotes.length > 0 ? (
          <div className="space-y-2 rounded-xl bg-muted/35 px-3.5 py-3 ring-1 ring-border/40">
            {infoNotes.map((note) => (
              <p
                key={note}
                className="flex gap-2.5 text-[11px] leading-relaxed text-muted-foreground"
              >
                <Info className="mt-0.5 size-3.5 shrink-0 opacity-70" />
                <span>{note}</span>
              </p>
            ))}
          </div>
        ) : null}

        {/* KELAJAKDAGI o'zgarish — hali boshlanmagan («keyingi oydan»).
            Tarix bloki ichida ham bor, lekin yopiq turadi: bu esa hozir
            amaldagi summaning yonida turishi kerak, aks holda rahbar
            kiritib qo'ygan oshirish e'tibordan chetda qolardi. */}
        {upcoming ? (
          <div className="flex gap-2.5 rounded-xl bg-amber-500/10 px-3.5 py-3 text-xs leading-relaxed text-amber-900 ring-1 ring-amber-500/25 dark:text-amber-100">
            <CalendarClock className="mt-0.5 size-3.5 shrink-0 opacity-80" />
            <span className="min-w-0">
              {t('compensationPlan.history.upcoming', {
                date: formatDateAbsolute(upcoming.effectiveFrom),
                rate:
                  upcoming.to.wageType === 'none'
                    ? t('compensationPlan.history.workOnly')
                    : `${
                        upcoming.to.wageType === 'daily'
                          ? t('compensationPlan.history.daily')
                          : t('compensationPlan.history.monthly')
                      } ${formatMoney(upcoming.to.amount)}`,
              })}
            </span>
          </div>
        ) : null}

        <BaseRateHistoryBlock rows={baseRates} />

        {rates.length > 0 ? (
          <div className="space-y-2.5 rounded-2xl bg-muted/25 px-3.5 py-3.5 ring-1 ring-border/40">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Tags className="size-3.5" strokeWidth={1.75} />
                </span>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('myPay.serviceRatesTitle')}
                </p>
              </div>
              <span className="rounded-md bg-background/70 px-1.5 py-0.5 text-[11px] tabular-nums text-muted-foreground ring-1 ring-border/50">
                {t('myPay.serviceRatesCount', { count: rates.length })}
              </span>
            </div>
            <ul className="divide-y divide-border/40">
              {rates.map((row) => {
                const unit = serviceUnits[row.unitType] ?? row.unitType;
                const differs =
                  !inherits &&
                  row.companyRate != null &&
                  row.companyRate > 0 &&
                  Math.abs(row.rate - row.companyRate) > 0.001;
                const packDiffers =
                  !inherits &&
                  row.companyPackRate != null &&
                  row.companyPackRate > 0 &&
                  row.packRate != null &&
                  Math.abs(row.packRate - row.companyPackRate) > 0.001;
                const showPack =
                  row.packRate != null || row.companyPackRate != null;
                return (
                  <li
                    key={row.serviceId}
                    className="flex flex-col gap-1.5 py-2.5 first:pt-1 last:pb-0.5 min-[400px]:flex-row min-[400px]:items-center min-[400px]:justify-between min-[400px]:gap-3"
                  >
                    <div className="min-w-0">
                      <p className="wrap-break-word text-sm font-medium text-foreground">
                        {row.serviceName}
                      </p>
                      {differs ? (
                        <p className="text-[11px] text-muted-foreground">
                          {t('compensationPlan.companyRateHint', {
                            rate: formatNumber(row.companyRate!),
                            unit,
                          })}
                        </p>
                      ) : null}
                    </div>
                    <div className="min-w-0 tabular-nums min-[400px]:shrink-0 min-[400px]:text-right">
                      <p className="text-sm font-semibold tracking-tight">
                        {formatMoney(row.rate)}
                        <span className="text-xs font-medium text-primary">
                          {' '}
                          / {unit}
                        </span>
                      </p>
                      {showPack ? (
                        <p className="text-[11px] text-muted-foreground">
                          {t('compensationPlan.sidePack')}:{' '}
                          <span className="font-medium text-foreground">
                            {formatMoney(row.packRate ?? 0)}
                          </span>
                          <span className="font-medium text-primary">
                            {' '}
                            / {unit}
                          </span>
                          {packDiffers ? (
                            <span className="ml-1 opacity-70">
                              (
                              {t('compensationPlan.companyRateHint', {
                                rate: formatNumber(row.companyPackRate!),
                                unit,
                              })}
                              )
                            </span>
                          ) : null}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
