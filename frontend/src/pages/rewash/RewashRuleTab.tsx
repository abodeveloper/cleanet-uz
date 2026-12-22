import {
  CalendarClock,
  CalendarRange,
  History,
  Pencil,
  Power,
  Scale,
  ShieldCheck,
  Undo2,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { LoadingState } from '@/components/common';
import { SplitMeter } from '@/components/charts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  rewashHistoryChanges,
  rewashRuleDiff,
  rewashRuleSentence,
  useCancelPendingRewashRule,
  useRewashRule,
  type RewashRule,
  type RewashRuleField,
  type RewashRuleHistoryRow,
} from '@/modules/payroll';

/**
 * «Qoida» bo'limi — qoida natijadan ALOHIDA: rahbar uni kamdan-kam
 * o'zgartiradi, lekin o'zgartirganda nima, qachondan va nega kuchga
 * kirishini aniq ko'rishi kerak.
 *
 * - Amaldagi qoida — bir jumlali ma'no va to'rt parametr (izoh jumlasisiz).
 * - Kutilayotgan o'zgarish — «eski → yangi» va kuchga kirish sanasi;
 *   bekor qilish mumkin (bir oy — bitta qoida, `RewashRuleService`).
 * - Tarix — kim, qachon, nimani; bekor qilingani ham iz bo'lib qoladi.
 */
export function RewashRuleTab({
  canEdit,
  onEdit,
}: {
  canEdit: boolean;
  onEdit: () => void;
}) {
  const { data, isLoading } = useRewashRule();
  if (isLoading || !data) return <LoadingState kind="data" />;
  return (
    <div className="space-y-4">
      <CurrentRuleCard rule={data.current} canEdit={canEdit} onEdit={onEdit} />
      {data.pending ? (
        <PendingCard current={data.current} pending={data.pending} canEdit={canEdit} />
      ) : null}
      <div className="grid gap-4 lg:grid-cols-5">
        <HowItWorks className="lg:col-span-2" />
        <HistoryCard rows={data.history} current={data.current} className="lg:col-span-3" />
      </div>
    </div>
  );
}

