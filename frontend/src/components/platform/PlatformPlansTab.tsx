import { useState } from 'react';
import {
  Bot,
  Building2,
  Check,
  Info,
  Layers,
  MessageSquare,
  Minus,
  Pencil,
  Phone,
  Plus,
  Sparkles,
  Trash2,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { ConfirmDialog, LoadingState, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { MoneyInput } from '@/components/ui/money-input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { usePlatformSettings } from '@/modules/platform-settings/hooks';
import {
  FEATURE_GROUPS,
  useCreatePlan,
  useDeletePlan,
  usePlans,
  useUpdatePlan,
  type CompanyFeature,
  type CompanyPlan,
} from '@/modules/entitlements';

const K = 'entitlements';

const GROUP_ICONS: Record<string, LucideIcon> = {
  channels: Bot,
  ai: Sparkles,
  sms: MessageSquare,
  staff: UsersRound,
  own: Phone,
};

const ALL_FEATURES = FEATURE_GROUPS.flatMap((g) => g.features);

type LimitKey = 'aiMonthlyUsd' | 'aiDailyUserLimit' | 'smsMonthlyLimit';
const LIMIT_KEYS: LimitKey[] = ['aiMonthlyUsd', 'aiDailyUserLimit', 'smsMonthlyLimit'];
type PlatformLimits = Record<LimitKey, number | null>;

/**
 * Tariflar — har tarif alohida karta, tahrir o'ngdan chiqadigan oynada
 * (rahbar, 2026-12-05). Rad etilgan: qatorda funksiya, ustunda tarif jadvali —
 * Excel'dek o'qildi, tarifning o'zi nimaligi ko'rinmasdi, katakcha bosilgan
 * zahoti hamma korxonaga ta'sir qilardi. Endi o'zgarishlar oynada yig'iladi va
 * bitta «Saqlash» bilan ketadi. Qaror serverda (`CompanyPlansService`).
 */
export function PlatformPlansTab() {
  const { t } = useTranslation();
  const { data: plans, isLoading } = usePlans();
  const { data: platform } = usePlatformSettings(true);
  const [editing, setEditing] = useState<CompanyPlan | 'new' | null>(null);
  const [deleting, setDeleting] = useState<CompanyPlan | null>(null);

  if (isLoading || !plans) return <LoadingState kind="data" />;

  const common: PlatformLimits = {
    aiMonthlyUsd: platform?.aiMonthlyCompanyUsd ?? null,
    aiDailyUserLimit: platform?.aiDailyUserLimit ?? null,
    smsMonthlyLimit: platform?.smsMonthlyCompanyLimit ?? null,
  };

  return (
    <Card>
      <SectionHeader
        icon={Layers}
        title={t(`${K}.plans.title`)}
        description={t(`${K}.plans.hint`)}
        action={
          <Button size="sm" onClick={() => setEditing('new')}>
            <Plus className="size-4" />
            {t(`${K}.plans.add`)}
          </Button>
        }
      />
      <CardContent>
        <div className="grid gap-4 lg:grid-cols-2">
          {plans.map((p) => (
            <PlanCard
              key={p.code}
              plan={p}
              common={common}
              onEdit={() => setEditing(p)}
              // Korxonasi bor tarifni o'chirish uchun ularni o'tkazadigan boshqa tarif kerak.
              onDelete={p.companies === 0 || plans.length > 1 ? () => setDeleting(p) : undefined}
            />
          ))}
        </div>
      </CardContent>

      <PlanSheet
        key={editing === 'new' ? 'new' : (editing?.code ?? 'closed')}
        plan={editing === 'new' ? null : editing}
        common={common}
        open={editing !== null}
        onOpenChange={(v) => !v && setEditing(null)}
      />
      <DeletePlanDialog
        key={deleting?.code ?? 'none'}
        plan={deleting}
        others={plans.filter((p) => p.code !== deleting?.code)}
        onClose={() => setDeleting(null)}
      />
    </Card>
  );
}

/** Chegara qiymati sheet'da: «$20», «40 ta», «cheklanmagan». */
function useLimitText() {
  const { t } = useTranslation();
  return (key: LimitKey, v: number | null) => {
    if (v == null || v === 0) return t('companies.ai.unlimited');
    if (key === 'aiMonthlyUsd') return `$${formatNumber(v)}`;
    return t(`${K}.limits.units.${key}`, { value: formatNumber(v) });
  };
}

/**
 * Tarif kartasi — xulosa birinchi (2026-12-05, egasi: «dizayn yoqmayabdi»):
 * nomi, kim ishlatadi, narx; keyin nima kiradi (✓ ro'yxat) va chegaralar odam
 * tilida («oyiga 300 ta»). Rad etilgan: kirmagan guruhlarni ustidan chizish,
 * ishlatilmayotgan tarifga chiziqli ramka, «qism» / «umumiy» so'zlari.
 */
function PlanCard({
  plan,
  common,
  onEdit,
  onDelete,
}: {
  plan: CompanyPlan;
  common: PlatformLimits;
  onEdit: () => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation();
  const idle = plan.companies === 0;
  const groups = FEATURE_GROUPS.map((g) => ({
    key: g.key,
    on: g.features.filter((f) => plan.features.includes(f)).length,
    total: g.features.length,
  }));
  const included = groups.filter((g) => g.on > 0);
  const absent = groups.filter((g) => g.on === 0);
  const groupName = (g: (typeof groups)[number]) =>
    g.on > 0 && g.on < g.total
      ? `${t(`${K}.groupsShort.${g.key}`)} (${g.on}/${g.total})`
      : t(`${K}.groupsShort.${g.key}`);

  return (
    <div className="flex flex-col rounded-2xl border border-border/60 bg-card p-5 shadow-[var(--shadow-card)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{plan.name}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Building2 className="size-3.5 shrink-0" />
            {idle ? t(`${K}.plans.unused`) : t(`${K}.plans.usedBy`, { count: plan.companies })}
          </p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <Button size="sm" variant="outline" onClick={onEdit}>
            <Pencil className="size-3.5" />
            {t(`${K}.plans.edit`)}
          </Button>
          {onDelete && (
            <Button
              size="icon"
              variant="outline"
              className="size-8 text-muted-foreground hover:text-destructive"
              aria-label={t(`${K}.plans.delete`)}
              title={t(`${K}.plans.delete`)}
              onClick={onDelete}
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>
      </div>

      {plan.monthlyPrice != null ? (
        <p className="mt-4 text-2xl font-semibold tabular-nums">
          <PriceText value={plan.monthlyPrice} perMonth={t(`${K}.plans.perMonth`)} />
        </p>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">{t(`${K}.plans.noPrice`)}</p>
      )}

      <div className="mt-4 space-y-1.5 text-sm">
        {included.length === 0 ? (
          <p className="flex items-start gap-2 text-muted-foreground">
            <Minus className="mt-0.5 size-4 shrink-0" />
            {t(`${K}.plans.noneIncluded`)}
          </p>
        ) : (
          <p className="flex items-start gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>{included.map(groupName).join(', ')}</span>
          </p>
        )}
        {included.length > 0 && absent.length > 0 && (
          <p className="flex items-start gap-2 text-muted-foreground">
            <Minus className="mt-0.5 size-4 shrink-0" />
            {t(`${K}.plans.missing`, { list: absent.map(groupName).join(', ') })}
          </p>
        )}
      </div>

      <dl className="mt-4 space-y-1.5 border-t border-border/60 pt-3 text-sm">
        {LIMIT_KEYS.map((key) => {
          const own = plan[key] != null;
          const v = own ? plan[key] : common[key];
          return (
            <div key={key} className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t(`${K}.limits.card.${key}`)}</dt>
              <dd className="text-right tabular-nums">
                {v == null || v === 0
                  ? t('companies.ai.unlimited')
                  : t(`${K}.limits.cardValue.${key}`, { value: formatNumber(v) })}
                {!own && (
                  <span className="ml-1.5 text-xs text-muted-foreground">
                    · {t(`${K}.plans.sameForAll`)}
                  </span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

/**
 * Tarifni o'chirish — kartaning o'zida. Korxonasi bor tarif avval qaysi
 * tarifga o'tishini so'raydi; server o'tkazadi va o'chiradi
 * (`CompanyPlansService.remove`). Ilgari o'chirish faqat tahrir oynasi tagida
 * va faqat bo'sh tarifda edi — egasi topa olmadi (2026-12-05).
 */
function DeletePlanDialog({
  plan,
  others,
  onClose,
}: {
  plan: CompanyPlan | null;
  others: CompanyPlan[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const del = useDeletePlan();
  const [moveTo, setMoveTo] = useState(others[0]?.code ?? '');
  if (!plan) return null;
  const used = plan.companies > 0;
  return (
    <ConfirmDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={t(`${K}.plans.deleteTitle`)}
      description={
        used
          ? t(`${K}.plans.deleteMoveHint`, { name: plan.name, count: plan.companies })
          : t(`${K}.plans.deleteHint`, { name: plan.name })
      }
      confirmLabel={used ? t(`${K}.plans.deleteMove`) : t(`${K}.plans.delete`)}
      confirmVariant="destructive"
      confirmDisabled={used && !moveTo}
      isLoading={del.isPending}
      onConfirm={() =>
        del.mutate({ code: plan.code, moveTo: used ? moveTo : undefined }, { onSuccess: onClose })
      }
    >
      {used ? (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">{t(`${K}.plans.moveTo`)}</p>
          <Select value={moveTo} onValueChange={setMoveTo}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {others.map((p) => (
                <SelectItem key={p.code} value={p.code}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
    </ConfirmDialog>
  );
}

/** Raqam katta, «so'm / oy» kichik — valyuta so'zi `formatMoney`dan (alifboga qarab). */
function PriceText({ value, perMonth }: { value: number; perMonth: string }) {
  const money = formatMoney(value);
  const cut = money.lastIndexOf('\u00A0');
  return (
    <>
      {money.slice(0, cut)}
      <span className="ml-1.5 text-sm font-normal text-muted-foreground">
        {money.slice(cut + 1)} {perMonth}
      </span>
    </>
  );
}

const toDraft = (v: number | null) => (v != null ? String(v) : '');

function parseLimit(raw: string, decimals: boolean): number | null | 'invalid' {
  const s = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || (!decimals && !Number.isInteger(n))) return 'invalid';
  return n;
}

/**
 * Tarifni yaratish va tahrirlash. Har ochilishda yangi (kalit bilan qayta
 * yaratiladi) — boshlang'ich qiymatlar props'dan.
 */
function PlanSheet({
  plan,
  common,
  open,
  onOpenChange,
}: {
  plan: CompanyPlan | null;
  common: PlatformLimits;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { t } = useTranslation();
  const limitText = useLimitText();
  const create = useCreatePlan();
  const update = useUpdatePlan();
  const isNew = plan === null;

  const [name, setName] = useState(plan?.name ?? '');
  const [code, setCode] = useState('');
  const [price, setPrice] = useState(plan?.monthlyPrice != null ? String(plan.monthlyPrice) : '');
  const [features, setFeatures] = useState<CompanyFeature[]>(plan?.features ?? []);
  const [limits, setLimits] = useState<Record<LimitKey, string>>({
    aiMonthlyUsd: toDraft(plan?.aiMonthlyUsd ?? null),
    aiDailyUserLimit: toDraft(plan?.aiDailyUserLimit ?? null),
    smsMonthlyLimit: toDraft(plan?.smsMonthlyLimit ?? null),
  });

  const parsed = {
    aiMonthlyUsd: parseLimit(limits.aiMonthlyUsd, true),
    aiDailyUserLimit: parseLimit(limits.aiDailyUserLimit, false),
    smsMonthlyLimit: parseLimit(limits.smsMonthlyLimit, false),
  };
  const limitsOk = LIMIT_KEYS.every((k) => parsed[k] !== 'invalid');
  const codeOk = /^[a-z][a-z0-9_]{1,31}$/.test(code);
  const busy = create.isPending || update.isPending;
  const canSave = !busy && name.trim().length >= 2 && limitsOk && (!isNew || codeOk);

  const has = (f: CompanyFeature) => features.includes(f);
  const setFeature = (f: CompanyFeature, on: boolean) =>
    setFeatures((cur) => (on ? [...new Set([...cur, f])] : cur.filter((x) => x !== f)));
  const setGroup = (list: CompanyFeature[], on: boolean) =>
    setFeatures((cur) =>
      on ? [...new Set([...cur, ...list])] : cur.filter((x) => !list.includes(x)),
    );

  const submit = () => {
    if (!canSave) return;
    const body = {
      name: name.trim(),
      monthlyPrice: price.trim() ? Number(price) : null,
      features,
      aiMonthlyUsd: parsed.aiMonthlyUsd as number | null,
      aiDailyUserLimit: parsed.aiDailyUserLimit as number | null,
      smsMonthlyLimit: parsed.smsMonthlyLimit as number | null,
    };
    const done = { onSuccess: () => onOpenChange(false) };
    if (isNew) create.mutate({ code, ...body }, done);
    else update.mutate({ code: plan.code, ...body }, done);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 bg-card p-0 text-foreground sm:max-w-xl"
        // Ochilganda nom maydoni belgilanib qolmasin — ko'pincha faqat tumbler bosiladi.
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <SheetHeader className="border-b border-border/60 px-6 py-5 pr-12 text-left">
          <SheetTitle>
            {isNew ? t(`${K}.plans.newTitle`) : t(`${K}.plans.sheetTitle`, { name: plan.name })}
          </SheetTitle>
          <SheetDescription>
            {isNew
              ? t(`${K}.plans.newHint`)
              : plan.companies > 0
                ? t(`${K}.plans.affects`, { count: plan.companies })
                : t(`${K}.plans.noCompanies`)}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{t(`${K}.plans.name`)}</p>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{t(`${K}.plans.price`)}</p>
              <MoneyInput value={price} onChange={setPrice} placeholder="0" />
            </div>
            {isNew && (
              <div className="space-y-1.5 sm:col-span-2">
                <p className="text-sm font-medium">{t(`${K}.plans.code`)}</p>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toLowerCase())}
                  placeholder="standart"
                  maxLength={32}
                />
                <p className="text-xs text-muted-foreground">{t(`${K}.plans.codeHint`)}</p>
              </div>
            )}
          </div>

          <section className="space-y-3">
            <p className="text-sm font-semibold">
              {t(`${K}.plans.featuresTitle`)}
              <span className="font-normal text-muted-foreground">
                {' · '}
                {t(`${K}.plans.featuresCount`, {
                  total: ALL_FEATURES.length,
                  count: features.length,
                })}
              </span>
            </p>
            {FEATURE_GROUPS.map((g) => {
              const Icon = GROUP_ICONS[g.key] ?? Layers;
              const allOn = g.features.every(has);
              return (
                <div key={g.key} className="overflow-hidden rounded-xl border border-border/60">
                  <div className="flex items-center justify-between gap-3 bg-muted/40 px-4 py-2">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <Icon className="size-4 text-muted-foreground" />
                      {t(`${K}.groups.${g.key}`)}
                    </span>
                    <button
                      type="button"
                      className="shrink-0 text-xs font-medium text-primary hover:underline"
                      onClick={() => setGroup(g.features, !allOn)}
                    >
                      {t(allOn ? `${K}.plans.groupAllOff` : `${K}.plans.groupAllOn`)}
                    </button>
                  </div>
                  {g.features.map((f) => (
                    <div
                      key={f}
                      className="flex items-center justify-between gap-4 border-t border-border/50 px-4 py-2.5"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm">{t(`${K}.features.${f}`)}</span>
                        <span className="block text-xs text-muted-foreground">
                          {t(`${K}.hints.${f}`)}
                        </span>
                      </span>
                      <Switch
                        checked={has(f)}
                        onCheckedChange={(v) => setFeature(f, v)}
                        aria-label={t(`${K}.features.${f}`)}
                      />
                    </div>
                  ))}
                </div>
              );
            })}
          </section>

          <section className="space-y-3">
            <p className="text-sm font-semibold">{t(`${K}.limits.title`)}</p>
            {LIMIT_KEYS.map((key) => {
              const decimals = key === 'aiMonthlyUsd';
              return (
                <div key={key} className="flex items-center justify-between gap-4">
                  <span className="text-sm">{t(`${K}.limits.${key}`)}</span>
                  <div className="relative w-40 shrink-0">
                    {decimals && (
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
                        $
                      </span>
                    )}
                    <Input
                      inputMode={decimals ? 'decimal' : 'numeric'}
                      className={cn('text-right tabular-nums', decimals && 'pl-7')}
                      value={limits[key]}
                      placeholder={t('companies.ai.placeholderCommon', {
                        // «$» maydon ichida turibdi — placeholder'da takrorlanmasin.
                        value:
                          decimals && common[key]
                            ? formatNumber(common[key])
                            : limitText(key, common[key]),
                      })}
                      aria-label={t(`${K}.limits.${key}`)}
                      aria-invalid={parsed[key] === 'invalid' || undefined}
                      onChange={(e) => setLimits((cur) => ({ ...cur, [key]: e.target.value }))}
                    />
                  </div>
                </div>
              );
            })}
            <p className="text-xs text-muted-foreground">{t(`${K}.limits.hint`)}</p>
          </section>

          <p className="flex gap-2 rounded-lg bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            {t(`${K}.plans.keepsChoice`)}
          </p>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-border/60 px-6 py-4">
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button disabled={!canSave} onClick={submit}>
              <Check className="size-4" />
              {t('common.actions.save')}
            </Button>
          </div>
        </div>
      </SheetContent>

    </Sheet>
  );
}
