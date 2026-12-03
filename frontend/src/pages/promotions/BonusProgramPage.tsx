import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Cake, Coins, Gift } from 'lucide-react';
import { LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { useBonusProgram, useBonusSummary, useUpdateBonusProgram, type BonusProgram } from '@/modules/bonus';
import { useAuthStore } from '@/stores/auth-store';

type Draft = Omit<BonusProgram, 'enabledAt'>;

/**
 * «Bonus dasturi» (rahbar maketni 2026-12-03 tasdiqladi; qoida —
 * `docs/agents/orders/bonus.md`). Yuqorida — mijozlarda turgan va'da
 * (kompaniya qarzi kabi), pastda uchta qoida va sovg'alar. O'zgartirish faqat
 * rahbarga (server ham `@Roles` bilan tekshiradi).
 */
export function BonusProgramPage() {
  const program = useBonusProgram();
  if (!program.data) return <LoadingState />;
  return <BonusProgramForm initial={program.data} />;
}

const toDraft = ({ enabledAt: _skip, ...rest }: BonusProgram): Draft => rest;

function BonusProgramForm({ initial }: { initial: BonusProgram }) {
  const { t } = useTranslation();
  const isOwner = useAuthStore((s) => s.user?.role) === 'company_admin';
  const summary = useBonusSummary();
  const save = useUpdateBonusProgram();
  const [saved, setSaved] = useState<Draft>(() => toDraft(initial));
  const [draft, setDraft] = useState<Draft>(saved);

  const k = 'bonus.program';
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const num = (v: string) => Math.max(0, Math.round(Number(v) || 0));
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  const submit = () =>
    save.mutate(draft, {
      onSuccess: (p) => {
        setSaved(toDraft(p));
        setDraft(toDraft(p));
        appToast.success(`${k}.saved`);
      },
    });

  return (
    <div className="space-y-5">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-1">
          <Link to="/promotions">
            <ArrowLeft className="size-4" />
            {t('promotions.title')}
          </Link>
        </Button>
        <PageHeader icon={Coins} title={t(`${k}.title`)} description={t(`${k}.description`)} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-amber-100 p-4 dark:bg-amber-500/15">
          <p className="text-sm text-amber-800 dark:text-amber-300">{t(`${k}.outstanding`)}</p>
          <p className="mt-0.5 text-2xl font-semibold tabular-nums text-amber-900 dark:text-amber-200">
            {formatMoney(summary.data?.outstanding ?? 0)}
          </p>
          <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
            {t(`${k}.outstandingHint`, { count: summary.data?.customers ?? 0 })}
          </p>
        </div>
        <div className="rounded-lg bg-muted p-4">
          <p className="text-sm text-muted-foreground">{t(`${k}.grantedMonth`)}</p>
          <p className="mt-0.5 text-2xl font-semibold tabular-nums">{formatMoney(summary.data?.grantedThisMonth ?? 0)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t(`${k}.grantedMonthHint`)}</p>
        </div>
      </div>

      <Card className="divide-y divide-border overflow-hidden p-0">
        <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <p className="font-medium">{t(`${k}.enabled`)}</p>
            <p className="text-sm text-muted-foreground">
              {draft.enabled ? t(`${k}.enabledOn`) : t(`${k}.enabledOff`)}
            </p>
          </div>
          <Switch checked={draft.enabled} disabled={!isOwner} onCheckedChange={(v) => set('enabled', v)} aria-label={t(`${k}.enabled`)} />
        </div>
        <div className={cn('divide-y divide-border', !draft.enabled && 'opacity-60')}>
          <NumberRow
            label={t(`${k}.cashback`)}
            hint={t(`${k}.cashbackHint`)}
            suffix="%"
            value={draft.cashbackPercent}
            max={20}
            disabled={!isOwner}
            onChange={(v) => set('cashbackPercent', num(v))}
          />
          <NumberRow
            label={t(`${k}.maxPay`)}
            hint={t(`${k}.maxPayHint`)}
            suffix="%"
            value={draft.maxPayPercent}
            max={100}
            disabled={!isOwner}
            onChange={(v) => set('maxPayPercent', num(v))}
          />
          <NumberRow
            label={t(`${k}.valid`)}
            hint={t(`${k}.validHint`)}
            suffix={t(`${k}.months`)}
            value={draft.validMonths}
            max={36}
            disabled={!isOwner}
            onChange={(v) => set('validMonths', num(v))}
          />
        </div>
      </Card>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{t(`${k}.gifts`)}</h2>
        <Card className={cn('divide-y divide-border overflow-hidden p-0', !draft.enabled && 'opacity-60')}>
          <GiftRow
            icon={Gift}
            label={t(`${k}.kabinetGift`)}
            hint={t(`${k}.kabinetGiftHint`)}
            value={draft.kabinetGift}
            disabled={!isOwner}
            onChange={(v) => set('kabinetGift', num(v))}
          />
          <GiftRow
            icon={Cake}
            label={t(`${k}.birthdayGift`)}
            hint={t(`${k}.birthdayGiftHint`)}
            value={draft.birthdayGift}
            disabled={!isOwner}
            onChange={(v) => set('birthdayGift', num(v))}
          />
        </Card>
        <p className="text-xs text-muted-foreground">{t(`${k}.staffPay`)}</p>
      </section>

      {isOwner ? (
        <div className="flex justify-end">
          <Button onClick={submit} disabled={!dirty || save.isPending}>
            {t(`${k}.save`)}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t(`${k}.ownerOnly`)}</p>
      )}
    </div>
  );
}

function NumberRow({
  label,
  hint,
  suffix,
  value,
  max,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  suffix: string;
  value: number;
  max: number;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
      <span className="min-w-0">
        <span className="block font-medium">{label}</span>
        <span className="block text-sm text-muted-foreground">{hint}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          max={max}
          value={String(value)}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="w-20 text-right tabular-nums"
        />
        <span className="w-10 text-sm text-muted-foreground">{suffix}</span>
      </span>
    </label>
  );
}

function GiftRow({
  icon: Icon,
  label,
  hint,
  value,
  disabled,
  onChange,
}: {
  icon: typeof Gift;
  label: string;
  hint: string;
  value: number;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5 sm:flex-nowrap sm:px-5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
        <Icon className="size-[18px]" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 basis-[calc(100%-3rem)] sm:basis-auto">
        <span className="block font-medium">{label}</span>
        <span className="block text-sm text-muted-foreground">{value > 0 ? hint : t('bonus.program.giftOff')}</span>
      </span>
      <span className="ml-12 flex shrink-0 items-center gap-2 sm:ml-0">
        <MoneyInput value={String(value)} disabled={disabled} onChange={onChange} className="w-32 text-right" />
        <span className="w-10 text-sm text-muted-foreground">{t('bonus.som')}</span>
      </span>
    </div>
  );
}
