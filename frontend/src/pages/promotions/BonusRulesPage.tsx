import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Gift, Info, Power, Settings2 } from 'lucide-react';
import type { BONUS_LOOK } from '@/components/bonus/bonus-look';
import { BonusTile } from '@/components/bonus/BonusTile';
import { ConfirmDialog, LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  BONUS_LIMITS,
  useBonusProgram,
  useBonusSummary,
  useUpdateBonusProgram,
  type BonusProgram,
  type BonusProgramInput as Draft,
} from '@/modules/bonus';
import { useAuthStore } from '@/stores/auth-store';
import { LoadFailed } from './LoadFailed';

const BONUS_PATH = '/promotions/bonus';

/**
 * «Bonus qoidalari» — «Bonus» sahifasidagi «O'zgartirish» (rahbar 2026-12-24:
 * natija va sozlama alohida). Keshbek, chegara, muddat va sovg'alar.
 * O'zgartirish faqat rahbarga (server ham `@Roles` bilan tekshiradi).
 */
export function BonusRulesPage() {
  const { t } = useTranslation();
  const program = useBonusProgram();
  if (program.isLoading) return <LoadingState />;
  if (!program.data) {
    return (
      <LoadFailed
        title={t('bonus.program.loadTitle')}
        text={t('bonus.program.loadText')}
        onRetry={() => void program.refetch()}
        busy={program.isFetching}
      />
    );
  }
  return <BonusRulesForm initial={program.data} />;
}

const toDraft = ({ enabledAt: _at, cashbackSince: _since, ...rest }: BonusProgram): Draft => rest;

function BonusRulesForm({ initial }: { initial: BonusProgram }) {
  const { t } = useTranslation();
  const isOwner = useAuthStore((s) => s.user?.role) === 'company_admin';
  const summary = useBonusSummary();
  const save = useUpdateBonusProgram();
  const navigate = useNavigate();
  const [saved] = useState<Draft>(() => toDraft(initial));
  const [draft, setDraft] = useState<Draft>(saved);

  const k = 'bonus.program';
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const num = (v: string) => Math.max(0, Math.round(Number(v) || 0));
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const [turningOff, setTurningOff] = useState(false);
  const rangeError = (key: keyof typeof BONUS_LIMITS) => {
    const { min, max } = BONUS_LIMITS[key];
    return draft[key] < min || draft[key] > max
      ? t(`${k}.range`, { min: formatNumber(min), max: formatNumber(max) })
      : null;
  };
  const invalid = (Object.keys(BONUS_LIMITS) as (keyof typeof BONUS_LIMITS)[]).some(rangeError);

  const submit = () =>
    save.mutate(draft, {
      onSuccess: () => {
        appToast.success(`${k}.saved`);
        navigate(BONUS_PATH);
      },
    });

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Settings2}
        back={{ to: BONUS_PATH, label: t('bonus.page.title') }}
        title={t(`${k}.rulesTitle`)}
        description={t(`${k}.description`)}
      />

      <Card className="divide-y divide-border overflow-hidden p-0">
        <div className="flex items-center gap-3 px-4 py-4 sm:px-5">
          <span
            className={cn(
              'grid size-10 shrink-0 place-items-center rounded-xl',
              draft.enabled
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'bg-muted text-muted-foreground',
            )}
          >
            <Power className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t(`${k}.enabled`)}</p>
            <p className="text-sm text-muted-foreground">
              {draft.enabled ? t(`${k}.enabledOn`) : t(`${k}.enabledOff`)}
            </p>
          </div>
          <Switch checked={draft.enabled} disabled={!isOwner} onCheckedChange={(v) => set('enabled', v)} aria-label={t(`${k}.enabled`)} />
        </div>
        <div className={cn('divide-y divide-border', !draft.enabled && 'opacity-60')}>
          <NumberRow
            kind="cashback"
            label={t(`${k}.cashback`)}
            hint={t(`${k}.cashbackHint`)}
            suffix="%"
            value={draft.cashbackPercent}
            error={rangeError('cashbackPercent')}
            disabled={!isOwner}
            onChange={(v) => set('cashbackPercent', num(v))}
          />
          <NumberRow
            kind="maxPay"
            label={t(`${k}.maxPay`)}
            hint={t(`${k}.maxPayHint`)}
            suffix="%"
            value={draft.maxPayPercent}
            error={rangeError('maxPayPercent')}
            disabled={!isOwner}
            onChange={(v) => set('maxPayPercent', num(v))}
          />
          <NumberRow
            kind="valid"
            label={t(`${k}.valid`)}
            hint={t(`${k}.validHint`)}
            suffix={t(`${k}.months`)}
            value={draft.validMonths}
            error={rangeError('validMonths')}
            disabled={!isOwner}
            onChange={(v) => set('validMonths', num(v))}
          />
        </div>
      </Card>

      <section className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Gift className="size-4 text-primary" aria-hidden />
          {t(`${k}.gifts`)}
        </h2>
        <Card className={cn('divide-y divide-border overflow-hidden p-0', !draft.enabled && 'opacity-60')}>
          <GiftRow
            kind="kabinet"
            label={t(`${k}.kabinetGift`)}
            hint={t(`${k}.kabinetGiftHint`)}
            value={draft.kabinetGift}
            error={rangeError('kabinetGift')}
            disabled={!isOwner}
            onChange={(v) => set('kabinetGift', num(v))}
          />
          <GiftRow
            kind="birthday"
            label={t(`${k}.birthdayGift`)}
            hint={t(`${k}.birthdayGiftHint`)}
            value={draft.birthdayGift}
            error={rangeError('birthdayGift')}
            disabled={!isOwner}
            onChange={(v) => set('birthdayGift', num(v))}
          />
        </Card>
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t(`${k}.staffPay`)}
        </p>
      </section>

      {isOwner ? (
        <div className="flex justify-end">
          {/* O'chirish mijozlar ko'rib turgan bonusni yashiradi — avval nima bo'lishi aytiladi. */}
          <Button
            onClick={() => (saved.enabled && !draft.enabled ? setTurningOff(true) : submit())}
            disabled={!dirty || invalid || save.isPending}
          >
            {t(`${k}.save`)}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t(`${k}.ownerOnly`)}</p>
      )}
      <ConfirmDialog
        open={turningOff}
        onOpenChange={setTurningOff}
        title={t(`${k}.offTitle`)}
        description={t(`${k}.offText`, { amount: formatMoney(summary.data?.outstanding ?? 0) })}
        confirmLabel={t(`${k}.offConfirm`)}
        isLoading={save.isPending}
        onConfirm={submit}
      />
    </div>
  );
}

