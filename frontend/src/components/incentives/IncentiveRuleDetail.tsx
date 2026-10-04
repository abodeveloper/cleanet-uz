import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarClock,
  History,
  ListChecks,
  Pause,
  Pencil,
  Play,
  Settings2,
  ChevronRight,
  type LucideIcon,
  Trash2,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ConfirmDialog,
  InfoCallout,
  PageHeader,
  SectionHeader,
} from '@/components/common';
import { useFormatDate } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  displayVersion,
  goalReachedCount,
  incentivePeriodRange,
  periodEstimate,
  rewardKindKey,
  tierLines,
  ruleState,
  upcomingKind,
  useArchiveIncentiveRule,
  useCancelIncentiveVersion,
  useDeleteIncentiveRule,
  useIncentiveProgress,
  unitOfMetric,
  useIncentiveT,
  type IncentiveProgress,
  type IncentiveRule,
  type IncentiveVersion,
} from '@/modules/incentives';
import { IncentiveProgressBar } from './IncentiveProgressBar';
import { IncentiveRuleDialog } from './IncentiveRuleDialog';
import { IncentiveToggleDialog } from './IncentiveToggleDialog';
import { IncentiveDaysList } from './IncentiveDaysList';
import { METRIC_ICON } from './incentive-icons';
import { StatTile } from './StatTile';
import { IncentiveRestoreDialog } from './IncentiveRestoreDialog';
import { IncentiveTierLadder } from './IncentiveTierLadder';
import { todayIso } from '@/modules/payroll/open-period';

export const RULE_STATE_VARIANT = {
  active: 'success',
  paused: 'warning',
  ending: 'warning',
  archived: 'muted',
  notStarted: 'info',
} as const;

/**
 * Rag'bat qoidasi — ISH JOYI (`/incentives/:id`). Chapda joriy davr va
 * natijalar (rahbar har kuni shunga qaraydi), o'ngda shartlar. Ilgari
 * hammasi «Sozlamalar» ning tor ustunida bitta uzun kartaga tiqilgan edi:
 * 4 ta qoida 5 800 px bo'lardi va har kartada «Tugmalar nima qiladi»
 * takrorlanardi — endi oqibatni tugma ochadigan oynaning o'zi aytadi.
 */
