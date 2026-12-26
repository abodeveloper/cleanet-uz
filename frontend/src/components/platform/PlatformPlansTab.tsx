import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  Building2,
  Check,
  Layers,
  MessageSquare,
  Minus,
  Pencil,
  Phone,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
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
  FEATURE_REQUIRES,
  includedBy,
  toggleFeatures,
  unmetFeatures,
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
              // Oxirgi va yangi korxonalar tushadigan tarif o'chmaydi — server ham
              // rad etadi (`CompanyPlansService.remove`).
              onDelete={plans.length > 1 && !p.isDefault ? () => setDeleting(p) : undefined}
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
            {idle ? (
              t(`${K}.plans.unused`)
            ) : (
              // Shu tarifdagi korxonalar ro'yxati (`plan` filtri, arxivdagilar ham — son shunday).
              <Link
                to={`/companies?plan=${encodeURIComponent(plan.code)}`}
                className="underline-offset-2 hover:text-foreground hover:underline"
              >
                {t(`${K}.plans.usedBy`, { count: plan.companies })}
              </Link>
            )}
          </p>
          {plan.isDefault && (
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
              <UserPlus className="size-3.5 shrink-0" />
              {t(`${K}.plans.defaultBadge`)}
            </p>
          )}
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
                    {t(`${K}.plans.sameForAll`)}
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

function parseLimit(raw: string, decimals: boolean): number | null | 'invalid' {
  const s = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || (!decimals && !Number.isInteger(n))) return 'invalid';
  return n;
}

/**
 * Chegara uch holatdan biri: platformaning umumiy qiymati (`null`), cheksiz (`0`)
 * yoki tarifning o'z soni. Ilgari bitta maydon edi: «bo'sh — umumiy, 0 — cheklanmagan»
 * izohi bilan — egasi o'qimadi (2026-12-05). Server shakli o'zgarmagan.
 */
type LimitMode = 'common' | 'own' | 'unlimited';
type LimitDraft = { mode: LimitMode; value: string };
const LIMIT_MODES: LimitMode[] = ['common', 'own', 'unlimited'];

const toLimitDraft = (v: number | null): LimitDraft =>
  v == null
    ? { mode: 'common', value: '' }
    : v === 0
      ? { mode: 'unlimited', value: '' }
      : { mode: 'own', value: String(v) };

function parseDraft(d: LimitDraft, decimals: boolean): number | null | 'invalid' {
  if (d.mode === 'common') return null;
  if (d.mode === 'unlimited') return 0;
  const n = parseLimit(d.value, decimals);
  // «O'zi» tanlangan-u son yo'q yoki 0 — bu boshqa ikki holatdan biri, xato deb ko'rsatamiz.
  return n == null || n === 0 ? 'invalid' : n;
}