function NumberRow({
  kind,
  label,
  hint,
  suffix,
  value,
  error,
  disabled,
  onChange,
}: {
  kind: keyof typeof BONUS_LOOK;
  label: string;
  hint: string;
  suffix: string;
  value: number;
  error: string | null;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5 sm:flex-nowrap sm:px-5">
      <BonusTile kind={kind} />
      <span className="min-w-0 flex-1 basis-[calc(100%-3.25rem)] sm:basis-auto">
        <span className="block font-medium">{label}</span>
        <span className="block text-sm text-muted-foreground">{hint}</span>
        {error ? <span className="block text-sm text-destructive">{error}</span> : null}
      </span>
      <span className="ml-13 flex shrink-0 items-center gap-2 sm:ml-0">
        <Input
          inputMode="numeric"
          maxLength={3}
          value={String(value)}
          disabled={disabled}
          aria-invalid={!!error}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
          className="w-20 text-right tabular-nums"
        />
        <span className="w-10 text-sm text-muted-foreground">{suffix}</span>
      </span>
    </label>
  );
}

function GiftRow({
  kind,
  label,
  hint,
  value,
  error,
  disabled,
  onChange,
}: {
  kind: keyof typeof BONUS_LOOK;
  label: string;
  hint: string;
  value: number;
  error: string | null;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5 sm:flex-nowrap sm:px-5">
      <BonusTile kind={kind} />
      <span className="min-w-0 flex-1 basis-[calc(100%-3.25rem)] sm:basis-auto">
        <span className="block font-medium">{label}</span>
        <span className="block text-sm text-muted-foreground">{value > 0 ? hint : t('bonus.program.giftOff')}</span>
        {error ? <span className="block text-sm text-destructive">{error}</span> : null}
      </span>
      <span className="ml-13 flex shrink-0 items-center gap-2 sm:ml-0">
        <MoneyInput value={String(value)} disabled={disabled} onChange={onChange} className="w-32 text-right" />
        <span className="w-10 text-sm text-muted-foreground">{t('bonus.som')}</span>
      </span>
    </div>
  );
}