export function IncentiveRuleDetail({
  rule,
  canManage,
}: {
  rule: IncentiveRule;
  /** Faqat rahbar — kassir ko'radi, lekin o'zgartirmaydi. */
  canManage: boolean;
}) {
  const t = useIncentiveT(unitOfMetric(rule.metric));
  const { formatDateAbsolute } = useFormatDate();
  const archive = useArchiveIncentiveRule();
  const remove = useDeleteIncentiveRule();
  const cancelVersion = useCancelIncentiveVersion();
  const [editing, setEditing] = useState(false);
  const [toggle, setToggle] = useState<boolean | null>(null);
  const [confirm, setConfirm] = useState<'archive' | 'delete' | null>(null);
  const [cancelling, setCancelling] = useState<IncentiveVersion | null>(null);

  const state = ruleState(rule);
  const version = displayVersion(rule);
  const archivedRule = state === 'archived';
  // Arxivlangan, lekin joriy davri hali tugamagan — davr oxirigacha ishlaydi.
  const ending = state === 'ending';
  const notStarted = state === 'notStarted';
  const [restoring, setRestoring] = useState(false);
  // Arxivlansa qaysi kungacha ishlaydi — joriy davr oxiri (davr bo'linmaydi).
  const archiveEnd = incentivePeriodRange(todayIso(), rule.period).to;
  // Boshlanmagan qoidaning birinchi versiyasi — qoidaning O'ZI, «kelgusi
  // o'zgarish» emas.
  const upcoming = notStarted ? rule.upcoming.slice(1) : rule.upcoming;
  // Ishlab turgan qoidada bir vaqtda BITTA kelgusi o'zgarish — u turganda
  // tahrir/to'xtatish yo'q, avval bekor qilinadi (server ham rad etadi).
  const locked = !notStarted && upcoming.length > 0;
  const fixed = rule.rewardKind === 'fixed';

  // Amallar — o'ng ustundagi kartada, har biri OQIBATI bilan: tugmani
  // bosishdan OLDIN nima bo'lishi ko'rinsin. Sarlavhada 4 ta tugma qatorni
  // to'ldirib, izohsiz turardi.
  const actionRows: ActionRowProps[] = [];
  if (canManage && !archivedRule && !ending && !locked) {
    actionRows.push({
      icon: Pencil,
      label: t('incentives.actions.edit'),
      hint: t(notStarted ? 'incentives.actionsCard.editNotStarted' : 'incentives.actionsCard.edit'),
      onClick: () => setEditing(true),
    });
    if (!notStarted) {
      actionRows.push(
        state === 'paused'
          ? {
              icon: Play,
              label: t('incentives.actions.resume'),
              hint: t('incentives.actionsCard.resume'),
              onClick: () => setToggle(true),
            }
          : {
              icon: Pause,
              label: t('incentives.actions.pause'),
              hint: t('incentives.actionsCard.pause'),
              onClick: () => setToggle(false),
            },
      );
    }
  }
  if (canManage && ending) {
    actionRows.push({
      icon: Undo2,
      label: t('incentives.actions.undoArchive'),
      hint: t('incentives.actionsCard.undoArchive'),
      onClick: () => archive.mutate({ id: rule.id, archived: false }),
    });
  } else if (canManage && archivedRule) {
    actionRows.push({
      icon: ArchiveRestore,
      label: t('incentives.actions.restore'),
      hint: t('incentives.actionsCard.restore'),
      onClick: () => setRestoring(true),
    });
  } else if (canManage && rule.evaluatedDays > 0) {
    actionRows.push({
      icon: Archive,
      label: t('incentives.actions.archive'),
      hint: t(`incentives.actionsCard.archiveBy.${rule.period}`, {
        date: formatDateAbsolute(archiveEnd),
      }),
      onClick: () => setConfirm('archive'),
    });
  } else if (canManage) {
    actionRows.push({
      icon: Trash2,
      label: t('incentives.actions.delete'),
      hint: t('incentives.actionsCard.delete'),
      onClick: () => setConfirm('delete'),
      danger: true,
    });
  }

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" className="-ml-2 gap-1.5" asChild>
        <Link to="/incentives">
          <ArrowLeft className="size-3.5" />
          {t('incentives.page.back')}
        </Link>
      </Button>

      <PageHeader
        title={rule.name}
        icon={METRIC_ICON[rule.metric]}
        // Qolgan o'lchovlar «Shartlar» kartasida — bu yerda takrorlanmaydi.
        description={t(`incentives.metric.${rule.metric}`)}
        titleAdornment={
          <Badge variant={RULE_STATE_VARIANT[state]}>
            {ruleStateLabel(t, rule, formatDateAbsolute)}
          </Badge>
        }
      />

      {upcoming.length ? (
        <div className="space-y-2 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            <CalendarClock className="size-4 text-amber-600 dark:text-amber-400" />
            {t('incentives.upcoming.title')}
          </p>
          {upcoming.map((v, i) => {
            const prev = i === 0 ? rule.current : upcoming[i - 1]!;
            const kind = upcomingKind(prev, v);
            return (
              <div
                key={v.id}
                className="flex flex-col gap-2 rounded-lg bg-card px-3 py-2.5 ring-1 ring-border/50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold">
                    {t('incentives.upcoming.since', {
                      date: formatDateAbsolute(v.effectiveFrom),
                    })}
                    <span aria-hidden className="mx-2 text-muted-foreground/40">|</span>
                    <span className="font-normal text-muted-foreground">
                      {t(`incentives.upcoming.${kind}`)}
                    </span>
                  </p>
                  {kind !== 'paused' ? (
                    <p className="text-xs text-muted-foreground">
                      {tierLines(t, rule.scope, rule.rewardKind, v.tiers).join('; ')}
                      {rule.scope === 'team' ? (
                        <>
                          <span aria-hidden className="mx-1.5 text-muted-foreground/40">|</span>
                          {minimumLabel(t, v.minMeasure)}
                        </>
                      ) : null}
                    </p>
                  ) : null}
                </div>
                {canManage && !archivedRule ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full shrink-0 text-muted-foreground hover:text-destructive sm:w-auto"
                    onClick={() => setCancelling(v)}
                  >
                    <X className="size-3.5" />
                    {t('incentives.upcoming.cancel')}
                  </Button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {ending && rule.archiveEndsOn ? (
        <InfoCallout tone="warning">
          {t(`incentives.page.endingHint.${rule.period}`, {
            date: formatDateAbsolute(rule.archiveEndsOn),
          })}
        </InfoCallout>
      ) : null}

      {/* Katta ekranda: chapda joriy davr va natijalar, o'ngda shartlar va
          amallar. Telefonda tartib: joriy davr → shartlar/amallar →
          natijalar (uzun ro'yxat amallarni pastga surib yubormasin). */}
      {/* `auto_1fr`: o'ng ustun baland bo'lsa ortiqcha joy IKKINCHI qatorga
          ketadi — aks holda joriy davr bilan natijalar orasida bo'shliq qolardi. */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr]">
        {!archivedRule && !notStarted ? (
          <div className="min-w-0 lg:col-start-1">
            <RuleToday rule={rule} state={state} />
          </div>
        ) : null}

        <div className="min-w-0 space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {version ? (
            <Card className="@container">
              <SectionHeader icon={ListChecks} title={t('incentives.page.conditions')} />
              <CardContent>
                <div className="overflow-hidden rounded-xl border border-border/60 bg-muted/20 dark:border-white/10">
                  <SummaryRow label={t('incentives.summary.what')}>
                    {t(`incentives.metric.${rule.metric}`)}
                  </SummaryRow>
                  <SummaryRow label={t('incentives.summary.scope')}>
                    {t(`incentives.scope.${rule.scope}`)}
                  </SummaryRow>
                  <SummaryRow label={t('incentives.summary.period')}>
                    {t(`incentives.period.${rule.period}`)}
                    {rule.period !== 'day' ? (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {t(`incentives.periodHint.${rule.period}`)}
                      </span>
                    ) : null}
                  </SummaryRow>
                  <SummaryRow label={t('incentives.summary.reward')}>
                    {t(rewardKindKey(rule.scope, rule.rewardKind))}
                  </SummaryRow>
                  {/* Pog'onalar — ZINA, to'liq kenglikda: tor ustunda o'ngga
                      tekislangan chiplar ikkita alohida mukofotdek o'qilardi. */}
                  <div className="space-y-2 border-b border-border/50 px-4 py-3 dark:border-white/10">
                    <p className="text-sm text-muted-foreground">{t('incentives.summary.tiers')}</p>
                    <IncentiveTierLadder
                      tiers={version.tiers}
                      scope={rule.scope}
                      rewardKind={rule.rewardKind}
                      unit={unitOfMetric(rule.metric)}
                    />
                  </div>
                  {/* Usul formada tanlanmaydi (hammasi «bitta narxda») — qator faqat
                      eski versiyada boshqa usul qolgan bo'lsa. */}
                  {!fixed && (version.rewardMode ?? 'flat') !== 'flat' ? (
                    <SummaryRow label={t('incentives.summary.mode')}>
                      {t(`incentives.mode.${version.rewardMode ?? 'flat'}`)}
                    </SummaryRow>
                  ) : null}
                  {rule.scope === 'team' ? (
                    <SummaryRow label={t('incentives.summary.minimum')}>
                      {minimumLabel(t, version.minMeasure)}
                    </SummaryRow>
                  ) : null}
                  {notStarted ? (
                    <SummaryRow label={t('incentives.summary.starts')}>
                      {formatDateAbsolute(version.effectiveFrom)}
                    </SummaryRow>
                  ) : null}
                  {rule.current ? (
                    <SummaryRow label={t('incentives.summary.since')}>
                      <span className="block">
                        {rule.current.active
                          ? t('incentives.summary.sinceValue', {
                              date: formatDateAbsolute(rule.current.effectiveFrom),
                            })
                          : t('incentives.summary.pausedSince', {
                              date: formatDateAbsolute(rule.current.effectiveFrom),
                            })}
                      </span>
                      <span className="block text-xs font-normal text-muted-foreground">
                        {t('incentives.summary.created', {
                          date: formatDateAbsolute(rule.createdAt),
                        })}
                      </span>
                    </SummaryRow>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ) : null}

          {actionRows.length ? (
            <Card>
              <SectionHeader icon={Settings2} title={t('incentives.actionsCard.title')} />
              <CardContent>
                <div className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/60 dark:divide-white/10 dark:border-white/10">
                  {actionRows.map((row) => (
                    <ActionRow key={row.label} {...row} />
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}
          {canManage && locked && !archivedRule ? (
            <InfoCallout>{t('incentives.upcoming.lockHint')}</InfoCallout>
          ) : null}
        </div>

        <div className="min-w-0 lg:col-start-1">
          {notStarted && version ? (
            <InfoCallout>
              {t('incentives.page.notStartedHint', {
                date: formatDateAbsolute(version.effectiveFrom),
              })}
            </InfoCallout>
          ) : (
            <Card>
              <SectionHeader
                icon={History}
                title={t(`incentives.actions.resultsBy.${rule.period}`)}
              />
              <CardContent>
                <IncentiveDaysList
                  ruleId={rule.id}
                  unit={unitOfMetric(rule.metric)}
                  period={rule.period}
                  scope={rule.scope}
                  firstThreshold={version?.tiers[0]?.threshold}
                  canCancel={canManage}
                />
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {canManage ? (
        <>
          <IncentiveRuleDialog rule={rule} open={editing} onOpenChange={setEditing} />
          <IncentiveRestoreDialog rule={rule} open={restoring} onOpenChange={setRestoring} />
          <IncentiveToggleDialog
            rule={rule}
            active={toggle ?? false}
            open={toggle !== null}
            onOpenChange={(open) => !open && setToggle(null)}
          />
          <ConfirmDialog
            open={confirm !== null}
            onOpenChange={(open) => !open && setConfirm(null)}
            title={
              confirm === 'delete' ? t('incentives.delete.title') : t('incentives.archive.title')
            }
            description={
              confirm === 'delete'
                ? t('incentives.delete.description')
                : t(`incentives.archive.descriptionBy.${rule.period}`, {
                    date: formatDateAbsolute(archiveEnd),
                  })
            }
            confirmLabel={
              confirm === 'delete'
                ? t('incentives.actions.delete')
                : t('incentives.actions.archive')
            }
            isLoading={remove.isPending || archive.isPending}
            onConfirm={() => {
              const done = { onSuccess: () => setConfirm(null) };
              if (confirm === 'delete') remove.mutate(rule.id, done);
              else archive.mutate({ id: rule.id, archived: true }, done);
            }}
          />
          <ConfirmDialog
            open={!!cancelling}
            onOpenChange={(open) => !open && setCancelling(null)}
            title={t('incentives.upcoming.cancelTitle')}
            description={t('incentives.upcoming.cancelDescription')}
            confirmLabel={t('incentives.upcoming.cancel')}
            isLoading={cancelVersion.isPending}
            onConfirm={() => {
              if (!cancelling) return;
              cancelVersion.mutate(cancelling.id, { onSuccess: () => setCancelling(null) });
            }}
          />
        </>
      ) : null}
    </div>
  );
}

type Tfn = (key: string, params?: Record<string, string | number>) => string;

interface ActionRowProps {
  icon: LucideIcon;
  label: string;
  /** Bosilsa NIMA bo'ladi — bosishdan oldin ko'rinadi. */
  hint: string;
  onClick: () => void;
  danger?: boolean;
}

function ActionRow({ icon: Icon, label, hint, onClick, danger }: ActionRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-start gap-3 px-3.5 py-3 text-left transition-colors hover:bg-muted/40 dark:hover:bg-white/4"
    >
      <span
        className={cn(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
          danger ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary',
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block text-sm font-medium', danger && 'text-destructive')}>
          {label}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
          {hint}
        </span>
      </span>
      <ChevronRight className="mt-2 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

/** Holat belgisi matni: «Faol», «1 oktabr dan boshlanadi», «30 sentabr gacha». */
export function ruleStateLabel(
  t: Tfn,
  rule: IncentiveRule,
  formatDate: (value: string) => string,
): string {
  const state = ruleState(rule);
  const version = displayVersion(rule);
  if (state === 'notStarted' && version) {
    return t('incentives.status.notStarted', { date: formatDate(version.effectiveFrom) });
  }
  if (state === 'ending' && rule.archiveEndsOn) {
    return t('incentives.status.ending', { date: formatDate(rule.archiveEndsOn) });
  }
  return t(`incentives.status.${state}`);
}

/** «Yuvuvchilar — yuvilgan m² · Jamoa rejasi · Kunlik · Har m² uchun» */
export function ruleMeta(t: Tfn, rule: IncentiveRule): string {
  return [
    t(`incentives.metric.${rule.metric}`),
    t(`incentives.scope.${rule.scope}`),
    t(`incentives.period.${rule.period}`),
    t(rewardKindKey(rule.scope, rule.rewardKind)),
  ].join(' · ');
}

function SummaryRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border/50 px-4 py-3 last:border-b-0 dark:border-white/10">
      <span className="shrink-0 text-sm text-muted-foreground">{label}</span>
      <span className="text-right text-sm font-medium">{children}</span>
    </div>
  );
}

/**
 * Joriy davr — rahbarning uch savoliga UCH RAQAM bilan javob: hozir
 * qancha, keyingi pog'onagacha qancha (va nima beradi), xodimlarga
 * qancha yoziladi. Ilgari eng muhim pul raqami kichik yashil satrda,
 * formula bilan qavs ichida turardi, keyingi qadam esa umuman
 * aytilmasdi. Chiziq ostida — davr qachon tugashi (ulgurish mumkinmi?).
 */
function RuleToday({
  rule,
  state,
}: {
  rule: IncentiveRule;
  state: ReturnType<typeof ruleState>;
}) {
  const t = useIncentiveT(unitOfMetric(rule.metric));
  const { formatDateAbsolute } = useFormatDate();
  const { data } = useIncentiveProgress(state === 'active' || state === 'ending');
  const p = (data ?? []).find((x) => x.ruleId === rule.id);
  const team = rule.scope === 'team';
  const fixed = rule.rewardKind === 'fixed';

  const shell = (children: React.ReactNode) => (
    <Card>
      <SectionHeader icon={Activity} title={t(`incentives.today.titles.${rule.period}`)} />
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );

  if (state === 'paused') {
    return shell(<QuietPanel icon={Pause} text={t('incentives.today.paused')} />);
  }
  if (!p) return null;
  // Davr qachon tugaydi — bugun ham sanaladi (bugun ishlash mumkin).
  const today = todayIso();
  const dayNum = (k: string) =>
    Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10))) / 86_400_000;
  const daysLeft = dayNum(p.periodTo) - dayNum(today) + 1;
  const endsLine =
    daysLeft <= 1
      ? t('incentives.today.endsToday')
      : t('incentives.today.endsIn', { date: formatDateAbsolute(p.periodTo), count: daysLeft });
  // Hali hech kim ishlamagan davr — alohida «natija yo'q» xabari EMAS,
  // odatiy ko'rinish nollar bilan: rahbar bo'sh kunda ham rejani va unga
  // qancha qolganini ko'radi, sahifa esa har doim bir xil tuzilishda.
  const noWork = !p.contributors;
  const workers = noWork ? (
    <QuietPanel icon={Users} text={t('incentives.today.noWorkers')} />
  ) : null;

  const unit = t(`incentives.unit.${p.unit}`);
  const payout = periodEstimate(p);

  const payTile = (
    <StatTile
      label={t('incentives.today.statPay')}
      value={payout > 0 ? `≈ ${formatNumber(payout)} ${t('incentives.progress.currency')}` : '0'}
      sub={
        payout > 0 && team && p.reached
          ? t('incentives.today.statPaySub', { threshold: formatNumber(p.reached.threshold) })
          : t('incentives.today.statPayNone')
      }
      tone={payout > 0 ? 'good' : 'muted'}
    />
  );

  if (!team) {
    // Shaxsiy reja — umumiy chiziq yo'q: har xodim o'z natijasi bilan.
    const goal = goalReachedCount(p);
    return shell(
      <>
        <div className="grid gap-2.5 sm:grid-cols-3">
          <StatTile
            label={t('incentives.today.statWorking')}
            value={String(goal.count)}
            sub={t('incentives.today.statWorkingSub')}
          />
          <StatTile
            label={t('incentives.today.statReached')}
            value={`${goal.reached} / ${goal.count}`}
            sub={t('incentives.today.statReachedSub', {
              threshold: formatNumber(p.tiers[0]?.threshold ?? 0),
            })}
            tone={goal.reached > 0 ? 'good' : 'muted'}
          />
          {payTile}
        </div>
        <p className="text-xs text-muted-foreground">{endsLine}</p>
        {workers ?? <WorkerRows progress={p} team={false} />}
      </>,
    );
  }

  // Keyingi pog'ona — nima qilish kerak va nima beradi.
  const nextTile = p.next ? (
    <StatTile
      label={t(p.reached ? 'incentives.today.statNext' : 'incentives.today.statFirst')}
      value={`${formatNumber(p.remaining)} ${unit}`}
      sub={t(fixed ? 'incentives.today.statNextSubPool' : 'incentives.today.statNextSubUnit', {
        reward: formatNumber(p.next.reward),
      })}
    />
  ) : (
    <StatTile
      label={t('incentives.today.statTop')}
      value={t('incentives.today.statTopValue')}
      sub={t('incentives.today.statTopSub')}
      tone="good"
    />
  );

  return shell(
    <>
      <div className="grid gap-2.5 sm:grid-cols-3">
        <StatTile
          label={t('incentives.today.statNow')}
          value={`${formatNumber(p.teamTotal)} ${unit}`}
          sub={
            noWork
              ? t('incentives.today.statNowSubNone')
              : t('incentives.today.statNowSub', { count: p.contributors })
          }
          tone={noWork ? 'muted' : 'default'}
        />
        {nextTile}
        {payTile}
      </div>
      <div className="space-y-1.5">
        <IncentiveProgressBar progress={p} />
        <p className="pt-3 text-xs text-muted-foreground">{endsLine}</p>
      </div>
      {workers ?? <WorkerRows progress={p} team />}
    </>,
  );
}


/** Sokin holat bloki (to'xtatilgan, hali ish yo'q) — ikonka va bitta gap. */
function QuietPanel({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-dashed border-border/70 px-4 py-4 dark:border-white/10">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground dark:bg-white/5">
        <Icon className="size-4" />
      </span>
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

/**
 * Xodimlar kesimi — kim qancha qildi va nega shuncha oladi. Jamoaning
 * umumiy summasida har qatorda ULUSH (%) — summa qayerdan kelgani shundan
 * ko'rinadi; ilgari hammada bir xil «800 m² pog'onasi» belgisi turardi.
 */
function WorkerRows({ progress: p, team }: { progress: IncentiveProgress; team: boolean }) {
  const t = useIncentiveT(p.unit);
  if (!p.workers?.length) return null;
  const pool = team && p.rewardKind === 'fixed';
  const qualifiedTotal = (p.workers ?? [])
    .filter((w) => w.eligible && w.meets)
    .reduce((sum, w) => sum + w.measure, 0);
  return (
    <div className="overflow-hidden rounded-lg border border-border/60 bg-card dark:border-white/10">
      {p.workers.map((w, i) => (
        // Ustunlar TEKIS: ism | natija | ulush / holat | taxminiy summa.
        <div
          key={w.workerId}
          className={cn(
            'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-3 py-2.5 text-sm sm:grid-cols-[minmax(0,1fr)_6.5rem_10rem_7.5rem]',
            i > 0 && 'border-t border-border/40',
          )}
        >
          <span className="min-w-0 truncate font-medium">{w.name ?? '—'}</span>
          <span className="text-right tabular-nums text-muted-foreground">
            {formatNumber(w.measure)} {t(`incentives.unit.${p.unit}`)}
          </span>
          <span>
            {!w.eligible ? (
              <Badge variant="muted">{t('incentives.today.notEligible')}</Badge>
            ) : pool && w.meets && qualifiedTotal > 0 ? (
              <span className="text-xs tabular-nums text-muted-foreground">
                {t('incentives.today.share', {
                  value: formatNumber(Math.round((w.measure / qualifiedTotal) * 1000) / 10),
                })}
              </span>
            ) : w.tier != null ? (
              <Badge variant="success">
                {t('incentives.today.tier', { threshold: formatNumber(w.tier) })}
              </Badge>
            ) : w.meets ? (
              <Badge variant="success">
                {t('incentives.today.meets', { min: formatNumber(p.minimum) })}
              </Badge>
            ) : !team ? null : (
              <Badge variant="warning">
                {t('incentives.today.need', {
                  value: formatNumber(Math.max(0, Math.round((p.minimum - w.measure) * 100) / 100)),
                })}
              </Badge>
            )}
          </span>
          <span className="text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {w.estimate > 0 ? t('incentives.today.estimate', { amount: formatNumber(w.estimate) }) : null}
          </span>
        </div>
      ))}
    </div>
  );
}

/** «30 m² — hamma pog'onada» yoki «Yo'q — yuvgan har kim oladi». */
function minimumLabel(t: Tfn, value: number): string {
  return value > 0
    ? t('incentives.summary.minimumValue', { value: formatNumber(value) })
    : t('incentives.summary.minimumNone');
}
