import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Clock, Coins, Flame, Gift, Power, Settings2, ShoppingBag, SlidersHorizontal, Wallet, type LucideIcon } from 'lucide-react';
import { BONUS_LOOK } from '@/components/bonus/bonus-look';
import { BonusTile } from '@/components/bonus/BonusTile';
import { GiveGiftDialog } from '@/components/bonus/GiveGiftDialog';
import { LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { canGiveCustomerGift } from '@/lib/role-access';
import { cn } from '@/lib/utils';
import {
  BONUS_EXPIRING_DAYS,
  useBonusProgram,
  useBonusSummary,
  type BonusKind,
  type BonusProgram,
  type BonusSummary,
} from '@/modules/bonus';
import { useCompanyAllowedActions } from '@/modules/companies/hooks/useCompanyBranding';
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
  const role = useAuthStore((s) => s.user?.role);
  const allowedActions = useCompanyAllowedActions();
  const isOwner = role === 'company_admin';
  // Sahifa — aksiya huquqi bilan, sovg'a — alohida «Mijozga sovg'a berish» huquqi bilan.
  const canGive = canGiveCustomerGift(role, allowedActions);
  const [giving, setGiving] = useState(false);
  const program = useBonusProgram();
  const summary = useBonusSummary();
  const p = program.data;
  const s = summary.data;

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Coins}
        title={t(`${K}.title`)}
        description={t(`${K}.description`)}
        primary={
          canGive
            ? {
                label: t('bonus.gift.give'),
                shortLabel: t('bonus.gift.giveShort'),
                icon: Gift,
                onClick: () => setGiving(true),
              }
            : null
        }
      />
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
          <BonusGiftsCard onGive={canGive ? () => setGiving(true) : undefined} />
        </>
      )}
      {giving ? <GiveGiftDialog onClose={() => setGiving(false)} /> : null}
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
        <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
          <Wallet className="size-4 shrink-0" aria-hidden />
          {t('bonus.program.outstanding')}
        </span>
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
              <Link to={RULES_PATH}>
                <Power className="size-4" />
                {t(`${K}.turnOn`)}
              </Link>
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
      <h2 className="flex items-center gap-2.5 text-base font-semibold">
        <CalendarDays className="size-5 shrink-0 text-primary" aria-hidden />
        {t(`${K}.month`)}
      </h2>
      <dl className="mt-3 space-y-2">
        <Line icon={Gift} label={t(`${K}.granted`)} value={formatMoney(s.grantedThisMonth)} />
        {KIND_ORDER.filter((x) => s.grantedByKind[x]).map((x) => (
          <Line
            key={x}
            icon={BONUS_LOOK[x].icon}
            sub
            label={x === 'manual' ? t(`${K}.staffGift`) : t(`bonus.kind.${x}`)}
            value={formatMoney(s.grantedByKind[x]!)}
          />
        ))}
        <div className="border-t pt-2">
          <Line
            icon={ShoppingBag}
            label={spent.orders ? t(`${K}.spent`, { count: formatNumber(spent.orders) }) : t(`${K}.spentNone`)}
            value={formatMoney(spent.amount)}
            tone={spent.amount ? 'text-emerald-700 dark:text-emerald-400' : undefined}
          />
        </div>
        <Line icon={Flame} label={t(`${K}.burned`)} value={formatMoney(s.burnedThisMonth)} />
      </dl>
    </Card>
  );
}

function Line({
  icon: Icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  sub?: boolean;
  tone?: string;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-3 leading-snug', sub ? 'pl-6 text-sm text-muted-foreground' : 'text-[15px]')}>
      <dt className="flex min-w-0 items-start gap-2">
        <Icon className={cn('mt-px size-4 shrink-0', tone ?? 'text-muted-foreground')} aria-hidden />
        <span className="min-w-0">{label}</span>
      </dt>
      <dd className={cn('shrink-0 tabular-nums', !sub && 'font-semibold', tone)}>{value}</dd>
    </div>
  );
}

function RulesCard({ program: p, canEdit }: { program: BonusProgram; canEdit: boolean }) {
  const { t } = useTranslation();
  const none = t(`${K}.ruleNone`);
  const rules: Array<[keyof typeof BONUS_LOOK, string, string]> = [
    ['cashback', t('bonus.kind.cashback'), p.cashbackPercent ? `${p.cashbackPercent}%` : none],
    ['maxPay', t('bonus.program.maxPay'), t(`${K}.upTo`, { percent: p.maxPayPercent })],
    ['valid', t('bonus.program.valid'), t(`${K}.months`, { count: p.validMonths })],
    ['kabinet', t(`${K}.ruleKabinet`), p.kabinetGift ? formatMoney(p.kabinetGift) : none],
    ['birthday', t('bonus.kind.birthday'), p.birthdayGift ? formatMoney(p.birthdayGift) : none],
  ];
  return (
    <Card className="@container gap-0 py-0">
      <BonusSectionHead
        icon={SlidersHorizontal}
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
      <dl className={cn('grid gap-x-6 gap-y-4 px-5 pb-5 @md:grid-cols-2 @4xl:grid-cols-5', !p.enabled && 'opacity-60')}>
        {rules.map(([kind, label, value]) => (
          <div key={kind} className="flex min-w-0 items-start gap-3">
            <BonusTile kind={kind} />
            <div className="min-w-0">
              <dt className="text-sm leading-snug text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 text-lg font-semibold leading-tight tabular-nums">{value}</dd>
            </div>
          </div>
        ))}
      </dl>
    </Card>
  );
}
