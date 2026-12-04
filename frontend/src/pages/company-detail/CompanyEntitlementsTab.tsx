import { useState } from 'react';
import {
  CalendarCheck,
  CreditCard,
  LayoutGrid,
  Megaphone,
  MessageSquareText,
  MoreHorizontal,
  Phone,
  ScanFace,
  Send,
  ShieldAlert,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Star,
  type LucideIcon,
} from 'lucide-react';
import { ChoiceRow, LoadingState, SectionHeader } from '@/components/common';
import { InstagramGlyph } from '@/components/common/social-icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { MoneyInput } from '@/components/ui/money-input';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  COMPANY_FEATURES,
  FEATURE_GROUPS,
  useCompanyEntitlements,
  usePlans,
  useSetCompanyPlan,
  useSetOverride,
  type CompanyFeature,
  type CompanyPlan,
  type FeatureEntitlement,
} from '@/modules/entitlements';
import { CompanyAiCard } from './CompanyAiCard';
import { CompanySmsBalanceCard } from './CompanySmsBalanceCard';
import { CompanySmsCard } from './CompanySmsCard';

const K = 'entitlements';

type Glyph = LucideIcon | typeof InstagramGlyph;

/** Ikonka va uning foni guruh bo'yicha — rang ma'no beradi (kanal, AI, SMS …). */
const ICON: Record<CompanyFeature, Glyph> = {
  customer_bot: Send,
  bot_ordering: ShoppingBasket,
  kabinet: Smartphone,
  instagram: InstagramGlyph,
  ai_assistant: Sparkles,
  customer_bot_ai: Sparkles,
  instagram_ai: Sparkles,
  customer_sms: MessageSquareText,
  promo_sms: Megaphone,
  face_login: ScanFace,
  attendance: CalendarCheck,
  telephony: Phone,
  click_online: CreditCard,
};
const GROUP_TILE: Record<string, string> = {
  channels: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
  ai: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
  sms: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  staff: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  own: 'bg-muted text-foreground/70',
};
const groupOf = (f: CompanyFeature) =>
  FEATURE_GROUPS.find((g) => g.features.includes(f))?.key ?? 'own';

type PillVariant = 'success' | 'danger' | 'warning' | 'muted';

/** Holat → rang + matn. Rahbar tuzata olmaydiganlari qizil, obuna sariq. */
function pillOf(e: FeatureEntitlement): [PillVariant, string] {
  if (e.active) return ['success', 'active'];
  switch (e.reason) {
    case 'not_allowed':
    case 'platform_off':
      return ['danger', e.reason];
    case 'subscription':
    case 'not_configured':
      return ['warning', e.reason];
    default:
      return ['muted', e.reason ?? 'owner_off'];
  }
}

/** Faqat super admin tuzata oladiganlari — tepadagi «diqqat» bloki. */
const needsCleanet = (e: FeatureEntitlement) =>
  !e.active && (e.reason === 'not_allowed' || e.reason === 'plan');

