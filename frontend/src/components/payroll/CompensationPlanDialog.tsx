import { useState, type ReactNode } from 'react';
import {
  Check,
  Briefcase,
  CalendarCheck2,
  CalendarDays,
  Layers2,
  Scale,
  Truck,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { appToast } from '@/lib/app-toast';
import {
  LoadingState,
  InfoCallout,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { Switch } from '@/components/ui/switch';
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
  CALENDAR_DAYS_PER_MONTH,
  type RolePaySpec,
  type CompensationPlan,
  type CompensationServiceRate,
  type UpdateCompensationPlanInput,
  type WageType,
  type ServiceRateRow,
  useBaseRateHistory,
  DEFAULT_RATE_EFFECTIVE,
  isPlanWorkRateReduced,
  planWorkRateKey,
  rateEffectiveValue,
  useRateCorrectable,
  useRateChanges,
  describeRateChanges,
  type RateEffectiveState,
} from '@/modules/payroll';
import { RateEffectivePicker } from './RateEffectivePicker';
import { useRateChangeToast } from './PendingRateChanges';
import { UpcomingPlanChange } from './UpcomingPlanChange';
import { addDaysIso, todayIso } from '@/modules/payroll/open-period';
import { toDateLocalValue } from '@/lib/format-date';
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
  driverPickupPercent: string;
  driverDeliveryPercent: string;
  driverPickupFee: string;
  driverDeliveryFee: string;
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

type DailyMode = 'daily_fixed' | 'daily';
const isDailyMode = (w: string): w is DailyMode =>
  w === 'daily_fixed' || w === 'daily';

/**
 * Rolning ODATIY kunlik rejimi (`role-pay.ts` → `wageTypes` dagi birinchi
 * kunlik): sex va maydonda «faqat ishlagan kuni», ofisda «har kuni».
 * Oklad (oylik) YO'Q — hammada kunlik stavka, rahbar faqat QACHON
 * yozilishini tanlaydi.
 */
function baseWageOf(spec: RolePaySpec): DailyMode {
  return (spec.wageTypes.find(isDailyMode) as DailyMode | undefined) ?? 'daily_fixed';
}

function patchPayStructure(
  structure: PayStructure,
  spec: RolePaySpec,
  current: WageType,
): Partial<FormState> {
  if (structure === 'work_only') {
    return { wageType: 'none', workRatesEnabled: true };
  }
  return {
    // Rejim tanlangan bo'lsa saqlanadi — tuzilmani almashtirish uni
    // odatiyga qaytarib yubormasin.
    wageType: isDailyMode(current) ? current : baseWageOf(spec),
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

function formFromPlan(plan: CompensationPlan, spec: RolePaySpec): FormState {
  let wageType: WageType = plan.wageType ?? 'none';
  let dailyRate = normalizeNumberInputValue(plan.dailyRate);
  // Eski oklad — «har kuni» stavkaga (÷ 30, server migratsiyasi bilan bir
  // qoida): oyna uni hech qachon «oylik» deb ko'rsatmaydi.
  if (wageType === 'monthly') {
    dailyRate = String(Math.round((Number(plan.baseMonthly) || 0) / CALENDAR_DAYS_PER_MONTH));
    wageType = 'daily_fixed';
  }
  // Rolga ruxsat etilmagan tur — rolning odatiy turiga (server ham faqat
  // ruxsat etilganini qabul qiladi).
  if (!spec.wageTypes.includes(wageType)) wageType = baseWageOf(spec);
  // SOZLANMAGAN, stavkasiz reja — «faqat ish bo'yicha». Eski korxonalarda
  // tizim bunday qatorni kunlik tur bilan yozgan (backend endi
  // `initialWageType`); u «Asosiy maosh va ish» bo'lib ochilar, «Saqlash»
  // esa 0 stavka tufayli o'chiq turardi.
  if (
    !plan.configuredAt &&
    !(Number(dailyRate) > 0) &&
    spec.wageTypes.includes('none')
  ) {
    wageType = 'none';
  }
  // Reja ustuni asosiy manba; resolved eski serverda bo'sh qolishi mumkin.
  const workRatesOn = plan.workRatesEnabled !== false;
  return {
    wageType,
    baseMonthly: '0',
    dailyRate,
    workRatesEnabled: wageType === 'none' ? true : workRatesOn,
    inheritRates: plan.inheritRates !== false,
    driverPickupPercent: normalizeNumberInputValue(plan.driverPickupPercent),
    driverDeliveryPercent: normalizeNumberInputValue(plan.driverDeliveryPercent),
    driverPickupFee: normalizeNumberInputValue(plan.driverPickupFee ?? 0),
    driverDeliveryFee: normalizeNumberInputValue(plan.driverDeliveryFee ?? 0),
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
  compact = false,
}: {
  active: boolean;
  icon: LucideIcon;
  title: string;
  hint: string;
  onClick: () => void;
  tone?: 'default' | 'work' | 'base' | 'combo';
  /** Yonma-yon ikki karta uchun — ixchamroq, ikonka tepada. */
  compact?: boolean;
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
        'relative flex w-full rounded-2xl border text-left transition-all duration-200',
        compact
          ? 'flex-col items-start gap-2.5 px-3.5 py-3'
          : 'items-center gap-3 px-3.5 py-3.5',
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
            compact && 'absolute right-3 top-3',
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
  const { formatDateAbsolute } = useFormatDate();
  const { roles, serviceUnits } = useLabels();
  const { data: rawPlan, isLoading: planLoading } = useCompensationPlan(
    open ? (workerId ?? undefined) : undefined,
  );
  const pendingQuery = useRateChanges(
    workerId ?? undefined,
    open && !!workerId,
  );
  // Forma — BUGUNGI shart. Kelgusi shart turganda forma ko'rsatilmaydi
  // (`upcomingDay`): xodimda bir vaqtda BITTA kelgusi shart.
  const data = rawPlan;
  const { data: companyRates } = useServiceRates();
  const { data: companySettings } = usePayrollSettings();
  const update = useUpdateCompensationPlan(workerId ?? '');
  const history = useBaseRateHistory(open ? (workerId ?? undefined) : undefined);
  const isLoading = planLoading || pendingQuery.isLoading || history.isLoading;
  // Kelgusi shart kuni: asosiy maosh tarixi (kelajak sanasi) yoki
  // rejalashtirilgan ish tarifi. Bor bo'lsa oyna formani emas, shu shartni
  // va «Bekor qilish» ni ko'rsatadi — ustiga ikkinchi shart qo'yilmaydi
  // (server ham rad etadi).
  const upcomingDay = (() => {
    const today = todayIso();
    return (
      [
        ...(history.data?.rates ?? [])
          .map((r) => r.effectiveFrom)
          .filter((d) => d > today),
        ...(pendingQuery.data ?? [])
          .filter((r) => r.source === 'plan' && r.status === 'scheduled')
          .map((r) => toDateLocalValue(r.effectiveAt)),
      ].sort()[0] ?? null
    );
  })();
  const [rateNote, setRateNote] = useState('');
  // ISH tarifi qachondan amal qiladi — asosiy maoshning sanasidan alohida.
  const [rateEffective, setRateEffective] = useState<RateEffectiveState>(
    DEFAULT_RATE_EFFECTIVE,
  );
  const rateToast = useRateChangeToast();

  const rateHistory = history.data?.rates ?? [];
  const hasRateHistory = describeRateChanges(rateHistory).some((c) => !c.initial);
  const role = data?.workerRole;
  const paySpec = rolePayFor(role);

  const [form, setForm] = useState<FormState | null>(() =>
    data ? formFromPlan(data, paySpec) : null,
  );

  const [serviceRateEdits, setServiceRateEdits] = useState<
    Record<string, string>
  >(() => (data ? ratesFromPlan(data).wash : {}));
  const [packRateEdits, setPackRateEdits] = useState<Record<string, string>>(
    () => (data ? ratesFromPlan(data).pack : {}),
  );

  // Faqat ochilganda / xodim almashganda / reja birinchi kelganda to'ldirish.
  // `data` har refetchda yangi reference bo'lsa ham tanlovni qayta yozmasin.
  const planHydrateKey =
    open && workerId
      ? // Kelgusi shart bekor qilinsa forma BUGUNGI holat bilan qayta
        // to'ldiriladi — aks holda qulf ochilgach eski qiymat qolardi.
        `${workerId}:${data && !pendingQuery.isLoading && !history.isLoading ? 'ready' : 'loading'}:${upcomingDay ?? 'none'}:${data?.wageType}:${data?.dailyRate}:${data?.workRatesEnabled}`
      : 'closed';
  useOnValueChange(planHydrateKey, () => {
    if (!open) {
      setForm(null);
      setServiceRateEdits({});
      setPackRateEdits({});
      setRateEffective(DEFAULT_RATE_EFFECTIVE);
      return;
    }
    if (!data) return;
    const spec = rolePayFor(data.workerRole);
    setForm(formFromPlan(data, spec));
    setRateEffective(DEFAULT_RATE_EFFECTIVE);
    setRateNote('');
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
  const dualLabor = paySpec.dualLabor || Boolean(data?.dualLabor);
  // Ikkala ishda birinchi ustun DOIM yuvish — lavozimi qadoqlovchi bo'lsa ham.
  const mainRateRole = dualLabor ? 'washer' : role;

  // Ish tarifi qatorlari — HOLAT argumentdan: boshlang'ich reja bilan
  // joriy formani bitta qoida bilan solishtirish uchun (`buildPayload`).
  const unitRowsFor = (
    f: FormState | null,
    washEdits: Record<string, string>,
    packEdits: Record<string, string>,
  ): CompensationServiceRate[] => {
    if (
      !f ||
      !f.workRatesEnabled ||
      f.inheritRates ||
      !showUnit
    ) {
      return [];
    }
    const fromPlan = data?.serviceRates ?? [];
    if (fromPlan.length) {
      return fromPlan.map((row) => ({
        ...row,
        rate: Number(washEdits[row.serviceId] ?? row.rate) || 0,
        packRate:
          dualLabor
            ? Number(
                packEdits[row.serviceId] ??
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
      const companyRate = companyRateForRole(row, mainRateRole);
      const edited = washEdits[row.serviceId];
      const packEdited = packEdits[row.serviceId];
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
  };
  const customUnitRows = unitRowsFor(form, serviceRateEdits, packRateEdits);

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

  const buildPayload = (
    f: FormState,
    washEdits: Record<string, string>,
    packEdits: Record<string, string>,
  ): UpdateCompensationPlanInput => {
    const workOnly =
      f.wageType === 'none' && paySpec.wageTypes.includes('none');
    const baseWage = isDailyMode(f.wageType) ? f.wageType : baseWageOf(paySpec);
    const workRatesOn = workOnly || (showWorkRates && f.workRatesEnabled);
    const customUnit = workRatesOn && showUnit && !f.inheritRates;
    const overrides = customUnit
      ? unitRowsFor(f, washEdits, packEdits).flatMap((row) => {
          const washRate =
            Number(
              washEdits[row.serviceId] ??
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
                mainRateRole === 'packager'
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
                  packEdits[row.serviceId] ??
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
      wageType: workOnly ? 'none' : baseWage,
      baseMonthly: 0,
      dailyRate: workOnly ? 0 : Number(f.dailyRate) || 0,
      workRatesEnabled: workRatesOn,
      inheritRates: workRatesOn ? f.inheritRates : true,
      serviceRateOverrides: overrides,
      driverPickupPercent: Number(f.driverPickupPercent) || 0,
      driverDeliveryPercent: Number(f.driverDeliveryPercent) || 0,
      driverPickupFee: Number(f.driverPickupFee) || 0,
      driverDeliveryFee: Number(f.driverDeliveryFee) || 0,
      operatorCommissionPercent: Number(f.operatorCommissionPercent) || 0,
      operatorPerOrder: Number(f.operatorPerOrder) || 0,
      operatorMinOrderAmount: Number(f.operatorMinOrderAmount) || 0,
      baseRateNote: rateNote.trim() || undefined,
    };
    return payload;
  };

  // Ish TARIFI o'zgardimi — faqat shunda «Qachondan» so'raladi. Asosiy
  // maoshning o'z sanasi yuqorida (oklad oy birligida o'lchanadi).
  const initialPayload =
    data && form
      ? buildPayload(
          formFromPlan(data, paySpec),
          ratesFromPlan(data).wash,
          ratesFromPlan(data).pack,
        )
      : null;
  const currentPayload = form
    ? buildPayload(form, serviceRateEdits, packRateEdits)
    : null;
  const workDirty =
    !!initialPayload &&
    !!currentPayload &&
    planWorkRateKey(initialPayload) !== planWorkRateKey(currentPayload);
  const workReduced =
    workDirty && isPlanWorkRateReduced(initialPayload!, currentPayload!);
  // Asosiy maosh (turi yoki stavkasi) o'zgardimi.
  const baseDirty =
    !!initialPayload &&
    !!currentPayload &&
    (initialPayload.wageType !== currentPayload.wageType ||
      Number(initialPayload.dailyRate) !== Number(currentPayload.dailyRate));
  // «Qachondan» — BITTA savol, BITTA joyda (oyna pastida), nima o'zgarganidan
  // qat'i nazar. Ilgari faqat asosiy maosh o'zgarsa stavka ostida sana
  // maydoni, ish tarifi ham o'zgarsa pastda «Hozirdan/Ertadan/Sanadan»
  // chiqardi — bitta savol ikki joyda ikki xil (foydalanuvchi: «tushunarsiz»).
  const anyDirty = workDirty || baseDirty;
  // «Hozirdan» pasaytirish faqat bugungi tarifni tuzatishda — server aytadi.
  const correctable =
    useRateCorrectable('plan', {
      workerId: workerId ?? undefined,
      enabled: !!workerId && workReduced,
    })
      .data ?? false;

  // Ish tarifi ham o'zgarsa «qachondan» BITTA savol: asosiy maoshning
  // sanasi pastdagi tanlovdan olinadi. Ilgari ikkita alohida sana bor edi
  // («Faqat ish» → «Asosiy maosh»: maosh 27-dan, ish haqi 29-dan to'xtaydi)
  // va oradagi kunlarda xodim ikkalasini ham olardi — foydalanuvchi «nega
  // ikkita qaysi kundan?» deb so'ragan.
  const unifiedDay =
    rateEffective.mode === 'now'
      ? todayIso()
      : rateEffective.mode === 'tomorrow'
        ? addDaysIso(todayIso(), 1)
        : rateEffective.date || addDaysIso(todayIso(), 1);

  // TO'LOV SHAKLI o'zgaryaptimi (faqat ish ↔ asosiy maosh ↔ ikkalasi).
  // Bunday o'zgarishni «tarif pasaymoqda» deb bo'lmaydi: ish haqi bilan
  // kunlik stavkani solishtirib bo'lmaydi (xodim qancha ishlashiga bog'liq).
  // «Ertadan» qoidasi baribir qoladi — lekin sababi boshqa: bitta kun ikki
  // shartga bo'linsa u ikki marta to'lanardi. «Pasaymoqda» faqat BIR XIL
  // son kamayganda (tarif, foiz) aytiladi.
  const structureChanging =
    !!data && !!form && payStructureOf(formFromPlan(data, paySpec)) !== payStructureOf(form);

  const baseRateMissing =
    !!form && form.wageType !== 'none' && !(Number(form.dailyRate) > 0);

  const handleSave = async () => {
    if (!form || !workerId || baseRateMissing) return;
    const payload = buildPayload(form, serviceRateEdits, packRateEdits);
    // BITTA sana: asosiy maosh ham, ish tarifi ham AYNI kundan.
    if (workDirty) payload.rateEffectiveFrom = rateEffectiveValue(rateEffective);
    if (baseDirty) payload.baseEffectiveFrom = unifiedDay;
    const res = await update.mutateAsync(payload);
    // Kelgusi kundan boshlanadigan shart — «qachondan» aytiladi, umumiy
    // «saqlandi» emas (aks holda rahbar kartada eski qiymatni ko'rib
    // «saqlanmadi» deb o'ylardi).
    if (!rateToast(res.rateChange)) {
      if (baseDirty && unifiedDay > todayIso()) {
        appToast.success('toast.payroll.planScheduled', {
          date: formatDateAbsolute(unifiedDay),
        });
      } else {
        appToast.success('toast.payroll.planSaved');
      }
    }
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
        ) : upcomingDay ? (
          // Kelgusi shart bor — forma YO'Q. Uni o'zgartirish uchun avval
          // bekor qilinadi, keyin forma bugungi holat bilan ochiladi.
          <>
            <DialogBody className="space-y-3">
              <UpcomingPlanChange
                workerId={workerId ?? undefined}
                baseRates={history.data?.rates}
                plan={rawPlan}
              />
              <InfoCallout>
                {t('compensationPlan.upcomingChange.lockHint', {
                  date: formatDateAbsolute(upcomingDay),
                })}
              </InfoCallout>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.actions.close')}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogBody className="space-y-4">
              {showWorkRates ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">
                    {t('compensationPlan.payStructure')}
                  </p>
                  <div className="grid gap-2.5">
                    {paySpec.wageTypes.includes('none') ? (
                      <ChoiceCard
                        active={payStructureOf(form) === 'work_only'}
                        icon={Briefcase}
                        tone="work"
                        title={t('compensationPlan.payModeWorkOnly')}
                        hint={t('compensationPlan.payModeWorkOnlyHint')}
                        onClick={() =>
                          set(patchPayStructure('work_only', paySpec, form.wageType))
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
                        set(patchPayStructure('base_only', paySpec, form.wageType))
                      }
                    />
                    <ChoiceCard
                      active={payStructureOf(form) === 'base_and_work'}
                      icon={Layers2}
                      tone="combo"
                      title={t('compensationPlan.payModeBaseAndWork')}
                      hint={t('compensationPlan.payModeBaseAndWorkHint')}
                      onClick={() =>
                        set(patchPayStructure('base_and_work', paySpec, form.wageType))
                      }
                    />
                  </div>
                  {payStructureOf(form) === 'base_only' ? (
                    <InfoCallout tone="warning">
                      {t('compensationPlan.workRatesOffWarn')}
                    </InfoCallout>
                  ) : null}
                </div>
              ) : null}

              {/* «Pul beriladi» bloki bu yerda YO'Q: jadval KORXONANIKI
                  (hammaga bitta) va bu oynada hech narsa uni o'zgartirmaydi
                  — takror edi. Xodimga u hisob tepasidagi «To'lov jadvali»
                  kartochkasida, kassirga «Maosh berish» da ko'rinadi. */}
              {form.wageType !== 'none' ? (
                <Panel>
                  <PanelHead
                    icon={Wallet}
                    title={t('compensationPlan.basePeriod')}
                    hint={t('compensationPlan.dailyModeHint')}
                  />
                  <div className="space-y-0 divide-y divide-border/50 dark:divide-white/10">
                    {/* QACHON yoziladi — hamma lavozimda ikki rejim (oklad
                        yo'q). Odatiy: sex/maydonda ish kuni, ofisda har kuni. */}
                    <div className="space-y-2.5 px-4 py-3.5">
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {(
                          [
                            {
                              mode: 'daily_fixed',
                              icon: CalendarDays,
                              tone: 'base',
                              hint: t('compensationPlan.mode.fixedShort'),
                            },
                            {
                              mode: 'daily',
                              icon: CalendarCheck2,
                              tone: 'work',
                              hint: t('compensationPlan.mode.dailyShort'),
                            },
                          ] as const
                        )
                          .filter((o) => paySpec.wageTypes.includes(o.mode))
                          .map((o) => (
                            <ChoiceCard
                              key={o.mode}
                              compact
                              active={
                                (isDailyMode(form.wageType)
                                  ? form.wageType
                                  : baseWageOf(paySpec)) === o.mode
                              }
                              icon={o.icon}
                              tone={o.tone}
                              title={t(`compensationPlan.mode.${o.mode}`)}
                              hint={o.hint}
                              onClick={() => set({ wageType: o.mode })}
                            />
                          ))}
                      </div>
                      <InfoCallout>
                        {form.wageType === 'daily'
                          ? paySpec.unitLabor || paySpec.driver
                            ? t('compensationPlan.dailyHint')
                            : paySpec.operator
                              ? t('compensationPlan.mode.workDayOperatorHint')
                              : t('compensationPlan.mode.workDayOfficeHint')
                          : t('compensationPlan.mode.fixedHint')}
                      </InfoCallout>
                    </div>
                    <FieldRow
                      label={t('compensationPlan.dailyRate')}
                      // Oy uzunligi 28–31 — «≈», aniq summa emas.
                      hint={
                        form.wageType === 'daily_fixed' && Number(form.dailyRate) > 0
                          ? t('compensationPlan.mode.monthlyApprox', {
                              amount: formatNumber(
                                (Number(form.dailyRate) || 0) * CALENDAR_DAYS_PER_MONTH,
                              ),
                              days: CALENDAR_DAYS_PER_MONTH,
                            })
                          : undefined
                      }
                      suffix="so'm"
                      value={form.dailyRate}
                      onChange={(v) => set({ dailyRate: v })}
                    />
                    {baseRateMissing ? (
                      // Asosiy maosh tanlangan-u stavka 0 — xodim HECH NARSA
                      // olmaydi (ish haqi ham o'chgan bo'lishi mumkin).
                      // Saqlash shu sababdan o'chiq.
                      <div className="px-4 pb-3.5">
                        <InfoCallout tone="warning">
                          {t('compensationPlan.dailyRateRequired')}
                        </InfoCallout>
                      </div>
                    ) : null}

                    {/* Tarix — kartadagi AYNAN o'sha renderer
                        (`BaseRateHistoryBlock`). Ilgari bu yerda xom
                        ro'yxat turardi: «24.09.2026 · Kunlik 100 000» —
                        ya'ni NIMADAN nimaga o'zgargani aytilmasdi, va
                        kartada bu blok umuman yo'q edi. Ikki joyda ikki
                        ko'rinish bo'lsa ular ajralib ketardi. */}
                    {/* Tarix bo'lmasa blok o'zi hech narsa chizmaydi — o'rami
                        ham chizilmasin, aks holda panel ostida bo'sh
                        chiziqli joy qolardi. */}
                    {hasRateHistory ? (
                      <div className="border-t border-border/50 px-4 py-3.5">
                        <BaseRateHistoryBlock rows={rateHistory} />
                      </div>
                    ) : null}
                  </div>
                </Panel>
              ) : null}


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
                              const rate = companyRateForRole(row, mainRateRole);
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
                        {/* Sex ishi — faqat birlik tarifi: shaxsiy tarif har
                            xizmatga alohida («narx ulushi» olib tashlangan). */}
                        {customUnitRows.length === 0 ? (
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
                        <FieldRow
                          label={t('payrollSettings.driverPickupFee')}
                          hint={companyMoneyHint(
                            companySettings?.driverPickupFee,
                          )}
                          suffix="so'm"
                          value={form.driverPickupFee}
                          onChange={(v) => set({ driverPickupFee: v })}
                        />
                        <FieldRow
                          label={t('payrollSettings.driverDeliveryFee')}
                          hint={companyMoneyHint(
                            companySettings?.driverDeliveryFee,
                          )}
                          suffix="so'm"
                          value={form.driverDeliveryFee}
                          onChange={(v) => set({ driverDeliveryFee: v })}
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

              {anyDirty ? (
                <RateEffectivePicker
                  value={rateEffective}
                  onChange={setRateEffective}
                  reduction={workReduced}
                  correctable={correctable}
                  // Maosh TURI ham o'zgarsa bu — butun SHART (asosiy maosh +
                  // ish haqi), faqat tarif emas: matn ham shuni aytadi
                  // («Tarif pasaymoqda» emas — tarif pasaymayapti).
                  copy={
                    structureChanging
                      ? {
                          label: 'compensationPlan.effectiveUnified.label',
                          subtitle: 'compensationPlan.effectiveUnified.subtitle',
                          now: 'compensationPlan.effectiveUnified.now',
                          nowShort: 'compensationPlan.effectiveUnified.nowShort',
                          nowHint: 'compensationPlan.effectiveUnified.nowHint',
                          tomorrowHint: 'compensationPlan.effectiveUnified.tomorrowHint',
                          dateHint: 'compensationPlan.effectiveUnified.dateHint',
                          reductionBlocked: 'compensationPlan.effectiveUnified.reductionBlocked',
                        }
                      : !workDirty
                        ? {
                            label: 'compensationPlan.effectiveBase.label',
                            subtitle: 'compensationPlan.effectiveBase.subtitle',
                            now: 'compensationPlan.effectiveUnified.now',
                            nowShort: 'compensationPlan.effectiveUnified.nowShort',
                            nowHint: 'compensationPlan.effectiveBase.nowHint',
                            tomorrowHint: 'compensationPlan.effectiveBase.tomorrowHint',
                            dateHint: 'compensationPlan.effectiveBase.dateHint',
                          }
                        : undefined
                  }
                />
              ) : null}
              {anyDirty ? (
                <Input
                  placeholder={t('compensationPlan.effectiveNote')}
                  value={rateNote}
                  onChange={(e) => setRateNote(e.target.value)}
                />
              ) : null}
            </DialogBody>

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.actions.cancel')}
              </Button>
              <Button onClick={handleSave} disabled={update.isPending || baseRateMissing}>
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
