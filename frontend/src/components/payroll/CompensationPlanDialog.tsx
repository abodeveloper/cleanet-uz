import { useMemo, useState, type ReactNode } from 'react';
import {
  Check,
  Briefcase,
  CalendarClock,
  Coins,
  Layers2,
  Percent,
  Scale,
  Truck,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import {
  LoadingState,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  useCompensationPlan,
  useUpdateCompensationPlan,
  useServiceRates,
  usePayrollSettings,
  rolePayFor,
  type CompensationPlan,
  type CompensationServiceRate,
  type UpdateCompensationPlanInput,
  type WageType,
  type PayModel,
  type ServiceRateRow,
  useBaseRateHistory,
  scheduleHeadlineParts,
} from '@/modules/payroll';
import { addDaysIso, todayIso } from '@/modules/payroll/open-period';
import {
  nextPayoutDay,
  resolvePayoutRhythm,
} from '@/modules/payroll/payout-rhythm';
import { Input } from '@/components/ui/input';
import { BaseRateHistoryBlock } from '@/components/payroll/BaseRateHistoryBlock';
import { roleToneClass } from '@/lib/role-tone';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { normalizeNumberInputValue, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';

type FormState = {
  wageType: WageType;
  /** `'auto'` — «Maosh turiga qarab» (serverga `null`). */
  baseMonthly: string;
  dailyRate: string;
  workRatesEnabled: boolean;
  inheritRates: boolean;
  payModel: PayModel;
  percent: string;
  driverPickupPercent: string;
  driverDeliveryPercent: string;
  operatorCommissionPercent: string;
  operatorPerOrder: string;
  operatorMinOrderAmount: string;
};

/** Birinchi savol: nima uchun haq — ish / oklad / ikkalasi. */
type PayStructure = 'work_only' | 'base_only' | 'base_and_work';

function payStructureOf(form: FormState): PayStructure {
  if (form.wageType === 'none') return 'work_only';
  return form.workRatesEnabled ? 'base_and_work' : 'base_only';
}

function patchPayStructure(
  structure: PayStructure,
  prev: FormState,
): Partial<FormState> {
  if (structure === 'work_only') {
    return { wageType: 'none', workRatesEnabled: true };
  }
  const wageType: WageType =
    prev.wageType === 'daily' ? 'daily' : 'monthly';
  return {
    wageType,
    workRatesEnabled: structure === 'base_and_work',
  };
}

function companyRateForRole(
  row: ServiceRateRow,
  role: string | undefined,
): number {
  if (role === 'packager') return Number(row.packagerRate) || 0;
  if (role === 'on_site_washer') {
    const onSite = Number(row.onSiteWasherRate) || 0;
    return onSite > 0 ? onSite : Number(row.washerRate) || 0;
  }
  return Number(row.washerRate) || 0;
}

function ratesFromPlan(plan: CompensationPlan): {
  wash: Record<string, string>;
  pack: Record<string, string>;
} {
  const wash: Record<string, string> = {};
  const pack: Record<string, string> = {};
  for (const row of plan.serviceRates ?? []) {
    wash[row.serviceId] =
      row.rate > 0 ? normalizeNumberInputValue(row.rate) : '';
    if (row.packRate != null && row.packRate > 0) {
      pack[row.serviceId] = normalizeNumberInputValue(row.packRate);
    }
  }
  return { wash, pack };
}

function formFromPlan(
  plan: CompensationPlan,
  allowWageNone: boolean,
): FormState {
  let wageType = plan.wageType ?? 'none';
  if (!allowWageNone && wageType === 'none') wageType = 'monthly';
  // Reja ustuni asosiy manba; resolved eski serverda bo'sh qolishi mumkin.
  const workRatesOn = plan.workRatesEnabled !== false;
  return {
    wageType,
    baseMonthly: normalizeNumberInputValue(plan.baseMonthly),
    dailyRate: normalizeNumberInputValue(plan.dailyRate),
    workRatesEnabled: wageType === 'none' ? true : workRatesOn,
    inheritRates: plan.inheritRates !== false,
    payModel: plan.payModel ?? plan.resolved?.payModel ?? 'per_unit',
    percent: normalizeNumberInputValue(plan.percent),
    driverPickupPercent: normalizeNumberInputValue(plan.driverPickupPercent),
    driverDeliveryPercent: normalizeNumberInputValue(plan.driverDeliveryPercent),
    operatorCommissionPercent: normalizeNumberInputValue(
      plan.operatorCommissionPercent,
    ),
    operatorPerOrder: normalizeNumberInputValue(plan.operatorPerOrder),
    operatorMinOrderAmount: normalizeNumberInputValue(
      plan.operatorMinOrderAmount,
    ),
  };
}

function ChoiceCard({
  active,
  icon: Icon,
  title,
  hint,
  onClick,
  tone = 'default',
}: {
  active: boolean;
  icon: LucideIcon;
  title: string;
  hint: string;
  onClick: () => void;
  tone?: 'default' | 'work' | 'base' | 'combo';
}) {
  const toneActive = {
    default: 'border-primary/40 bg-primary/10',
    work:
      'border-amber-400/60 bg-gradient-to-br from-amber-50 to-amber-100/60 dark:border-amber-600/50 dark:from-amber-950/40 dark:to-amber-950/20',
    base:
      'border-sky-400/60 bg-gradient-to-br from-sky-50 to-sky-100/50 dark:border-sky-600/45 dark:from-sky-950/40 dark:to-sky-950/20',
    combo:
      'border-primary/50 bg-gradient-to-br from-primary/15 to-primary/5 dark:from-primary/25 dark:to-primary/10',
  }[tone];
  const toneIdle = {
    default: 'border-border/60 bg-muted/20 hover:bg-muted/35',
    work:
      'border-border/60 bg-muted/15 hover:border-amber-300/50 hover:bg-amber-50/40 dark:hover:bg-amber-950/20',
    base:
      'border-border/60 bg-muted/15 hover:border-sky-300/50 hover:bg-sky-50/40 dark:hover:bg-sky-950/20',
    combo:
      'border-border/60 bg-muted/15 hover:border-primary/35 hover:bg-primary/5',
  }[tone];
  const iconActive = {
    default: 'bg-primary text-primary-foreground',
    work: 'bg-amber-500 text-white shadow-sm shadow-amber-500/25',
    base: 'bg-sky-500 text-white shadow-sm shadow-sky-500/25',
    combo: 'bg-primary text-primary-foreground shadow-sm shadow-primary/25',
  }[tone];
  const iconIdle = {
    default: 'bg-primary/10 text-primary',
    work: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
    base: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
    combo: 'bg-primary/12 text-primary',
  }[tone];
  const checkTone = {
    default: 'border-primary bg-primary text-primary-foreground',
    work: 'border-amber-500 bg-amber-500 text-white',
    base: 'border-sky-500 bg-sky-500 text-white',
    combo: 'border-primary bg-primary text-primary-foreground',
  }[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3.5 text-left transition-all duration-200',
        active ? toneActive : toneIdle,
        active && 'shadow-sm',
      )}
    >
      <div
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors',
          active ? iconActive : iconIdle,
        )}
      >
        <Icon className="size-4" strokeWidth={1.75} />
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-semibold leading-snug tracking-tight">
          {title}
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
      </div>
      {active ? (
        <span
          className={cn(
            'flex size-5 shrink-0 items-center justify-center rounded-full border-2',
            checkTone,
          )}
          aria-hidden
        >
          <Check className="size-3 stroke-3" />
        </span>
      ) : null}
    </button>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/60 bg-muted/20">
      {children}
    </div>
  );
}