/** Chegara qatori: nomi, nimaga ekanligi, uch tanlov va «O'zi» bo'lsa son maydoni. */
function LimitRow({
  limitKey,
  draft,
  commonText,
  invalid,
  onChange,
}: {
  limitKey: LimitKey;
  draft: LimitDraft;
  commonText: string;
  invalid: boolean;
  onChange: (d: LimitDraft) => void;
}) {
  const { t } = useTranslation();
  const decimals = limitKey === 'aiMonthlyUsd';
  // Son maydoni faqat «O'zi» bosilganda belgilanadi — oyna ochilganda emas.
  const [picked, setPicked] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm">{t(`${K}.limits.card.${limitKey}`)}</p>
        <p className="text-xs text-muted-foreground">{t(`${K}.limits.sub.${limitKey}`)}</p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <div
          role="radiogroup"
          aria-label={t(`${K}.limits.card.${limitKey}`)}
          className="flex gap-1"
        >
          {LIMIT_MODES.map((mode) => {
            const active = draft.mode === mode;
            return (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setPicked(mode === 'own');
                  onChange({ ...draft, mode });
                }}
                className={cn(
                  'h-8 rounded-md border px-2.5 text-xs font-medium transition-colors',
                  active
                    ? 'border-primary/50 bg-primary/10 text-primary'
                    : 'border-border text-muted-foreground hover:bg-muted/60',
                )}
              >
                {mode === 'common'
                  ? t(`${K}.limits.mode.common`, { value: commonText })
                  : t(`${K}.limits.mode.${mode}`)}
              </button>
            );
          })}
        </div>
        {draft.mode === 'own' && (
          <div className="relative w-24">
            {decimals && (
              <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">
                $
              </span>
            )}
            <Input
              autoFocus={picked}
              inputMode={decimals ? 'decimal' : 'numeric'}
              className={cn('h-8 text-right tabular-nums', decimals && 'pl-6')}
              value={draft.value}
              aria-label={t(`${K}.limits.${limitKey}`)}
              aria-invalid={invalid || undefined}
              onChange={(e) => onChange({ ...draft, value: e.target.value })}
            />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Tarifni yaratish va tahrirlash. Har ochilishda yangi (kalit bilan qayta
 * yaratiladi) — boshlang'ich qiymatlar props'dan. Tartib kartaga mos: nom va
 * narx → chegaralar → imkoniyatlar (2026-12-05; ilgari chegaralar 13 tumbler
 * ostida qolardi). Pastda nechta o'zgarish va nechta korxonaga tegishi.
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
  const [isDefault, setIsDefault] = useState(plan?.isDefault ?? false);
  const [limits, setLimits] = useState<Record<LimitKey, LimitDraft>>({
    aiMonthlyUsd: toLimitDraft(plan?.aiMonthlyUsd ?? null),
    aiDailyUserLimit: toLimitDraft(plan?.aiDailyUserLimit ?? null),
    smsMonthlyLimit: toLimitDraft(plan?.smsMonthlyLimit ?? null),
  });

  const parsed = {
    aiMonthlyUsd: parseDraft(limits.aiMonthlyUsd, true),
    aiDailyUserLimit: parseDraft(limits.aiDailyUserLimit, false),
    smsMonthlyLimit: parseDraft(limits.smsMonthlyLimit, false),
  };
  const limitsOk = LIMIT_KEYS.every((k) => parsed[k] !== 'invalid');
  const codeOk = /^[a-z][a-z0-9_]{1,31}$/.test(code);
  const priceValue = price.trim() ? Number(price) : null;
  // Kerakli funksiyasi yo'q funksiyalar — saqlanmaydi (`FEATURE_REQUIRES`).
  const unmet = unmetFeatures(features);

  // Saqlanganidan nechta narsa farq qiladi: har funksiya, har chegara, nom, narx — bittadan.
  const changes = isNew
    ? 0
    : (name.trim() !== plan.name ? 1 : 0) +
      (priceValue !== (plan.monthlyPrice != null ? Number(plan.monthlyPrice) : null) ? 1 : 0) +
      ALL_FEATURES.filter((f) => features.includes(f) !== plan.features.includes(f)).length +
      (isDefault !== plan.isDefault ? 1 : 0) +
      // Pul qiymatlari API'dan matn bo'lib kelishi mumkin — sonlarni solishtiramiz.
      LIMIT_KEYS.filter((k) => parsed[k] !== (plan[k] == null ? null : Number(plan[k]))).length;

  const busy = create.isPending || update.isPending;
  const canSave =
    !busy &&
    name.trim().length >= 2 &&
    limitsOk &&
    unmet.length === 0 &&
    (isNew ? codeOk : changes > 0);

  const has = (f: CompanyFeature) => features.includes(f);
  // Bog'liqlar bilan: yoqilsa keraklisi qo'shiladi, o'chirilsa bog'liqi o'chadi.
  const setFeature = (f: CompanyFeature, on: boolean) =>
    setFeatures((cur) => toggleFeatures(cur, [f], on));
  const setGroup = (list: CompanyFeature[], on: boolean) =>
    setFeatures((cur) => toggleFeatures(cur, list, on));
  const withBot = (f: CompanyFeature) => includedBy(features, f);
  const featureName = (f: CompanyFeature) => t(`${K}.features.${f}`);
  const needsText = (f: CompanyFeature) => {
    const req = FEATURE_REQUIRES[f];
    if (!req) return null;
    if (req.all) return t(`${K}.plans.needsAll`, { list: req.all.map(featureName).join(', ') });
    const [a, b] = req.any ?? [];
    return t(`${K}.plans.needsAny`, { a: featureName(a), b: featureName(b) });
  };

  const commonText = (key: LimitKey) => limitText(key, common[key]);

  const submit = () => {
    if (!canSave) return;
    const body = {
      name: name.trim(),
      monthlyPrice: priceValue,
      features,
      // Belgi faqat qo'yiladi; olish — boshqa tarifda qo'yish bilan.
      ...(isDefault && !plan?.isDefault ? { isDefault: true } : {}),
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
        // 2xl — chegara qatori (nom, uch tanlov, son) bir qatorga sig'sin.
        className="w-full gap-0 bg-card p-0 text-foreground sm:max-w-2xl"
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

          <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 px-4 py-3">
            <span className="min-w-0">
              <span className="block text-sm">{t(`${K}.plans.defaultLabel`)}</span>
              <span className="block text-xs text-muted-foreground">
                {plan?.isDefault ? t(`${K}.plans.defaultLocked`) : t(`${K}.plans.defaultHint`)}
              </span>
            </span>
            <Switch
              checked={isDefault}
              disabled={plan?.isDefault === true}
              onCheckedChange={setIsDefault}
              aria-label={t(`${K}.plans.defaultLabel`)}
            />
          </div>

          <section className="space-y-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold">{t(`${K}.limits.title`)}</p>
              <p className="text-xs text-muted-foreground">{t(`${K}.limits.hint`)}</p>
            </div>
            <div className="divide-y divide-border/50 rounded-xl border border-border/60">
              {LIMIT_KEYS.map((key) => (
                <LimitRow
                  key={key}
                  limitKey={key}
                  draft={limits[key]}
                  commonText={commonText(key)}
                  invalid={parsed[key] === 'invalid'}
                  onChange={(d) => setLimits((cur) => ({ ...cur, [key]: d }))}
                />
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold">
                {t(`${K}.plans.featuresTitle`)}
                <span className="font-normal text-muted-foreground">
                  {': '}
                  {t(`${K}.plans.featuresCount`, {
                    total: ALL_FEATURES.length,
                    count: features.length,
                  })}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">{t(`${K}.plans.keepsChoice`)}</p>
            </div>
            {FEATURE_GROUPS.map((g) => {
              const Icon = GROUP_ICONS[g.key] ?? Layers;
              const on = g.features.filter(has).length;
              return (
                <div key={g.key} className="overflow-hidden rounded-xl border border-border/60">
                  <div className="flex items-center justify-between gap-3 bg-muted/40 px-4 py-2.5">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <Icon className="size-4 text-muted-foreground" />
                      {t(`${K}.groups.${g.key}`)}
                      <span className="font-normal tabular-nums text-muted-foreground">
                        {on}/{g.features.length}
                      </span>
                    </span>
                    {/* Guruh tumbleri: hammasi yoqilgan bo'lsa yoqiq; qisman bo'lsa bosish hammasini yoqadi. */}
                    <Switch
                      checked={on === g.features.length}
                      onCheckedChange={(v) => setGroup(g.features, v)}
                      aria-label={t(`${K}.plans.groupToggle`, { name: t(`${K}.groups.${g.key}`) })}
                    />
                  </div>
                  {g.features.map((f) => (
                    <div
                      key={f}
                      className="flex items-center justify-between gap-4 border-t border-border/50 px-4 py-2.5"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm">{t(`${K}.features.${f}`)}</span>
                        <span className="block text-xs text-muted-foreground">
                          {withBot(f)
                            ? t(`${K}.plans.comesWith`, { name: featureName(withBot(f)!) })
                            : t(`${K}.hints.${f}`)}
                        </span>
                        {needsText(f) && !withBot(f) && (
                          <span
                            className={cn(
                              'block text-xs',
                              unmet.includes(f)
                                ? 'font-medium text-amber-600 dark:text-amber-400'
                                : 'text-muted-foreground',
                            )}
                          >
                            {needsText(f)}
                          </span>
                        )}
                      </span>
                      <Switch
                        checked={has(f)}
                        disabled={withBot(f) !== null}
                        onCheckedChange={(v) => setFeature(f, v)}
                        aria-label={t(`${K}.features.${f}`)}
                      />
                    </div>
                  ))}
                </div>
              );
            })}
          </section>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border/60 px-6 py-4">
          <p
            className={cn(
              'min-w-0 text-sm',
              unmet.length > 0
                ? 'font-medium text-amber-600 dark:text-amber-400'
                : 'text-muted-foreground',
            )}
          >
            {unmet.length > 0
              ? t(`${K}.plans.fixNeeds`)
              : isNew
              ? null
              : changes === 0
                ? t(`${K}.plans.noChanges`)
                : plan.companies > 0
                  ? t(`${K}.plans.changesFor`, { count: changes, companies: plan.companies })
                  : t(`${K}.plans.changes`, { count: changes })}
          </p>
          <div className="flex shrink-0 gap-2">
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
