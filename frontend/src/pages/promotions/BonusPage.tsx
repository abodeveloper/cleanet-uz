import { Link } from 'react-router-dom';
import { Clock, Coins, Settings2 } from 'lucide-react';
import { LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  BONUS_EXPIRING_DAYS,
  useBonusProgram,
  useBonusSummary,
  type BonusKind,
  type BonusProgram,
  type BonusSummary,
} from '@/modules/bonus';
import { useAuthStore } from '@/stores/auth-store';
import { BonusCustomersCard } from './BonusCustomersCard';
import { BonusGiftsCard } from './BonusGiftsCard';
import { BonusSectionHead } from './BonusSectionHead';
import { LoadFailed } from './LoadFailed';

const K = 'bonus.page';
const RULES_PATH = '/promotions/bonus/rules';

/**
 * «Bonus» (rahbar A chizmani — «Katta balans» — tanladi, 2026-12-24; «SMS →
 * Hisob» bilan bir ko'rinish). Tepada mijozlardagi bonus va shu oy hisobi,
 * keyin qoidalar, kimda qancha borligi va xodimlar bergan sovg'alar. Sozlash
 * alohida sahifada (`BonusRulesPage`). Rejected: har qoida alohida karta
 * (telefonda juda uzun) va tugmalar ostidagi bo'limlar (sozlama va sovg'a
 * ko'rinmay qolardi).
 */
export function BonusPage() {
  const { t } = useTranslation();
  const isOwner = useAuthStore((s) => s.user?.role) === 'company_admin';
  const program = useBonusProgram();
  const summary = useBonusSummary();
  const p = program.data;
  const s = summary.data;

  return (
    <div className="space-y-4">
      <PageHeader icon={Coins} title={t(`${K}.title`)} description={t(`${K}.description`)} />
      {!p || !s ? (
        program.isLoading || summary.isLoading ? (
          <LoadingState />
        ) : (
          <LoadFailed
            title={t('bonus.program.loadTitle')}
            text={t('bonus.program.loadText')}
            busy={program.isFetching || summary.isFetching}
            onRetry={() => {
              void program.refetch();
              void summary.refetch();
            }}
          />
        )
      ) : (
        <>
          <div className="grid items-stretch gap-4 lg:grid-cols-2">
            <BalanceCard summary={s} on={p.enabled} canTurnOn={isOwner} />
            <MonthCard summary={s} />
          </div>
          <RulesCard program={p} canEdit={isOwner} />
          <BonusCustomersCard />
          <BonusGiftsCard />
        </>
      )}
    </div>
  );
}