function PanelHead({
  icon: Icon,
  title,
  hint,
  trailing,
}: {
  icon?: LucideIcon;
  title: string;
  hint?: string;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/50 px-4 py-3.5 dark:border-white/10">
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon ? (
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" strokeWidth={1.75} />
          </span>
        ) : null}
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium leading-snug tracking-tight">
            {title}
          </p>
          {hint ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {hint}
            </p>
          ) : null}
        </div>
      </div>
      {trailing ? <div className="shrink-0 pt-0.5">{trailing}</div> : null}
    </div>
  );
}

function FieldRow({
  label,
  hint,
  suffix,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  suffix?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1 sm:max-w-[55%]">
        <p className="text-sm font-medium leading-snug">{label}</p>
        {hint ? (
          <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
        ) : null}
      </div>
      <div className="relative w-full sm:w-44">
        <MoneyInput
          value={value}
          onChange={onChange}
          className={suffix ? 'pr-12' : undefined}
        />
        {suffix ? (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
            {suffix}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function CompensationPlanDialog({
  workerId,
  workerName,
  open,
  onOpenChange,
}: {
  workerId: string | null;
  workerName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute, formatMonth } = useFormatDate();
  const { roles, serviceUnits } = useLabels();
  const { data, isLoading } = useCompensationPlan(
    open ? (workerId ?? undefined) : undefined,
  );
  const { data: companyRates } = useServiceRates();
  const { data: companySettings } = usePayrollSettings();
  const update = useUpdateCompensationPlan(workerId ?? '');
  const history = useBaseRateHistory(open ? (workerId ?? undefined) : undefined);
  // Asosiy haq QAYSI KUNDAN amal qiladi. Kunlikda kun, oylikda OY —
  // oklad oy birligida o'lchanadi (server ham oy boshiga keltiradi).
  const [effectiveFrom, setEffectiveFrom] = useState(() => todayIso());
  const [rateNote, setRateNote] = useState('');

  // Oylik oklad uchun tanlov atigi ikkita: shu oy yoki keyingi oy.
  const { thisMonthKey, nextMonthKey, thisMonthLabel, nextMonthLabel } =
    useMemo(() => {
      const now = new Date();
      const key = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      return {
        thisMonthKey: key(now),
        nextMonthKey: key(next),
        thisMonthLabel: formatMonth(now.getFullYear(), now.getMonth()),
        nextMonthLabel: formatMonth(next.getFullYear(), next.getMonth()),
      };
    }, [formatMonth]);

  const rateHistory = history.data?.rates ?? [];
  const lastClosed = history.data?.lastClosedPeriodTo ?? null;
  // Tanlangan sana yopilgan kunlarga tushsa — o'sha hujjatlar O'ZGARMAYDI
  // (summa muzlagan). Yangi tarif faqat yopilmagan kunlardan amalda.
  // Buni aytmasak rahbar butun davr qayta hisoblanadi deb o'ylaydi.
  const closedWarning =
    lastClosed && effectiveFrom <= lastClosed
      ? t('compensationPlan.effectiveClosedWarn', {
          closed: formatDateAbsolute(lastClosed),
          next: formatDateAbsolute(addDaysIso(lastClosed, 1)),
        })
      : null;
  const role = data?.workerRole;
  const paySpec = rolePayFor(role);

  const [form, setForm] = useState<FormState | null>(() =>
    data ? formFromPlan(data, paySpec.allowWageNone) : null,
  );

  // HAQ TURI o'zgaryaptimi (kunlik ↔ oylik ↔ faqat ish). Oy tanlash faqat
  // oklad SUMMASI o'zgarganda ma'noli: tur almashsa oy boshi tanlansa
  // o'sha oyda eski tarif bilan ishlangan kunlar qayta hisoblanib ketardi
  // (server ham endi bunday sanani qismaydi).
  const wageTypeChanging = !!form && !!data && form.wageType !== data.wageType;
  const askMonth = !!form && form.wageType === 'monthly' && !wageTypeChanging;

  // AMALDAGI ritm: «Maosh turiga qarab» da maosh turidan (va «faqat ish»
  // uchun korxona sozlamasidan) chiqadi — oynada aynan u ko'rsatiladi.
  const effectiveRhythm = form
    ? resolvePayoutRhythm({
        wageType: form.wageType,
        workOnlyRhythm: companySettings?.workOnlyPayoutRhythm,
      })
    : null;
  // Keyingi to'lov kuni — jadval KORXONADA (`payroll_settings`).
  const nextRhythmDay = effectiveRhythm
    ? nextPayoutDay(effectiveRhythm, todayIso(), {
        weekday: companySettings?.payoutWeekday ?? 1,
        dayOfMonth: companySettings?.payoutDay ?? 5,
      })
    : null;
  const [serviceRateEdits, setServiceRateEdits] = useState<
    Record<string, string>
  >(() => (data ? ratesFromPlan(data).wash : {}));
  const [packRateEdits, setPackRateEdits] = useState<Record<string, string>>(
    () => (data ? ratesFromPlan(data).pack : {}),
  );

  // Faqat ochilganda / xodim almashganda / reja birinchi kelganda to'ldirish.
  // `data` har refetchda yangi reference bo'lsa ham tanlovni qayta yozmasin.
  const planHydrateKey =
    open && workerId ? `${workerId}:${data ? 'ready' : 'loading'}` : 'closed';
  useOnValueChange(planHydrateKey, () => {
    if (!open) {
      setForm(null);
      setServiceRateEdits({});
      setPackRateEdits({});
      return;
    }
    if (!data) return;
    const spec = rolePayFor(data.workerRole);
    setForm(formFromPlan(data, spec.allowWageNone));
    const rates = ratesFromPlan(data);
    setServiceRateEdits(rates.wash);
    setPackRateEdits(rates.pack);
  });

  const set = (patch: Partial<FormState>) =>
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));

  const showUnit = paySpec.unitLabor;
  const showDriver = paySpec.driver;
  const showOperator = paySpec.operator;
  const showWorkRates = showUnit || showDriver || showOperator;
  const dualLabor = paySpec.dualLabor;

  const customUnitRows: CompensationServiceRate[] = (() => {
    if (
      !form ||
      !form.workRatesEnabled ||
      form.inheritRates ||
      form.payModel !== 'per_unit' ||
      !showUnit
    ) {
      return [];
    }
    const fromPlan = data?.serviceRates ?? [];
    if (fromPlan.length) {
      return fromPlan.map((row) => ({
        ...row,
        rate: Number(serviceRateEdits[row.serviceId] ?? row.rate) || 0,
        packRate:
          dualLabor
            ? Number(
                packRateEdits[row.serviceId] ??
                  row.packRate ??
                  row.companyPackRate ??
                  0,
              ) || 0
            : row.packRate,
      }));
    }
    const catalog = (companyRates?.rows ?? []).filter((row) => {
      if (role === 'on_site_washer') {
        return (
          row.fulfillmentScope === 'on_site' || row.fulfillmentScope === 'both'
        );
      }
      return (
        !row.fulfillmentScope ||
        row.fulfillmentScope === 'workshop' ||
        row.fulfillmentScope === 'both'
      );
    });
    return catalog.map((row) => {
      const companyRate = companyRateForRole(row, role);
      const edited = serviceRateEdits[row.serviceId];
      const packEdited = packRateEdits[row.serviceId];
      const companyPack = Number(row.packagerRate) || 0;
      return {
        serviceId: row.serviceId,
        serviceName: row.serviceName,
        unitType: row.unitType,
        companyRate,
        rate:
          edited != null && edited !== ''
            ? Number(edited) || 0
            : companyRate,
        overridden: edited != null && edited !== '',
        ...(dualLabor
          ? {
              companyPackRate: companyPack,
              packRate:
                packEdited != null && packEdited !== ''
                  ? Number(packEdited) || 0
                  : companyPack,
              packOverridden: packEdited != null && packEdited !== '',
            }
          : {}),
      };
    });
  })();

  const companyPercentHint = (raw: string | number | undefined) => {
    const n = Number(raw) || 0;
    if (n <= 0) return undefined;
    return t('compensationPlan.companyPercentHint', {
      rate: formatNumber(n),
    });
  };
  const companyMoneyHint = (raw: string | number | undefined) => {
    const n = Number(raw) || 0;
    if (n <= 0) return undefined;
    return t('compensationPlan.companyMoneyHint', {
      amount: formatNumber(n),
    });
  };

  const companyUnitPercent =
    role === 'packager'
      ? companySettings?.packagerPercent
      : role === 'on_site_washer'
        ? companySettings?.onSiteWasherPercent
        : companySettings?.washerPercent;

  const handleSave = async () => {
    if (!form || !workerId) return;
    const workOnly = form.wageType === 'none' && paySpec.allowWageNone;
    const workRatesOn = workOnly || (showWorkRates && form.workRatesEnabled);
    const customUnit =
      workRatesOn &&
      showUnit &&
      !form.inheritRates &&
      form.payModel === 'per_unit';
    const overrides = customUnit
      ? customUnitRows.flatMap((row) => {
          const washRate =
            Number(
              serviceRateEdits[row.serviceId] ??
                (row.rate > 0 ? row.rate : row.companyRate ?? 0),
            ) || 0;
          const items: {
            serviceId: string;
            rate: number;
            side?: 'wash' | 'pack' | 'on_site';
          }[] = [
            {
              serviceId: row.serviceId,
              rate: washRate,
              side:
                role === 'packager'
                  ? 'pack'
                  : role === 'on_site_washer'
                    ? 'on_site'
                    : 'wash',
            },
          ];
          if (dualLabor) {
            items.push({
              serviceId: row.serviceId,
              rate:
                Number(
                  packRateEdits[row.serviceId] ??
                    row.packRate ??
                    row.companyPackRate ??
                    0,
                ) || 0,
              side: 'pack',
            });
          }
          return items;
        })
      : undefined;

    const payload: UpdateCompensationPlanInput = {
      wageType: workOnly
        ? 'none'
        : form.wageType === 'none'
          ? 'monthly'
          : form.wageType,
      baseMonthly: workOnly
        ? 0
        : form.wageType === 'monthly' ||
            (!paySpec.allowWageNone && form.wageType === 'none')
          ? Number(form.baseMonthly) || 0
          : 0,
      dailyRate: workOnly
        ? 0
        : form.wageType === 'daily'
          ? Number(form.dailyRate) || 0
          : 0,
      workRatesEnabled: workRatesOn,
      inheritRates: workRatesOn ? form.inheritRates : true,
      percent: Number(form.percent) || 0,
      serviceRateOverrides: overrides,
      driverPickupPercent: Number(form.driverPickupPercent) || 0,
      driverDeliveryPercent: Number(form.driverDeliveryPercent) || 0,
      operatorCommissionPercent: Number(form.operatorCommissionPercent) || 0,
      operatorPerOrder: Number(form.operatorPerOrder) || 0,
      operatorMinOrderAmount: Number(form.operatorMinOrderAmount) || 0,
      baseEffectiveFrom: effectiveFrom || undefined,
      baseRateNote: rateNote.trim() || undefined,
    };
    if (workRatesOn && !form.inheritRates && form.payModel) {
      payload.payModel = form.payModel;
    } else if (!workRatesOn || form.inheritRates) {
      payload.payModel = null;
    }
    await update.mutateAsync(payload);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('compensationPlan.title')}</DialogTitle>
          {/* «Ism | Rol» — bitta qatorda, ajratgich «|» so'nik (hisob
              sahifasidagi ajratgich bilan bir xil). */}
          <DialogDescription asChild>
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-medium text-foreground">{workerName}</span>
              {role ? (
                <>
                  <span aria-hidden className="text-muted-foreground/50">
                    |
                  </span>
                  <span
                    className={`inline-flex w-max rounded-full px-2 py-0.5 text-[11px] font-medium ${roleToneClass(role)}`}
                  >
                    {roles[role] ?? role}
                  </span>
                </>
              ) : null}
            </p>
          </DialogDescription>
        </DialogHeader>

        {isLoading || !form ? (
          <DialogBody>
            <LoadingState bare />
          </DialogBody>
        ) : (
          <>
            <DialogBody className="space-y-4">
              {showWorkRates ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">
                    {t('compensationPlan.payStructure')}
                  </p>
                  <div className="grid gap-2.5">
                    {paySpec.allowWageNone ? (
                      <ChoiceCard
                        active={payStructureOf(form) === 'work_only'}
                        icon={Briefcase}
                        tone="work"
                        title={t('compensationPlan.payModeWorkOnly')}
                        hint={t('compensationPlan.payModeWorkOnlyHint')}
                        onClick={() =>
                          set(patchPayStructure('work_only', form))
                        }
                      />
                    ) : null}
                    <ChoiceCard
                      active={payStructureOf(form) === 'base_only'}
                      icon={Wallet}
                      tone="base"
                      title={t('compensationPlan.payModeBaseOnly')}
                      hint={t('compensationPlan.payModeBaseOnlyHint')}
                      onClick={() =>
                        set(patchPayStructure('base_only', form))
                      }
                    />
                    <ChoiceCard
                      active={payStructureOf(form) === 'base_and_work'}
                      icon={Layers2}
                      tone="combo"
                      title={t('compensationPlan.payModeBaseAndWork')}
                      hint={t('compensationPlan.payModeBaseAndWorkHint')}
                      onClick={() =>
                        set(patchPayStructure('base_and_work', form))
                      }
                    />
                  </div>
                  {payStructureOf(form) === 'base_only' ? (
                    <p className="rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                      {t('compensationPlan.workRatesOffWarn')}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {form.wageType !== 'none' ? (
                <Panel>
                  <PanelHead
                    icon={Wallet}
                    title={t('compensationPlan.basePeriod')}
                    hint={t('compensationPlan.basePeriodHint')}
                  />
                  <div className="space-y-0 divide-y divide-border/50 dark:divide-white/10">
                    <div className="px-4 py-3.5">
                      <div className={segmentTabsShell}>
                        <Tabs
                          value={
                            form.wageType === 'daily' ? 'daily' : 'monthly'
                          }
                          onValueChange={(v) =>
                            set({ wageType: v as 'monthly' | 'daily' })
                          }
                        >
                          <TabsList className={segmentTabsList}>
                            <TabsTrigger
                              value="monthly"
                              className={segmentTabsTrigger}
                            >
                              {t('compensationPlan.monthly')}
                            </TabsTrigger>
                            <TabsTrigger
                              value="daily"
                              className={segmentTabsTrigger}
                            >
                              {t('compensationPlan.daily')}
                            </TabsTrigger>
                          </TabsList>
                        </Tabs>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                        {form.wageType === 'daily'
                          ? t('compensationPlan.dailyHint')
                          : t('compensationPlan.monthlyHint')}
                      </p>
                    </div>
                    {form.wageType === 'monthly' ? (
                      <FieldRow
                        label={t('compensationPlan.baseMonthly')}
                        suffix="so'm"
                        value={form.baseMonthly}
                        onChange={(v) => set({ baseMonthly: v })}
                      />
                    ) : (
                      <FieldRow
                        label={t('compensationPlan.dailyRate')}
                        suffix="so'm"
                        value={form.dailyRate}
                        onChange={(v) => set({ dailyRate: v })}
                      />
                    )}

                    {/* QAYSI KUNDAN amal qiladi. Oklad SUMMASI o'zgarganda
                        oy birligida o'lchanadi, shuning uchun u yerda kun
                        emas OY so'raladi; kunlik tarif esa aynan kun
                        bo'yicha — o'rtada o'zgarishi odatiy hol.

                        HAQ TURI o'zgarayotgan bo'lsa (kunlik ↔ oylik) OY
                        so'rash xato javob berardi: oy boshi tanlansa o'sha
                        oyda ESKI tarif bilan ishlangan kunlar qayta
                        hisoblanib, xodim ishlab bo'lgan puli yo'qolardi.
                        Shuning uchun u yerda ham KUN so'raladi. */}
                    <div className="space-y-1.5 border-t border-border/50 px-4 py-3.5">
                      <label className="block text-xs font-medium text-muted-foreground">
                        {askMonth
                          ? t('compensationPlan.effectiveMonth')
                          : t('compensationPlan.effectiveDay')}
                      </label>
                      {askMonth ? (
                        // Oylikda tanlov ATIGI IKKITA: shu oy yoki keyingi
                        // oy. O'tgan oylar ko'rsatilmaydi — ular allaqachon
                        // yopilgan davrlarga tegadi, lekin hujjatlarni
                        // o'zgartirmaydi, ya'ni tanlash ma'nosiz. Shuning
                        // uchun ro'yxat emas, yuqoridagi «Oylik / Kunlik»
                        // bilan bir xil segment tugmalari.
                        <div className={segmentTabsShell}>
                          <Tabs
                            value={
                              effectiveFrom.slice(0, 7) === thisMonthKey
                                ? 'this'
                                : 'next'
                            }
                            onValueChange={(v) =>
                              setEffectiveFrom(
                                `${v === 'this' ? thisMonthKey : nextMonthKey}-01`,
                              )
                            }
                          >
                            <TabsList className={segmentTabsList}>
                              <TabsTrigger
                                value="this"
                                className={segmentTabsTrigger}
                              >
                                {t('compensationPlan.effectiveThisMonth', {
                                  month: thisMonthLabel,
                                })}
                              </TabsTrigger>
                              <TabsTrigger
                                value="next"
                                className={segmentTabsTrigger}
                              >
                                {t('compensationPlan.effectiveNextMonth', {
                                  month: nextMonthLabel,
                                })}
                              </TabsTrigger>
                            </TabsList>
                          </Tabs>
                        </div>
                      ) : (
                        <Input
                          type="date"
                          value={effectiveFrom}
                          onChange={(e) => {
                            if (!e.target.value) return;
                            setEffectiveFrom(e.target.value);
                          }}
                        />
                      )}
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {wageTypeChanging
                          ? t('compensationPlan.effectiveSwitchHint')
                          : t('compensationPlan.effectiveHint')}
                      </p>
                      {closedWarning ? (
                        <p className="rounded-lg bg-amber-500/10 px-2.5 py-2 text-xs leading-relaxed text-amber-900 dark:text-amber-100">
                          {closedWarning}
                        </p>
                      ) : null}
                      <Input
                        placeholder={t('compensationPlan.effectiveNote')}
                        value={rateNote}
                        onChange={(e) => setRateNote(e.target.value)}
                      />
                    </div>

                    {/* Tarix — kartadagi AYNAN o'sha renderer
                        (`BaseRateHistoryBlock`). Ilgari bu yerda xom
                        ro'yxat turardi: «24.09.2026 · Kunlik 100 000» —
                        ya'ni NIMADAN nimaga o'zgargani aytilmasdi, va
                        kartada bu blok umuman yo'q edi. Ikki joyda ikki
                        ko'rinish bo'lsa ular ajralib ketardi. */}
                    <div className="border-t border-border/50 px-4 py-3.5">
                      <BaseRateHistoryBlock rows={rateHistory} />
                    </div>
                  </div>
                </Panel>
              ) : null}

              {/* TO'LOV JADVALI — tanlov emas, maosh turining natijasi:
                  kunlik — istalgan kuni, oylik — oyda bir marta (undan
                  oldingisi avans), ish bo'yicha — korxona jadvali. */}
              {(() => {
                // Blok boshqa bo'limlar bilan BIR XIL: sarlavha + ostida izoh,
                // ma'lumotlar esa tanada yorliq/qiymat qatorlari bo'lib turadi.
                // Ilgari jadval o'ng chekkada (sarlavha yonida) turar va bu
                // bo'lim qolganlaridan ajralib ko'rinardi.
                const { head, rest } = scheduleHeadlineParts(
                  effectiveRhythm
                    ? t(`compensationPlan.schedule.headline.${effectiveRhythm}`, {
                        weekday: t(
                          `payrollSettings.weekday.${companySettings?.payoutWeekday ?? 1}`,
                        ),
                        day: companySettings?.payoutDay ?? 5,
                      })
                    : '',
                );
                const explain =
                  form.wageType === 'none'
                    ? t('compensationPlan.schedule.explain.work')
                    : effectiveRhythm === 'daily'
                      ? t('compensationPlan.schedule.explain.daily')
                      : t('compensationPlan.schedule.explain.monthly');
                return (
                  <Panel>
                    <PanelHead
                      icon={CalendarClock}
                      title={t('compensationPlan.payoutRhythm')}
                      hint={explain}
                    />
                    <div className="divide-y divide-border/50 dark:divide-white/10">
                      <div className="flex items-center justify-between gap-3 px-4 py-3">
                        <p className="text-sm font-medium leading-snug">
                          {t('payroll.accounts.payDialog.payday')}
                        </p>
                        <p className="min-w-0 text-right text-sm font-semibold leading-snug">
                          {head}
                          {rest ? (
                            <span className="font-medium text-muted-foreground">
                              {' · '}
                              {rest}
                            </span>
                          ) : null}
                        </p>
                      </div>
                      {nextRhythmDay && effectiveRhythm !== 'daily' ? (
                        <div className="flex items-center justify-between gap-3 px-4 py-3">
                          <p className="text-sm font-medium leading-snug">
                            {t('compensationPlan.schedule.next')}
                          </p>
                          <p className="text-right text-sm font-semibold tabular-nums text-primary">
                            {formatDateAbsolute(nextRhythmDay)}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </Panel>
                );
              })()}

              {showWorkRates &&
              (form.wageType === 'none' || form.workRatesEnabled) ? (
                <Panel>
                  <PanelHead
                    icon={showDriver ? Truck : Scale}
                    title={t('compensationPlan.ratesTitle')}
                    hint={
                      form.inheritRates
                        ? t('compensationPlan.ratesCompanyHint')
                        : t('compensationPlan.ratesCustomHint')
                    }
                  />
                  <div className="border-b border-border/50 px-4 py-2.5 dark:border-white/10">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {t('payBreakdown.completedOnlyNote')}
                    </p>
                  </div>
                  <div className="space-y-0 divide-y divide-border/50 dark:divide-white/10">
                    <div className="flex items-start justify-between gap-3 px-4 py-3.5">
                      <div className="min-w-0 space-y-1 pr-2">
                        <p className="text-sm font-medium leading-snug">
                          {t('compensationPlan.inheritRates')}
                        </p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {t('compensationPlan.inheritRatesHint')}
                        </p>
                      </div>
                      <Switch
                        className="mt-0.5 shrink-0"
                        checked={form.inheritRates}
                        onCheckedChange={(v) => {
                          set({ inheritRates: v });
                          if (
                            !v &&
                            Object.keys(serviceRateEdits).length === 0 &&
                            companyRates?.rows?.length
                          ) {
                            const next: Record<string, string> = {};
                            const packNext: Record<string, string> = {};
                            for (const row of companyRates.rows) {
                              const rate = companyRateForRole(row, role);
                              if (rate > 0) {
                                next[row.serviceId] =
                                  normalizeNumberInputValue(rate);
                              }
                              if (dualLabor && Number(row.packagerRate) > 0) {
                                packNext[row.serviceId] =
                                  normalizeNumberInputValue(row.packagerRate);
                              }
                            }
                            setServiceRateEdits(next);
                            if (dualLabor) setPackRateEdits(packNext);
                          }
                        }}
                        aria-label={t('compensationPlan.inheritRates')}
                      />
                    </div>

                    {!form.inheritRates && showUnit ? (
                      <div className="space-y-3 px-4 py-3.5">
                        <div className="grid gap-2.5">
                          <ChoiceCard
                            active={form.payModel === 'per_unit'}
                            icon={Coins}
                            title={t('payrollSettings.model.perUnit')}
                            hint={t('payrollSettings.model.perUnitHint')}
                            onClick={() => set({ payModel: 'per_unit' })}
                          />
                          <ChoiceCard
                            active={form.payModel === 'percent'}
                            icon={Percent}
                            title={t('payrollSettings.model.percent')}
                            hint={t('payrollSettings.model.percentHint')}
                            onClick={() => set({ payModel: 'percent' })}
                          />
                        </div>
                        {form.payModel === 'percent' ? (
                          <div className="space-y-1.5">
                            <p className="text-xs font-medium text-muted-foreground">
                              {dualLabor
                                ? t('compensationPlan.percentWash')
                                : t('compensationPlan.percent')}
                            </p>
                            {companyPercentHint(companyUnitPercent) ? (
                              <p className="text-[11px] text-muted-foreground">
                                {companyPercentHint(companyUnitPercent)}
                              </p>
                            ) : null}
                            <div className="relative">
                              <MoneyInput
                                value={form.percent}
                                onChange={(v) => set({ percent: v })}
                                className="pr-12"
                              />
                              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
                                %
                              </span>
                            </div>
                            {dualLabor ? (
                              <p className="text-[11px] leading-relaxed text-muted-foreground">
                                {t('compensationPlan.percentPackHint')}
                              </p>
                            ) : null}
                          </div>
                        ) : customUnitRows.length === 0 ? (
                          <p className="rounded-lg border border-border/50 bg-background/60 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                            {t('compensationPlan.unitRatesEmpty')}
                          </p>
                        ) : (
                          <div className="space-y-2">
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {dualLabor
                                ? t('compensationPlan.unitRatesDualHint')
                                : t('compensationPlan.unitRatesCustomHint')}
                            </p>
                            <div className="divide-y divide-border/50 overflow-hidden rounded-lg border border-border/50 dark:divide-white/10">
                              {customUnitRows.map((row) => {
                                const unit =
                                  serviceUnits[row.unitType] ?? row.unitType;
                                const value =
                                  serviceRateEdits[row.serviceId] ??
                                  (row.rate > 0
                                    ? normalizeNumberInputValue(row.rate)
                                    : '');
                                const packValue =
                                  packRateEdits[row.serviceId] ??
                                  (row.packRate != null && row.packRate > 0
                                    ? normalizeNumberInputValue(row.packRate)
                                    : '');
                                return (
                                  <div
                                    key={row.serviceId}
                                    className="space-y-2 px-3 py-2.5"
                                  >
                                    <p className="truncate text-sm font-medium">
                                      {row.serviceName}
                                    </p>
                                    <div
                                      className={cn(
                                        'grid gap-2',
                                        dualLabor
                                          ? 'sm:grid-cols-2'
                                          : 'sm:grid-cols-1',
                                      )}
                                    >
                                      <div className="space-y-1">
                                        {dualLabor ? (
                                          <p className="text-[11px] text-muted-foreground">
                                            {t('compensationPlan.sideWash')}
                                            {row.companyRate != null &&
                                            row.companyRate > 0
                                              ? ` · ${t(
                                                  'compensationPlan.companyRateHint',
                                                  {
                                                    rate: formatNumber(
                                                      row.companyRate,
                                                    ),
                                                    unit,
                                                  },
                                                )}`
                                              : ''}
                                          </p>
                                        ) : row.companyRate != null &&
                                          row.companyRate > 0 ? (
                                          <p className="text-[11px] text-muted-foreground">
                                            {t(
                                              'compensationPlan.companyRateHint',
                                              {
                                                rate: formatNumber(
                                                  row.companyRate,
                                                ),
                                                unit,
                                              },
                                            )}
                                          </p>
                                        ) : null}
                                        <div className="relative">
                                          <MoneyInput
                                            value={value}
                                            onChange={(v) =>
                                              setServiceRateEdits((prev) => ({
                                                ...prev,
                                                [row.serviceId]: v,
                                              }))
                                            }
                                            className="pr-14"
                                          />
                                          <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[11px] text-muted-foreground">
                                            /{unit}
                                          </span>
                                        </div>
                                      </div>
                                      {dualLabor ? (
                                        <div className="space-y-1">
                                          <p className="text-[11px] text-muted-foreground">
                                            {t('compensationPlan.sidePack')}
                                            {row.companyPackRate != null &&
                                            row.companyPackRate > 0
                                              ? ` · ${t(
                                                  'compensationPlan.companyRateHint',
                                                  {
                                                    rate: formatNumber(
                                                      row.companyPackRate,
                                                    ),
                                                    unit,
                                                  },
                                                )}`
                                              : ''}
                                          </p>
                                          <div className="relative">
                                            <MoneyInput
                                              value={packValue}
                                              onChange={(v) =>
                                                setPackRateEdits((prev) => ({
                                                  ...prev,
                                                  [row.serviceId]: v,
                                                }))
                                              }
                                              className="pr-14"
                                            />
                                            <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[11px] text-muted-foreground">
                                              /{unit}
                                            </span>
                                          </div>
                                        </div>
                                      ) : null}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : null}

                    {!form.inheritRates && showDriver ? (
                      <div className="divide-y divide-border/50 dark:divide-white/10">
                        <FieldRow
                          label={t('payrollSettings.driverPickup')}
                          hint={companyPercentHint(
                            companySettings?.driverPickupPercent,
                          )}
                          suffix="%"
                          value={form.driverPickupPercent}
                          onChange={(v) => set({ driverPickupPercent: v })}
                        />
                        <FieldRow
                          label={t('payrollSettings.driverDelivery')}
                          hint={companyPercentHint(
                            companySettings?.driverDeliveryPercent,
                          )}
                          suffix="%"
                          value={form.driverDeliveryPercent}
                          onChange={(v) => set({ driverDeliveryPercent: v })}
                        />
                      </div>
                    ) : null}

                    {showOperator ? (
                      <div className="divide-y divide-border/50 dark:divide-white/10">
                        {!form.inheritRates ? (
                          <>
                            <FieldRow
                              label={t('payrollSettings.operatorCommission')}
                              hint={companyPercentHint(
                                companySettings?.operatorCommissionPercent,
                              )}
                              suffix="%"
                              value={form.operatorCommissionPercent}
                              onChange={(v) =>
                                set({ operatorCommissionPercent: v })
                              }
                            />
                            <FieldRow
                              label={t('payrollSettings.operatorPerOrder')}
                              hint={companyMoneyHint(
                                companySettings?.operatorPerOrder,
                              )}
                              suffix="so'm"
                              value={form.operatorPerOrder}
                              onChange={(v) => set({ operatorPerOrder: v })}
                            />
                            <FieldRow
                              label={t('compensationPlan.minOrderAmount')}
                              hint={[
                                companyMoneyHint(
                                  companySettings?.operatorMinOrderAmount,
                                ),
                                t('compensationPlan.minOrderAmountHint'),
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                              suffix="so'm"
                              value={form.operatorMinOrderAmount}
                              onChange={(v) =>
                                set({ operatorMinOrderAmount: v })
                              }
                            />
                          </>
                        ) : (
                          <p className="px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                            {t('compensationPlan.ratesCompanyHint')}
                          </p>
                        )}
                      </div>
                    ) : null}
                  </div>
                </Panel>
              ) : null}
            </DialogBody>

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.actions.cancel')}
              </Button>
              <Button onClick={handleSave} disabled={update.isPending}>
                {update.isPending
                  ? t('common.actions.saving')
                  : t('common.actions.save')}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