function CurrentRuleCard({
  rule,
  canEdit,
  onEdit,
}: {
  rule: RewashRule;
  canEdit: boolean;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const sentence = rewashRuleSentence(rule);
  const since =
    rule.effectiveFrom && new Date(rule.effectiveFrom).getTime() > 0
      ? t('rewashPage.rule.since', { date: formatDateAbsolute(rule.effectiveFrom) })
      : t('rewashPage.rule.sinceStart');
  return (
    <Card className="overflow-hidden">
      <CardContent className="space-y-5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={cn(
                'flex size-11 shrink-0 items-center justify-center rounded-xl',
                rule.enabled ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
              )}
            >
              <ShieldCheck className="size-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold tracking-tight">
                  {t('rewashPage.rule.current')}
                </h2>
                <Badge variant={rule.enabled ? 'success' : 'muted'}>
                  {rule.enabled ? t('rewashPage.rule.active') : t('rewashPage.rule.inactive')}
                </Badge>
              </div>
              <p className="max-w-2xl text-sm leading-relaxed text-foreground/90">
                {t(sentence.key, sentence.params)}
              </p>
              <p className="text-xs text-muted-foreground">{since}</p>
            </div>
          </div>
          {canEdit ? (
            <Button variant="outline" onClick={onEdit}>
              <Pencil className="size-4" />
              {t('rewashPage.rule.edit')}
            </Button>
          ) : null}
        </div>

        {rule.enabled ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <RuleTile icon={Wallet} label={t('rewashPage.rule.tiles.amount')}>
              <p className="text-lg font-semibold tabular-nums">{formatMoney(rule.amount)}</p>
              <p className="text-[11px] text-muted-foreground">{t('rewashPage.rule.tiles.amountSub')}</p>
            </RuleTile>
            <RuleTile icon={CalendarRange} label={t("rewashPage.rule.tiles.limitTitle")}>
              <p className="text-lg font-semibold tabular-nums">
                {rule.mode === 'per_return'
                  ? t('rewashPage.rule.tiles.noLimit')
                  : t('rewashPage.rule.tiles.perWindow', {
                      count: rule.freeQuota,
                      window: rule.windowSize,
                    })}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {t(`payrollSettings.rewashModes.${rule.mode}`)}
              </p>
            </RuleTile>
            <SplitTile label={t('rewashPage.rule.tiles.shop')} washer={rule.internalWasherPercent} />
            <SplitTile label={t('rewashPage.rule.tiles.client')} washer={rule.clientWasherPercent} />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function RuleTile({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-border/60 bg-muted/25 p-3.5">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className="size-3.5" strokeWidth={1.75} />
        {label}
      </p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

/** Jarima kimga qancha bo'linishi — yuvuvchi / qadoqlovchi. */
function SplitTile({ label, washer }: { label: string; washer: number }) {
  const { t } = useTranslation();
  return (
    <RuleTile icon={Wallet} label={label}>
      <div className="pt-1">
        <SplitMeter
          formatValue={(n) => `${n}%`}
          parts={[
            { label: t('roles.washer'), value: washer, color: 'var(--c1)' },
            { label: t('roles.packager'), value: 100 - washer, color: 'var(--c2)' },
          ]}
        />
      </div>
    </RuleTile>
  );
}

function fieldValue(
  field: RewashRuleField,
  rule: RewashRule,
  t: (k: string, p?: Record<string, string | number>) => string,
): string {
  switch (field) {
    case 'enabled':
      return rule.enabled ? t('rewashPage.rule.active') : t('rewashPage.rule.inactive');
    case 'mode':
      return t(`payrollSettings.rewashModes.${rule.mode}`);
    case 'amount':
      return formatMoney(rule.amount);
    case 'freeQuota':
      return t('rewashPage.rule.tiles.freeCount', { count: rule.freeQuota });
    case 'windowSize':
      return t('rewashPage.rule.tiles.windowCount', { count: rule.windowSize });
    case 'internalWasherPercent':
      return `${rule.internalWasherPercent}%`;
    case 'clientWasherPercent':
      return `${rule.clientWasherPercent}%`;
  }
}

/**
 * Kelajakdagi o'zgarish — oddiy oq karta, chap tomonda ko'k urg'u (yashil
 * fon sahifa bilan qo'shilib ketardi). «Hozir | Yangi» ikki ustunda: rahbar
 * nima o'zgarishini chizilgan matnni o'qimay, bir qarashda ko'radi.
 */
function PendingCard({
  current,
  pending,
  canEdit,
}: {
  current: RewashRule;
  pending: RewashRule;
  canEdit: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const cancel = useCancelPendingRewashRule();
  const diff = rewashRuleDiff(current, pending);
  return (
    <Card className="overflow-hidden border-l-4 border-l-sky-500 dark:border-l-sky-400">
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <CalendarClock className="size-5" strokeWidth={1.75} />
            </span>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold">{t('rewashPage.pending.title')}</h3>
                <Badge variant="info">{t('rewashPage.history.status.pending')}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {t('rewashPage.pending.from', { date: formatDateAbsolute(pending.effectiveFrom!) })}
              </p>
            </div>
          </div>
          {canEdit ? (
            <Button
              variant="outline"
              size="sm"
              disabled={cancel.isPending}
              onClick={() => cancel.mutate()}
            >
              <Undo2 className="size-4" />
              {t('rewashPage.pending.cancel')}
            </Button>
          ) : null}
        </div>

        <div className="overflow-hidden rounded-xl border border-border/60">
          <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 border-b border-border/60 bg-muted/40 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground sm:grid-cols-[1fr_9rem_9rem]">
            <span />
            <span className="text-right">{t('rewashPage.pending.now')}</span>
            <span className="text-right">{t('rewashPage.pending.next')}</span>
          </div>
          {diff.map((f) => (
            <div
              key={f}
              className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 border-b border-border/40 px-4 py-2.5 text-sm last:border-b-0 sm:grid-cols-[1fr_9rem_9rem]"
            >
              <span className="text-muted-foreground">{t(`rewashPage.fields.${f}`)}</span>
              <span className="text-right tabular-nums text-muted-foreground">{fieldValue(f, current, t)}</span>
              <span className="text-right font-semibold tabular-nums text-sky-700 dark:text-sky-300">
                {fieldValue(f, pending, t)}
              </span>
            </div>
          ))}
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">{t('rewashPage.pending.note')}</p>
      </CardContent>
    </Card>
  );
}

function HowItWorks({ className }: { className?: string }) {
  const { t } = useTranslation();
  const steps: { icon: LucideIcon; key: string }[] = [
    { icon: Wallet, key: 'instant' },
    // Limit oyga emas, ishga bog'liq — rahbar buni «oyiga N ta» deb o'ylamasin.
    { icon: Scale, key: 'window' },
    { icon: CalendarRange, key: 'month' },
    { icon: Power, key: 'off' },
  ];
  return (
    <Card className={className}>
      <CardContent className="space-y-4 p-5">
        <h3 className="text-sm font-semibold">{t('rewashPage.how.title')}</h3>
        <ol className="space-y-4">
          {steps.map(({ icon: Icon, key }) => (
            <li key={key} className="flex gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/80">
                <Icon className="size-4" strokeWidth={1.75} />
              </span>
              <div className="space-y-0.5">
                <p className="text-sm font-medium">{t(`rewashPage.how.${key}.title`)}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t(`rewashPage.how.${key}.text`)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

/**
 * O'zgarishlar tarixi — vertikal vaqt chizig'i. Har yozuv NIMA o'zgarganini
 * aytadi («Limit: 3 → 4 ta»), to'liq jumla esa faqat dastlabki qoidada:
 * ilgari har qatorda uzun jumla takrorlanar va farqni rahbar o'zi
 * qidirardi. Kim kiritgani va qachon — pastki satrda.
 */
function HistoryCard({
  rows,
  current,
  className,
}: {
  rows: RewashRuleHistoryRow[];
  current: RewashRule;
  className?: string;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute, formatDateTime } = useFormatDate();
  const changes = rewashHistoryChanges(rows);
  const now = Date.now();
  const DOT = {
    active: 'bg-emerald-500 ring-emerald-500/20',
    pending: 'bg-sky-500 ring-sky-500/20',
    cancelled: 'bg-muted-foreground/40 ring-muted',
    past: 'bg-muted-foreground/60 ring-muted',
  } as const;
  return (
    <Card className={className}>
      <CardContent className="space-y-4 p-5">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <History className="size-4 text-muted-foreground" strokeWidth={1.75} />
          {t('rewashPage.history.title')}
        </h3>
        <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-border">
          {rows.map((r) => {
            const from = new Date(r.effectiveFrom ?? 0).getTime();
            const status = r.cancelledAt
              ? 'cancelled'
              : r.versionId === current.versionId
                ? 'active'
                : from > now
                  ? 'pending'
                  : 'past';
            const change = r.versionId ? changes.get(r.versionId) : undefined;
            const sentence = rewashRuleSentence(r);
            return (
              <li key={r.versionId ?? r.createdAt} className="relative pl-6">
                <span className={cn('absolute left-0 top-1.5 size-[11px] rounded-full ring-4', DOT[status])} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className={cn('text-sm font-semibold', status === 'cancelled' && 'text-muted-foreground line-through')}>
                    {change?.prev
                      ? from > 0
                        ? t('rewashPage.history.effective', { date: formatDateAbsolute(r.effectiveFrom!) })
                        : t('rewashPage.history.initial')
                      : t('rewashPage.history.initial')}
                  </p>
                  <Badge
                    variant={
                      status === 'active'
                        ? 'success'
                        : status === 'pending'
                          ? 'info'
                          : 'muted'
                    }
                  >
                    {t(`rewashPage.history.status.${status}`)}
                  </Badge>
                </div>
                {change?.prev && change.fields.length ? (
                  <ul className="mt-1.5 flex flex-wrap gap-1.5">
                    {change.fields.map((f) => (
                      <li
                        key={f}
                        className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-muted/30 px-2 py-0.5 text-xs"
                      >
                        <span className="text-muted-foreground">{t(`rewashPage.fields.${f}`)}:</span>
                        <span className="tabular-nums text-muted-foreground">{fieldValue(f, change.prev!, t)}</span>
                        <span aria-hidden className="text-muted-foreground">→</span>
                        <span className="font-semibold tabular-nums">{fieldValue(f, r, t)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-sm leading-relaxed text-foreground/85">
                    {t(sentence.key, sentence.params)}
                    {r.enabled ? <span className="ml-1.5 text-muted-foreground">{formatMoney(r.amount)}</span> : null}
                  </p>
                )}
                {r.createdByName ? (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {t('rewashPage.history.by', { who: r.createdByName, date: formatDateTime(r.createdAt) })}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}
