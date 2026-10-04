import { useState } from 'react';
import {
  CalendarDays,
  CalendarRange,
  Coins,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  User,
  UserCheck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { InfoCallout } from '@/components/common';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { formatNumber, normalizeNumberInputValue } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  DEFAULT_RATE_EFFECTIVE,
  rateEffectiveValue,
  type RateEffectiveState,
} from '@/modules/payroll';
import {
  displayVersion,
  tierOrderIssue,
  incentiveSlotKey,
  snapPeriodStart,
  unitOfMetric,
  useCreateIncentiveRule,
  useIncentiveRules,
  useUpdateIncentiveRule,
  type IncentiveMetric,
  type IncentivePeriod,
  type IncentiveRewardKind,
  type IncentiveRule,
  type IncentiveScope,
  type IncentiveTier,
  canCorrectToday,
  rewardKindKey,
} from '@/modules/incentives';
import { METRIC_ICON } from './incentive-icons';
import { IncentivePeriodStartPicker } from './IncentivePeriodStartPicker';
import { RateEffectivePicker } from '@/components/payroll/RateEffectivePicker';
import { addDaysIso, todayIso } from '@/modules/payroll/open-period';
import {
  incentiveEffectiveCopy,
} from './incentive-copy';

type TierDraft = { threshold: string; reward: string };

/** Jamoa rejasida shaxsiy minimum — backend `DEFAULT_MIN_MEASURE` bilan bir xil. */
const DEFAULT_MIN_MEASURE = 30;


const METRICS = Object.keys(METRIC_ICON) as IncentiveMetric[];
const SCOPES: IncentiveScope[] = ['team', 'individual'];
const PERIODS: IncentivePeriod[] = ['day', 'week', 'month'];

/** Faol qoidasi yo'q birinchi o'rin (nima → kimniki → davr tartibida). */
function firstFreeSlot(rules: IncentiveRule[]) {
  const taken = new Set(rules.filter((r) => !r.archivedAt).map(incentiveSlotKey));
  for (const metric of METRICS)
    for (const scope of SCOPES)
      for (const period of PERIODS)
        if (!taken.has(incentiveSlotKey({ metric, scope, period })))
          return { metric, scope, period };
  return null;
}

const toDraft = (tiers: IncentiveTier[]): TierDraft[] =>
  tiers.length
    ? tiers.map((t) => ({
        threshold: normalizeNumberInputValue(t.threshold),
        reward: normalizeNumberInputValue(t.reward),
      }))
    : [{ threshold: '', reward: '' }];

const fromDraft = (rows: TierDraft[]): IncentiveTier[] =>
  rows
    .map((r) => ({ threshold: Number(r.threshold) || 0, reward: Number(r.reward) || 0 }))
    .filter((r) => r.threshold > 0 && r.reward > 0);

/**
 * Rag'bat qoidasini yaratish / o'zgartirish.
 *
 * Qoida besh o'lchov bilan belgilanadi (zamonaviy bonus tizimlari:
 * Yandex Eda maqsadlari, Uber Quest, savdo bonuslari): NIMA sanaladi
 * (rol shundan chiqadi), KIMNIKI (jamoa rejasi / shaxsiy maqsad), DAVR
 * (kun / hafta / oy) va NIMA beriladi (birlik uchun / qat'iy summa). Ular
 * faqat yaratishda tanlanadi — keyin o'zgarmaydi: boshqa o'lchov boshqa
 * qoida. Bir «o'rinda» (nima × kimniki × davr) bitta faol qoida — band
 * o'rin formada oldindan ko'rinadi (server ham rad etadi).
 *
 * Nomi darhol o'zgaradi (pulga tegmaydi). Pog'ona va minimum — tanlangan
 * DAVR boshidan: haftalik qoida dushanbadan, oylik — 1-sanadan.
 */