export function CompanyEntitlementsTab({
  id,
  ai,
}: {
  id: string;
  ai?: {
    enabled: boolean;
    monthlyUsd: number | null;
    planMonthlyUsd: number | null;
    dailyUser: number | null;
    planDailyUser: number | null;
    ownKey: boolean;
  };
}) {
  const { t } = useTranslation();
  const { data, isLoading } = useCompanyEntitlements(id);
  const { data: plans } = usePlans();
  const override = useSetOverride(id);
  const [planOpen, setPlanOpen] = useState(false);

  if (isLoading || !data || !plans) return <LoadingState kind="data" />;

  const plan = plans.find((p) => p.code === data.plan);
  const features = COMPANY_FEATURES.map((f) => [f, data.features[f]] as const);
  const active = features.filter(([, e]) => e.active).length;
  const count = (pred: (e: FeatureEntitlement) => boolean) =>
    features.filter(([, e]) => !e.active && pred(e)).length;
  const byCleanet = count((e) => e.reason === 'not_allowed' || e.reason === 'platform_off');
  const notInPlan = count((e) => e.reason === 'plan');
  const bySubscription = count((e) => e.reason === 'subscription');
  const byOwner = count((e) => e.reason === 'owner_off' || e.reason === 'not_configured');
  const extras = features.filter(([, e]) => e.source === 'grant').length;
  const attention = features.filter(([, e]) => needsCleanet(e));

  const verdictParts = [
    byCleanet && t(`${K}.verdict.cleanet`, { count: byCleanet }),
    notInPlan && t(`${K}.verdict.plan`, { count: notInPlan }),
    bySubscription && t(`${K}.verdict.subscription`, { count: bySubscription }),
    byOwner && t(`${K}.verdict.owner`, { count: byOwner }),
  ].filter(Boolean);

  /** AI / SMS o'chirgichi o'z kartasida — qatordan shu kartaga olib boradi. */
  const scrollTo = (anchor: string) =>
    document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const fixButton = (f: CompanyFeature, e: FeatureEntitlement) => {
    if (e.reason === 'plan') {
      return (
        <Button size="sm" variant="outline" disabled={override.isPending} onClick={() => override.mutate({ feature: f, mode: 'grant' })}>
          {t(`${K}.actions.grant`)}
        </Button>
      );
    }
    if (e.source === 'revoke') {
      return (
        <Button size="sm" variant="outline" disabled={override.isPending} onClick={() => override.mutate({ feature: f, mode: 'default' })}>
          {t(`${K}.actions.restore`)}
        </Button>
      );
    }
    // Tarifda bor, lekin AI yoki SMS o'chirgichi o'chiq — o'sha karta.
    const anchor = groupOf(f) === 'sms' ? 'company-sms' : 'company-ai';
    return (
      <Button size="sm" variant="outline" onClick={() => scrollTo(anchor)}>
        {t(`${K}.actions.openSwitch`)}
      </Button>
    );
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center gap-4 p-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
            <Star className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">{t(`${K}.planLabel`)}</p>
            <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              {plan?.name ?? data.plan}
              {extras > 0 && <Badge variant="info">{t(`${K}.extras`, { count: extras })}</Badge>}
            </p>
            <p className="text-sm text-muted-foreground">
              {plan?.monthlyPrice != null
                ? t(`${K}.planPrice`, { price: formatMoney(plan.monthlyPrice) })
                : t(`${K}.planNoPrice`)}
            </p>
          </div>
          <Button variant="outline" onClick={() => setPlanOpen(true)}>
            {t(`${K}.actions.changePlan`)}
          </Button>
        </div>
        <div className="border-t border-border/70 px-5 py-3.5 text-sm">
          <span className="font-semibold">
            {t(`${K}.verdict.active`, { active, total: features.length })}
          </span>{' '}
          {verdictParts.length ? `${verdictParts.join(', ')}.` : t(`${K}.verdict.allGood`)}
        </div>
      </Card>

      {attention.length > 0 && (
        <Card>
          <SectionHeader
            icon={ShieldAlert}
            tone="danger"
            title={t(`${K}.attention.title`)}
            description={t(`${K}.attention.hint`)}
          />
          <CardContent className="p-0">
            {attention.map(([f, e]) => (
              <FeatureRow key={f} feature={f} e={e} action={fixButton(f, e)} />
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <SectionHeader icon={LayoutGrid} title={t(`${K}.all.title`)} description={t(`${K}.all.hint`)} />
        <CardContent className="p-0">
          {FEATURE_GROUPS.map((g) => (
            <div key={g.key}>
              <p className="px-5 pb-1.5 pt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t(`${K}.groups.${g.key}`)}
              </p>
              {g.features.map((f) => (
                <FeatureRow
                  key={f}
                  feature={f}
                  e={data.features[f]}
                  action={
                    <OverrideMenu
                      e={data.features[f]}
                      busy={override.isPending}
                      onPick={(mode) => override.mutate({ feature: f, mode })}
                    />
                  }
                />
              ))}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* AI va SMS chegaralari — o'z kartalarida (avval «Obuna» tabida edi). */}
      <div id="company-ai" className="scroll-mt-24">
        {ai && (
          <CompanyAiCard id={id} enabled={ai.enabled} monthlyUsd={ai.monthlyUsd} planMonthlyUsd={ai.planMonthlyUsd} dailyUser={ai.dailyUser} planDailyUser={ai.planDailyUser} ownKey={ai.ownKey} />
        )}
      </div>
      <div id="company-sms" className="scroll-mt-24 space-y-6">
        <CompanySmsCard id={id} />
        <CompanySmsBalanceCard id={id} />
      </div>

      <ChangePlanDialog
        key={planOpen ? 'open' : 'closed'}
        id={id}
        open={planOpen}
        onOpenChange={setPlanOpen}
        plans={plans}
        current={data.plan}
      />
    </div>
  );
}

function FeatureRow({
  feature,
  e,
  action,
}: {
  feature: CompanyFeature;
  e: FeatureEntitlement;
  action: React.ReactNode;
}) {
  const { t } = useTranslation();
  const Icon = ICON[feature];
  const [variant, pill] = pillOf(e);
  // Tarifdan olingan, lekin rahbar o'chirmaguncha ishlab turgani.
  const stillOn = e.active && (e.source === 'none' || e.source === 'revoke');
  const hint = stillOn
    ? t(`${K}.stillOn`)
    : e.active
      ? t(`${K}.hints.${feature}`)
      : t(`${K}.reasons.${e.reason ?? 'owner_off'}.hint`);
  return (
    <div className="flex items-center gap-3.5 border-t border-border/70 px-5 py-3 first:border-t-0">
      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', GROUP_TILE[groupOf(feature)])}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{t(`${K}.features.${feature}`)}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <Badge variant={variant} className="shrink-0">
        {t(pill === 'active' ? `${K}.status.active` : `${K}.reasons.${pill}.label`)}
      </Badge>
      <span className={cn('hidden w-24 shrink-0 text-right text-xs sm:block', e.source === 'grant' ? 'text-indigo-700 dark:text-indigo-300' : 'text-muted-foreground')}>
        {t(`${K}.source.${e.source}`)}
      </span>
      <div className="shrink-0">{action}</div>
    </div>
  );
}

function OverrideMenu({
  e,
  busy,
  onPick,
}: {
  e: FeatureEntitlement;
  busy: boolean;
  onPick: (mode: 'grant' | 'revoke' | 'default') => void;
}) {
  const { t } = useTranslation();
  const inPlanNow = e.source === 'plan' || e.source === 'grant';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="size-8" aria-label={t(`${K}.actions.menu`)} disabled={busy}>
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {!inPlanNow && (
          <DropdownMenuItem onSelect={() => onPick('grant')}>{t(`${K}.actions.grant`)}</DropdownMenuItem>
        )}
        {inPlanNow && (
          <DropdownMenuItem onSelect={() => onPick('revoke')}>{t(`${K}.actions.revoke`)}</DropdownMenuItem>
        )}
        {(e.source === 'grant' || e.source === 'revoke') && (
          <DropdownMenuItem onSelect={() => onPick('default')}>{t(`${K}.actions.restore`)}</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ChangePlanDialog({
  id,
  open,
  onOpenChange,
  plans,
  current,
}: {
  id: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  plans: CompanyPlan[];
  current: string;
}) {
  const { t } = useTranslation();
  const save = useSetCompanyPlan(id);
  const currentPlan = plans.find((x) => x.code === current);
  const [code, setCode] = useState(current);
  const [fee, setFee] = useState(
    currentPlan?.monthlyPrice != null ? String(currentPlan.monthlyPrice) : '',
  );
  const pick = (p: CompanyPlan) => {
    setCode(p.code);
    // Summa — taklif: tarif narxi, super admin o'zgartira oladi.
    setFee(p.monthlyPrice != null ? String(p.monthlyPrice) : '');
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(`${K}.planDialog.title`)}</DialogTitle>
          <DialogDescription>{t(`${K}.planDialog.hint`)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-2" role="radiogroup">
            {plans.map((p) => (
              <ChoiceRow
                key={p.code}
                checked={code === p.code}
                title={p.name}
                hint={t(`${K}.planDialog.option`, {
                  count: p.features.length,
                  price: p.monthlyPrice != null ? formatMoney(p.monthlyPrice) : '—',
                })}
                onSelect={() => pick(p)}
              />
            ))}
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t(`${K}.planDialog.fee`)}</p>
            <MoneyInput value={fee} onChange={setFee} placeholder="0" />
            <p className="text-xs text-muted-foreground">{t(`${K}.planDialog.feeHint`)}</p>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            disabled={save.isPending}
            onClick={() =>
              save.mutate(
                { planCode: code, monthlyFee: fee.trim() ? Number(fee) : null },
                { onSuccess: () => onOpenChange(false) },
              )
            }
          >
            {t('common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