/** Mijozlardagi bonus — kompaniyaning va'dasi; tagida yaqinda yonadigani. */
function BalanceCard({ summary: s, on, canTurnOn }: { summary: BonusSummary; on: boolean; canTurnOn: boolean }) {
  const { t } = useTranslation();
  const soon = s.expiringSoon;
  return (
    <Card className="flex flex-col gap-0 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">{t('bonus.program.outstanding')}</span>
        <span
          className={cn(
            'rounded-full px-2.5 py-0.5 text-xs font-medium',
            on
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
              : 'bg-muted text-muted-foreground',
          )}
        >
          {t(`${K}.${on ? 'on' : 'off'}`)}
        </span>
      </div>
      <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">{formatMoney(s.outstanding)}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {s.customers ? t(`${K}.hold`, { count: formatNumber(s.customers) }) : t(`${K}.holdNone`)}
      </p>
      {on ? null : (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-48 text-sm">{t(`${K}.offHint`)}</p>
          {canTurnOn ? (
            <Button asChild size="sm">
              <Link to={RULES_PATH}>{t(`${K}.turnOn`)}</Link>
            </Button>
          ) : null}
        </div>
      )}
      <div className="mt-auto pt-5">
        <div className="flex items-start gap-2.5 border-t pt-4 text-sm">
          <Clock
            className={cn('mt-0.5 size-4 shrink-0', soon.amount ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground')}
            aria-hidden
          />
          {soon.amount ? (
            <p className="min-w-0">
              <span className="block font-medium text-amber-700 dark:text-amber-400">
                {t(`${K}.expiring`, { days: BONUS_EXPIRING_DAYS, amount: formatMoney(soon.amount) })}
              </span>
              <span className="block text-muted-foreground">
                {t(`${K}.${on ? 'expiringHint' : 'expiringOff'}`, { count: formatNumber(soon.customers) })}
              </span>
            </p>
          ) : (
            <p className="text-muted-foreground">{t(`${K}.expiringNone`, { days: BONUS_EXPIRING_DAYS })}</p>
          )}
        </div>
      </div>
    </Card>
  );
}

const KIND_ORDER: BonusKind[] = ['cashback', 'kabinet', 'birthday', 'manual', 'referral'];

/** Shu oy: berildi (manbalari bilan), ishlatildi, yondi. */
function MonthCard({ summary: s }: { summary: BonusSummary }) {
  const { t } = useTranslation();
  const spent = s.spentThisMonth;
  return (
    <Card className="gap-0 p-5 sm:p-6">
      <h2 className="text-base font-semibold">{t(`${K}.month`)}</h2>
      <dl className="mt-3 space-y-2">
        <Line label={t(`${K}.granted`)} value={formatMoney(s.grantedThisMonth)} />
        {KIND_ORDER.filter((x) => s.grantedByKind[x]).map((x) => (
          <Line
            key={x}
            sub
            label={x === 'manual' ? t(`${K}.staffGift`) : t(`bonus.kind.${x}`)}
            value={formatMoney(s.grantedByKind[x]!)}
          />
        ))}
        <div className="border-t pt-2">
          <Line
            label={spent.orders ? t(`${K}.spent`, { count: formatNumber(spent.orders) }) : t(`${K}.spentNone`)}
            value={formatMoney(spent.amount)}
            tone={spent.amount ? 'text-emerald-700 dark:text-emerald-400' : undefined}
          />
        </div>
        <Line label={t(`${K}.burned`)} value={formatMoney(s.burnedThisMonth)} />
      </dl>
    </Card>
  );
}

function Line({ label, value, sub, tone }: { label: string; value: string; sub?: boolean; tone?: string }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3', sub ? 'pl-4 text-sm text-muted-foreground' : 'text-[15px]')}>
      <dt className="min-w-0">{label}</dt>
      <dd className={cn('shrink-0 tabular-nums', !sub && 'font-semibold', tone)}>{value}</dd>
    </div>
  );
}

function RulesCard({ program: p, canEdit }: { program: BonusProgram; canEdit: boolean }) {
  const { t } = useTranslation();
  const none = t(`${K}.ruleNone`);
  const rules: Array<[string, string]> = [
    [t('bonus.kind.cashback'), p.cashbackPercent ? `${p.cashbackPercent}%` : none],
    [t(`${K}.ruleMaxPay`), `${p.maxPayPercent}%`],
    [t('bonus.program.valid'), t(`${K}.months`, { count: p.validMonths })],
    [t(`${K}.ruleKabinet`), p.kabinetGift ? formatMoney(p.kabinetGift) : none],
    [t('bonus.kind.birthday'), p.birthdayGift ? formatMoney(p.birthdayGift) : none],
  ];
  return (
    <Card className="@container gap-0 py-0">
      <BonusSectionHead
        title={t(`${K}.rules`)}
        action={
          canEdit ? (
            <Button asChild variant="outline" size="sm">
              <Link to={RULES_PATH}>
                <Settings2 className="size-4" />
                {t('promotions.page.edit')}
              </Link>
            </Button>
          ) : null
        }
      />
      <dl className={cn('grid grid-cols-2 gap-x-6 gap-y-4 px-5 pb-5 @4xl:grid-cols-5', !p.enabled && 'opacity-60')}>
        {rules.map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col justify-between">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