export function IncentiveRuleDialog({
  rule,
  open,
  onOpenChange,
}: {
  /** `null` — yangi qoida. */
  rule: IncentiveRule | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const create = useCreateIncentiveRule();
  const update = useUpdateIncentiveRule();
  const { data: allRules } = useIncentiveRules(open && !rule);
  const [name, setName] = useState('');
  const [metric, setMetric] = useState<IncentiveMetric>('washed_area');
  const [scope, setScope] = useState<IncentiveScope>('team');
  const [period, setPeriod] = useState<IncentivePeriod>('day');
  const [rewardKind, setRewardKind] = useState<IncentiveRewardKind>('per_unit');
  const [tiers, setTiers] = useState<TierDraft[]>(toDraft([]));
  const [minDraft, setMinDraft] = useState(String(DEFAULT_MIN_MEASURE));
  // Hisoblash usuli YO'Q — hammasi «bitta narxda» (yetilgan pog'ona narxi
  // butun hajmga). «Pog'ona-pog'ona» va «faqat oshgani» foydalanuvchini
  // ikki marta chalkashtirgan; eski versiyalar migratsiya bilan `flat` ga
  // o'tkazilgan va server boshqa usulni yozmaydi (1792270000000).
  const [effective, setEffective] = useState<RateEffectiveState>(
    DEFAULT_RATE_EFFECTIVE,
  );

  const base = rule ? displayVersion(rule) : null;
  // Boshlanmagan qoida — tahrir qoidaning O'ZINI (shu jumladan boshlanish
  // kunini) o'zgartiradi, yangi versiya emas.
  const notStarted = !!rule && !rule.current && !rule.archivedAt;
  const tomorrowKey = addDaysIso(todayIso(), 1);
  const startState = (day: string): RateEffectiveState =>
    day === tomorrowKey ? { mode: 'tomorrow', date: day } : { mode: 'date', date: day };
  useOnValueChange(open ? (rule?.id ?? 'new') : 'closed', () => {
    if (!open) return;
    setName(rule?.name ?? '');
    setMetric(rule?.metric ?? 'washed_area');
    setScope(rule?.scope ?? 'team');
    setPeriod(rule?.period ?? 'day');
    setRewardKind(rule?.rewardKind ?? 'per_unit');
    setTiers(toDraft(base?.tiers ?? []));
    setMinDraft(String(base?.minMeasure ?? DEFAULT_MIN_MEASURE));
    setEffective(notStarted && base ? startState(base.effectiveFrom) : DEFAULT_RATE_EFFECTIVE);
  });
  // Yangi qoida BO'SH o'rindan ochiladi — band o'rinda ochilsa forma
  // darhol ogohlantirish bilan boshlanardi. Ro'yxat kechroq kelishi
  // mumkin, shuning uchun u kelganda bir marta.
  useOnValueChange(open && !rule && allRules ? 'ready' : 'wait', (v) => {
    if (v !== 'ready' || !allRules) return;
    const free = firstFreeSlot(allRules);
    if (!free) return;
    setMetric(free.metric);
    setScope(free.scope);
    setPeriod(free.period);
  });

  const unit = unitOfMetric(metric);
  const unitLabel = t(`incentives.unit.${unit}`);
  const team = scope === 'team';
  // Matnlardagi umumiy parametrlar: birlik va davr so'zi.
  const tp = (key: string, params: Record<string, string | number> = {}) =>
    t(key, { unit: unitLabel, period: t(`incentives.periodIn.${period}`), ...params });

  // Jamoa rejasida qat'iy summa — UMUMIY pul (bo'linadi), ustun nomi ham shuni aytadi.
  const rewardColumnKey =
    team && rewardKind === 'fixed' ? 'incentives.form.reward.pool' : `incentives.form.reward.${rewardKind}`;
  const cleanTiers = fromDraft(tiers);
  const minMeasure = team
    ? Math.min(10000, Math.max(0, Math.round((Number(minDraft) || 0) * 100) / 100))
    : 0;
  const effectiveDay =
    effective.mode === 'now'
      ? todayIso()
      : effective.mode === 'tomorrow'
        ? tomorrowKey
        : effective.date;
  // Davr BIR BUTUN: haftalik qoida dushanbadan, oylik — 1-sanadan.
  const startDay = effectiveDay ? snapPeriodStart(effectiveDay, period) : null;
  const startMoved = notStarted && !!base && startDay !== base.effectiveFrom;
  const termsChanged =
    !rule ||
    startMoved ||
    JSON.stringify(cleanTiers) !== JSON.stringify(base?.tiers ?? []) ||
    minMeasure !== (base?.minMeasure ?? (team ? DEFAULT_MIN_MEASURE : 0));
  // Pasaytirish — faqat ogohlantirish uchun; qaror serverda.
  const reduction =
    !!rule &&
    !notStarted &&
    !!base &&
    (minMeasure > base.minMeasure ||
      base.tiers.some((old) => {
        const hit = [...cleanTiers]
          .filter((n) => n.threshold <= old.threshold)
          .pop();
        return !hit || hit.reward < old.reward;
      }));
  // Bir «o'rinda» bitta faol qoida — band bo'lsa oldindan aytiladi.
  const clash = !rule
    ? (allRules ?? []).find(
        (r) =>
          !r.archivedAt &&
          incentiveSlotKey(r) === incentiveSlotKey({ metric, scope, period }),
      )
    : undefined;
  // Yuqoriroq pog'ona kamroq bermasin — ko'proq ishlagan kam olardi.
  const sortedTiers = [...cleanTiers].sort((a, b) => a.threshold - b.threshold);
  const orderIdx = tierOrderIssue(cleanTiers);
  const orderBad = orderIdx != null ? sortedTiers[orderIdx]! : null;
  const orderPrev = orderIdx != null ? sortedTiers[orderIdx - 1]! : null;
  const valid =
    name.trim().length >= 2 && cleanTiers.length > 0 && !clash && orderIdx == null;
  const pending = create.isPending || update.isPending;

  const setTier = (i: number, patch: Partial<TierDraft>) =>
    setTiers((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const save = async () => {
    const effectiveFrom = rateEffectiveValue(effective);
    if (rule) {
      await update.mutateAsync({
        id: rule.id,
        data: {
          name: name.trim(),
          ...(termsChanged
            ? { tiers: cleanTiers, minMeasure, effectiveFrom }
            : {}),
        },
      });
    } else {
      await create.mutateAsync({
        name: name.trim(),
        metric,
        scope,
        period,
        rewardKind,
        tiers: cleanTiers,
        minMeasure,
        effectiveFrom,
      });
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {rule ? t('incentives.form.editTitle') : t('incentives.form.createTitle')}
          </DialogTitle>
          <DialogDescription>{t('incentives.form.introShort')}</DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-5">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t('incentives.form.name')}</label>
            <Input
              value={name}
              maxLength={120}
              placeholder={t('incentives.form.namePlaceholder')}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          {rule ? (
            // O'lchovlar — qoidaning «o'rni»: keyin o'zgarmaydi.
            <div className="flex flex-wrap gap-1.5">
              {[
                t(`incentives.metric.${metric}`),
                t(`incentives.scope.${scope}`),
                t(`incentives.period.${period}`),
                tp(rewardKindKey(scope, rewardKind)),
              ].map((chip) => (
                <span
                  key={chip}
                  className="rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground"
                >
                  {chip}
                </span>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              <DimensionPicker
                label={t('incentives.form.dim.metric')}
                value={metric}
                onChange={setMetric}
                columns={2}
                options={METRICS.map((m) => ({
                  value: m,
                  icon: METRIC_ICON[m],
                  title: t(`incentives.metric.${m}`),
                  hint: t(`incentives.metricHint.${m}`),
                }))}
              />
              <DimensionPicker
                label={t('incentives.form.dim.scope')}
                value={scope}
                onChange={setScope}
                columns={2}
                options={[
                  { value: 'team', icon: Users, title: t('incentives.scope.team'), hint: t('incentives.scopeHint.team') },
                  { value: 'individual', icon: User, title: t('incentives.scope.individual'), hint: t('incentives.scopeHint.individual') },
                ]}
              />
              <DimensionPicker
                label={t('incentives.form.dim.period')}
                value={period}
                onChange={setPeriod}
                columns={3}
                options={[
                  { value: 'day', icon: Sun, title: t('incentives.period.day'), hint: t('incentives.periodHint.day') },
                  { value: 'week', icon: CalendarRange, title: t('incentives.period.week'), hint: t('incentives.periodHint.week') },
                  { value: 'month', icon: CalendarDays, title: t('incentives.period.month'), hint: t('incentives.periodHint.month') },
                ]}
              />
              <DimensionPicker
                label={t('incentives.form.dim.reward')}
                value={rewardKind}
                onChange={setRewardKind}
                columns={2}
                options={[
                  { value: 'per_unit', icon: Coins, title: tp(rewardKindKey(scope, 'per_unit')), hint: tp(`incentives.rewardKindHintBy.${scope}.per_unit`) },
                  { value: 'fixed', icon: Wallet, title: tp(rewardKindKey(scope, 'fixed')), hint: tp(`incentives.rewardKindHintBy.${scope}.fixed`) },
                ]}
              />
              {clash ? (
                <InfoCallout tone="warning">
                  {t('incentives.form.slotTaken', { name: clash.name })}
                </InfoCallout>
              ) : null}
            </div>
          )}

          <div className="space-y-2">
            <div>
              <p className="text-sm font-medium">{t('incentives.form.tiers')}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {tp(`incentives.form.tiersHint.${scope}.${rewardKind}`)}
              </p>
            </div>
            <div className="overflow-hidden rounded-xl border border-border/60 dark:border-white/10">
              <div className="hidden grid-cols-[1fr_1fr_2.25rem] gap-2 border-b border-border/50 bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground sm:grid dark:border-white/10">
                <span>{tp('incentives.form.threshold')}</span>
                <span>{tp(rewardColumnKey)}</span>
                <span />
              </div>
              <div className="divide-y divide-border/50 dark:divide-white/10">
                {tiers.map((row, i) => (
                  <div key={i} className="px-3 py-2.5">
                    <div className="grid grid-cols-[1fr_1fr_2.25rem] items-center gap-2">
                      <MoneyInput
                        value={row.threshold}
                        placeholder={tp('incentives.form.threshold')}
                        aria-label={tp('incentives.form.threshold')}
                        onChange={(v) => setTier(i, { threshold: v })}
                      />
                      <MoneyInput
                        value={row.reward}
                        placeholder={tp(rewardColumnKey)}
                        aria-label={tp(rewardColumnKey)}
                        onChange={(v) => setTier(i, { reward: v })}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={tiers.length <= 1}
                        aria-label={t('incentives.form.removeTier')}
                        onClick={() => setTiers((rows) => rows.filter((_, j) => j !== i))}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                    {/* Pog'ona — jonli gap: ikki yalang'och son nimani anglatishini
                        rahbar o'zi taxmin qilmasin. */}
                    {orderBad && orderPrev && Number(row.threshold) === orderBad.threshold ? (
                      <p className="mt-1.5 text-xs font-medium text-destructive">
                        {tp('incentives.form.tierOrder', {
                          threshold: formatNumber(orderBad.threshold),
                          prev: formatNumber(orderPrev.threshold),
                          prevReward: formatNumber(orderPrev.reward),
                        })}
                      </p>
                    ) : Number(row.threshold) > 0 && Number(row.reward) > 0 ? (
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {tp(`incentives.form.tierLine.${scope}.${rewardKind}`, {
                          threshold: formatNumber(Number(row.threshold)),
                          reward: formatNumber(Number(row.reward)),
                        })}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
            {tiers.length < 5 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setTiers((rows) => [...rows, { threshold: '', reward: '' }])}
              >
                <Plus className="size-4" />
                {t('incentives.form.addTier')}
              </Button>
            ) : null}
          </div>

          {team ? (
            // Sozlama qatori: chapda nima va nega, o'ngda qiymat — yolg'iz tor
            // maydon ostida uzun izoh bilan formadan ajralib turardi.
            <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/20 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <UserCheck className="size-4" />
                </span>
                <div className="min-w-0">
                  <label htmlFor="incentive-min" className="text-sm font-medium">
                    {tp('incentives.form.minShare')}
                  </label>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {tp('incentives.form.minShareHint')}
                  </p>
                </div>
              </div>
              <div className="relative w-full shrink-0 sm:w-36">
                <Input
                  id="incentive-min"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={1}
                  value={minDraft}
                  onChange={(e) => setMinDraft(e.target.value)}
                  className="bg-card pr-12 text-right font-semibold tabular-nums"
                />
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
                  {unitLabel}
                </span>
              </div>
            </div>
          ) : null}

          {/* Xato pog'onada misol noto'g'ri sonlarni ko'rsatardi — avval tuzatilsin. */}
          {orderIdx == null ? (
            <RulePreview
              tiers={cleanTiers}
              minMeasure={minMeasure}
              scope={scope}
              rewardKind={rewardKind}
              tp={tp}
            />
          ) : null}

          {termsChanged || notStarted ? (
            <div className="space-y-2">
              {period === 'day' ? (
                <RateEffectivePicker
                  value={effective}
                  onChange={setEffective}
                  reduction={reduction}
                  correctable={canCorrectToday(rule)}
                  // Yangi qoidada «eski tarif» yo'q — matn «qachondan boshlanadi».
                  copy={incentiveEffectiveCopy(rule && !notStarted ? 'edit' : 'new')}
                />
              ) : (
                // Hafta/oy BO'LINMAYDI — variantlar aniq davr boshlari.
                <IncentivePeriodStartPicker
                  period={period}
                  kind={rule && !notStarted ? 'change' : 'new'}
                  value={effective}
                  onChange={setEffective}
                  reduction={reduction}
                  correctable={canCorrectToday(rule)}
                  label={t(
                    rule && !notStarted
                      ? 'incentives.effective.labelEdit'
                      : 'incentives.effective.labelNew',
                  )}
                />
              )}
            </div>
          ) : rule ? (
            <p className="text-xs text-muted-foreground">{t('incentives.form.nameOnlyHint')}</p>
          ) : null}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={save} disabled={!valid || pending}>
            {pending
              ? t('common.actions.saving')
              : rule
                ? t('incentives.form.save')
                : t('incentives.form.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * O'lchov tanlovi — ikonkali ixcham kartalar. Faqat yaratishda: qoidaning
 * «o'rni» keyin o'zgarmaydi.
 */
function DimensionPicker<T extends string>({
  label,
  value,
  onChange,
  options,
  columns,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; icon: LucideIcon; title: string; hint: string }[];
  columns: 2 | 3;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <div
        role="radiogroup"
        className={cn('grid gap-2', columns === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}
      >
        {options.map((o) => {
          const Icon = o.icon;
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              className={cn(
                'flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-left ring-1 transition-colors',
                active
                  ? 'bg-primary/8 ring-primary/40'
                  : 'bg-muted/20 ring-border/60 hover:bg-muted/40 dark:ring-white/10',
              )}
            >
              <span
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-lg',
                  active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                )}
              >
                <Icon className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium leading-snug">{o.title}</span>
                <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
                  {o.hint}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Pog'onalar pulga qanday aylanadi (faqat «birlik uchun» mukofotda). Har
 * variant ostida SHU qoidaning pog'onalari bilan jonli misol.
 */

/**
 * «Qanday ishlaydi» — shu qoida raqamlari bilan JONLI misol, to'rt turda
 * alohida (jamoa/shaxsiy × birlik/qat'iy). Rahbar «bu qancha turadi,
 * xodim qancha oladi?» degan savolga saqlashdan OLDIN javob ko'rsin.
 */
/** Chegaraning ~chorak qismi, yaxlit son (400 → 100, 30 → 10). */
function niceStep(threshold: number): number {
  const raw = threshold / 4;
  const unit = raw >= 100 ? 50 : raw >= 10 ? 10 : 1;
  return Math.max(1, Math.round(raw / unit) * unit);
}

function RulePreview({
  tiers,
  minMeasure,
  scope,
  rewardKind,
  tp,
}: {
  tiers: IncentiveTier[];
  minMeasure: number;
  scope: IncentiveScope;
  rewardKind: IncentiveRewardKind;
  tp: (key: string, params?: Record<string, string | number>) => string;
}) {
  const list = [...tiers].sort((a, b) => a.threshold - b.threshold);
  if (!list.length) return null;
  const first = list[0]!;
  const top = list[list.length - 1]!;
  const money = (n: number) => formatNumber(Math.round(n));
  const perUnit = rewardKind === 'per_unit';
  const team = scope === 'team';
  const who = team ? 'team' : 'individual';

  // 1. JADVAL — har pog'ona ORALIQ bilan («800 – 1 000 m²», «1 000 m² va
  // ko'p»): qo'shiladimi degan savolga oraliqning o'zi javob beradi. Faqat
  // KIRITILGAN sonlar — to'qima son yo'q.
  const rows = [
    {
      range: tp('incentives.form.preview.rangeBelow', { to: formatNumber(first.threshold) }),
      value: tp('incentives.form.preview.none'),
      muted: true,
    },
    ...list.slice(0, 5).map((tier, i) => {
      const next = list[i + 1];
      return {
        range: next
          ? tp('incentives.form.preview.range', {
              from: formatNumber(tier.threshold),
              to: formatNumber(next.threshold),
            })
          : tp('incentives.form.preview.rangeTop', { from: formatNumber(tier.threshold) }),
        value: perUnit
          ? tp('incentives.form.preview.amount.per_unit', { reward: money(tier.reward) })
          : tp(`incentives.form.preview.amount.fixed_${who}`, { amount: money(tier.reward) }),
        muted: false,
      };
    }),
  ];

  // 2. XODIMGA QANCHA TUSHADI — aniq hisob bilan. Jamoada eng muhim savol
  // shu: umumiy summa bo'linadimi yoki har kimga shunchami?
  const share = Math.max(minMeasure, niceStep(first.threshold), 1);
  const calc = team
    ? perUnit
      ? tp('incentives.form.preview.calcUnit', {
          m: formatNumber(share),
          reward: money(first.reward),
          amount: money(share * first.reward),
        })
      : tp('incentives.form.preview.calcPool', {
          pool: money(first.reward),
          m: formatNumber(share),
          total: formatNumber(first.threshold),
          amount: money((first.reward * share) / first.threshold),
        })
    : perUnit
      ? tp('incentives.form.preview.calcUnit', {
          m: formatNumber(top.threshold),
          reward: money(top.reward),
          amount: money(top.threshold * top.reward),
        })
      : null;

  const notes: string[] = [];
  if (!perUnit && list.length > 1) {
    notes.push(
      tp('incentives.form.preview.notAdditive', {
        m: formatNumber(top.threshold),
        amount: money(top.reward),
        sum: money(list.reduce((sum, x) => sum + x.reward, 0)),
      }),
    );
  }
  if (perUnit && list.length > 1) notes.push(tp('incentives.form.preview.wholeVolume'));
  if (team && minMeasure > 0) {
    // Qat'iy summada minimumdan kam qilgan bo'linishga ham kirmaydi;
    // birlik narxida bo'linish yo'q — faqat rag'bat olmaydi.
    notes.push(
      tp(perUnit ? 'incentives.form.preview.belowUnit' : 'incentives.form.preview.below', {
        min: formatNumber(minMeasure),
      }),
    );
  }
  if (!team) notes.push(tp('incentives.form.preview.selfIndependent'));

  return (
    <div className="space-y-3 rounded-xl bg-primary/5 p-3.5 ring-1 ring-primary/15">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <Sparkles className="size-4 text-primary" />
        {tp('incentives.form.preview.title')}
      </p>

      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">
          {tp(`incentives.form.preview.tableTitle.${who}`)}
        </p>
        <div className="divide-y divide-border/50 overflow-hidden rounded-lg border border-border/60 bg-card dark:divide-white/10 dark:border-white/10">
          {rows.map((r) => (
            <div key={r.range} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className={cn('tabular-nums', r.muted ? 'text-muted-foreground' : 'font-medium')}>
                {r.range}
              </span>
              <span
                className={cn(
                  'text-right tabular-nums',
                  r.muted
                    ? 'text-muted-foreground'
                    : 'font-semibold text-emerald-700 dark:text-emerald-400',
                )}
              >
                {r.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {calc ? (
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">
            {team
              ? tp(perUnit ? 'incentives.form.preview.shareTitleUnit' : 'incentives.form.preview.shareTitle', {
                  total: formatNumber(first.threshold),
                  m: formatNumber(share),
                })
              : tp('incentives.form.preview.selfTitle', { m: formatNumber(top.threshold) })}
          </p>
          <p className="rounded-lg border border-border/60 bg-card px-3 py-2 text-sm font-medium tabular-nums dark:border-white/10">
            {calc}
          </p>
        </div>
      ) : null}

      {notes.length ? (
        <ul className="space-y-1 text-xs leading-relaxed text-muted-foreground">
          {notes.map((n) => (
            <li key={n} className="flex gap-1.5">
              <span aria-hidden>•</span>
              <span>{n}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
