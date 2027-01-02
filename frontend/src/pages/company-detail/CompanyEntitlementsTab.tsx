import { useState } from 'react';
import {
  BotMessageSquare,
  BrainCircuit,
  CalendarCheck,
  Mails,
  CheckCircle2,
  CreditCard,
  MessagesSquare,
  Plug,
  Users,
  Megaphone,
  MessageSquareText,
  MoreHorizontal,
  Phone,
  ScanFace,
  Send,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { LoadingState } from '@/components/common';
import { InstagramGlyph } from '@/components/common/social-icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  COMPANY_FEATURES,
  FEATURE_GROUPS,
  FEATURE_REQUIRES,
  overrideBreaks,
  useCompanyEntitlements,
  usePlans,
  useSetOverride,
  type CompanyFeature,
  type FeatureEntitlement,
} from '@/modules/entitlements';
import {
  CompanyLimitsSection,
  type CompanyAiLimits,
  type CompanyRahmatState,
  type LimitsPanel,
} from './CompanyLimitsSection';

const K = 'entitlements';

type Glyph = LucideIcon | typeof InstagramGlyph;

/** Ikonka va uning foni guruh bo'yicha — rang ma'no beradi (kanal, AI, SMS …). */
const ICON: Record<CompanyFeature, Glyph> = {
  customer_bot: Send,
  bot_ordering: ShoppingBasket,
  kabinet: Smartphone,
  instagram: InstagramGlyph,
  ai_assistant: BrainCircuit,
  customer_bot_ai: BotMessageSquare,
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
const GROUP_ICON: Record<string, LucideIcon> = {
  channels: MessagesSquare,
  ai: Sparkles,
  sms: Mails,
  staff: Users,
  own: Plug,
};
/** Xulosa chizig'idagi bo'lak — holat rangi (qator belgisi bilan bir xil). */
const SEGMENT: Record<PillVariant, string> = {
  success: 'bg-emerald-500',
  warning: 'bg-amber-400',
  danger: 'bg-red-500',
  muted: 'bg-muted-foreground/25',
};
const groupOf = (f: CompanyFeature) =>
  FEATURE_GROUPS.find((g) => g.features.includes(f))?.key ?? 'own';

type PillVariant = 'success' | 'danger' | 'warning' | 'muted';
type OverrideMode = 'grant' | 'revoke' | 'default';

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
  rahmat,
}: {
  id: string;
  ai?: CompanyAiLimits;
  rahmat?: CompanyRahmatState;
}) {
  const { t } = useTranslation();
  const { data, isLoading } = useCompanyEntitlements(id);
  const override = useSetOverride(id);
  const { data: plans } = usePlans();
  const [panel, setPanel] = useState<LimitsPanel | null>(null);

  if (isLoading || !data) return <LoadingState kind="data" />;

  // Bog'liqlik (`FEATURE_REQUIRES`): bosilsa boshqa funksiya ishlamay qoladigan
  // amal o'chiq turadi va sababini aytadi; server baribir rad etadi.
  const entitled = COMPANY_FEATURES.filter((f) => {
    const s = data.features[f].source;
    return s === 'plan' || s === 'grant';
  });
  const planFeatures = plans?.find((p) => p.code === data.plan)?.features;
  const name = (f: CompanyFeature) => t(`${K}.features.${f}`);
  const blockedBy = (f: CompanyFeature, mode: OverrideMode): string | null => {
    // «Tarifdagidek» olib qo'yilganini qaytaradi; tarif hali yuklanmagan bo'lsa
    // olib qo'yish faqat tarifdagiga qo'yiladi (`withOverride`).
    const inPlan = planFeatures?.includes(f) ?? data.features[f].source === 'revoke';
    const broken = overrideBreaks(entitled, f, mode, inPlan);
    if (broken.length === 0) return null;
    if (!broken.includes(f)) {
      return t(`${K}.blocked.dependents`, { list: broken.map(name).join(', ') });
    }
    const req = FEATURE_REQUIRES[f];
    if (req?.all) {
      const missing = req.all.filter((x) => !entitled.includes(x));
      return t(`${K}.blocked.needsAll`, { list: missing.map(name).join(', ') });
    }
    const [a, b] = req?.any ?? [];
    return t(`${K}.blocked.needsAny`, { a: name(a), b: name(b) });
  };

  const features = COMPANY_FEATURES.map((f) => [f, data.features[f]] as const);
  const active = features.filter(([, e]) => e.active).length;
  const count = (pred: (e: FeatureEntitlement) => boolean) =>
    features.filter(([, e]) => !e.active && pred(e)).length;
  const byCleanet = count((e) => e.reason === 'not_allowed' || e.reason === 'platform_off');
  const notInPlan = count((e) => e.reason === 'plan');
  const bySubscription = count((e) => e.reason === 'subscription');
  const byOwner = count((e) => e.reason === 'owner_off' || e.reason === 'not_configured');
  const extras = features.filter(([, e]) => e.source === 'grant').length;

  // Chiziq izohi: holat nomi → rang → soni, ro'yxatdagi birinchi uchrashi tartibida.
  const legend: [string, PillVariant, number][] = [];
  for (const [, e] of features) {
    const [variant, key] = pillOf(e);
    const label = t(key === 'active' ? `${K}.status.active` : `${K}.reasons.${key}.label`);
    const row = legend.find(([l]) => l === label);
    if (row) row[2] += 1;
    else legend.push([label, variant, 1]);
  }

  const verdictParts = [
    byCleanet && t(`${K}.verdict.cleanet`, { count: byCleanet }),
    notInPlan && t(`${K}.verdict.plan`, { count: notInPlan }),
    bySubscription && t(`${K}.verdict.subscription`, { count: bySubscription }),
    byOwner && t(`${K}.verdict.owner`, { count: byOwner }),
  ].filter(Boolean);

  // Qatordagi tuzatish tugmasi qaysi amalni bajaradi (yo'q — sozlama kartasi).
  const fixMode = (e: FeatureEntitlement): OverrideMode | null =>
    e.reason === 'plan' ? 'grant' : e.source === 'revoke' ? 'default' : null;

  const fixButton = (f: CompanyFeature, e: FeatureEntitlement) => {
    const mode = fixMode(e);
    const blocked = mode !== null && blockedBy(f, mode) !== null;
    if (e.reason === 'plan') {
      return (
        <Button size="sm" variant="outline" disabled={override.isPending || blocked} onClick={() => override.mutate({ feature: f, mode: 'grant' })}>
          {t(`${K}.actions.grant`)}
        </Button>
      );
    }
    if (e.source === 'revoke') {
      return (
        <Button size="sm" variant="outline" disabled={override.isPending || blocked} onClick={() => override.mutate({ feature: f, mode: 'default' })}>
          {t(`${K}.actions.restore`)}
        </Button>
      );
    }
    // Tarifda bor, lekin AI yoki SMS o'chirgichi o'chiq — o'sha karta.
    const target: LimitsPanel = groupOf(f) === 'sms' ? 'sms' : 'ai';
    return (
      <Button size="sm" variant="outline" onClick={() => setPanel(target)}>
        {t(`${K}.actions.openSwitch`)}
      </Button>
    );
  };

  return (
    <div className="space-y-6">
      {/* Tarif va uni almashtirish — «Obuna va to'lovlar»da (2026-12-05):
          oylik to'lov bilan bitta joyda. Bu yerda faqat xulosa. */}
      <section className="rounded-2xl bg-card p-4 shadow-[var(--shadow-card)] ring-1 ring-border/60 sm:p-5">
        <div className="flex items-center gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Sparkles className="size-7" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-3xl font-semibold tracking-tight tabular-nums">
                {active}
                <span className="text-xl text-muted-foreground"> / {features.length}</span>
              </span>
              <span className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
                {t(`${K}.status.active`)}
              </span>
              {extras > 0 && (
                <Badge variant="info">{t(`${K}.extras`, { count: extras })}</Badge>
              )}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {verdictParts.length ? `${verdictParts.join(', ')}.` : t(`${K}.verdict.allGood`)}
            </p>
          </div>
        </div>
        {/* Har bo'lak — bitta imkoniyat, ro'yxat tartibida; rangi qatordagi
            belgi bilan bir xil. Qaysi guruhda nechtasi to'xtagani bir qarashda. */}
        <div className="mt-4 flex gap-1" aria-hidden>
          {features.map(([f, e]) => (
            <span
              key={f}
              title={t(`${K}.features.${f}`)}
              className={cn('h-2 flex-1 rounded-full', SEGMENT[pillOf(e)[0]])}
            />
          ))}
        </div>
        {/* Rang nimani bildiradi — chiziq izohsiz qolmasin. */}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
          {legend.map(([label, variant, n]) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <span className={cn('size-2 rounded-full', SEGMENT[variant])} aria-hidden />
              {label}
              <span className="font-semibold tabular-nums text-foreground">{n}</span>
            </span>
          ))}
        </div>
      </section>

      {/* Bir qatorda bitta karta: egasi 2026-12-06 ikki ustunli (masonry)
          joylashuvni rad etdi — kartalar aralashib, ko'z sakrab ketardi. */}
      <div className="flex flex-col gap-5">
        {FEATURE_GROUPS.map((g) => {
          const GroupIcon = GROUP_ICON[g.key] ?? Plug;
          const on = g.features.filter((f) => data.features[f].active).length;
          return (
            <section
              key={g.key}
              className="overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-card)] ring-1 ring-border/60"
            >
              <div className="flex items-center gap-3 px-4 pb-2 pt-4 sm:px-5">
                <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', GROUP_TILE[g.key])}>
                  <GroupIcon className="size-[1.125rem]" aria-hidden />
                </span>
                <h2 className="min-w-0 flex-1 text-base font-semibold">{t(`${K}.groups.${g.key}`)}</h2>
                <Badge variant={on === g.features.length ? 'success' : 'muted'} className="tabular-nums">
                  {on} / {g.features.length}
                </Badge>
              </div>
              {g.features.map((f) => (
                <FeatureRow
                  key={f}
                  feature={f}
                  e={data.features[f]}
                  blocked={(() => {
                    const mode = needsCleanet(data.features[f]) ? fixMode(data.features[f]) : null;
                    return mode ? blockedBy(f, mode) : null;
                  })()}
                  // Faqat Cleanet tuzata oladiganlarida — tuzatish tugmasi
                  // qatorning o'zida (ilgari alohida «diqqat» kartasida
                  // takrorlanardi).
                  fix={needsCleanet(data.features[f]) ? fixButton(f, data.features[f]) : null}
                  action={
                    <OverrideMenu
                      e={data.features[f]}
                      busy={override.isPending}
                      blockedBy={(mode) => blockedBy(f, mode)}
                      onPick={(mode) => override.mutate({ feature: f, mode })}
                    />
                  }
                />
              ))}
            </section>
          );
        })}
        <CompanyLimitsSection id={id} ai={ai} rahmat={rahmat} open={panel} onOpenChange={setPanel} />
      </div>
    </div>
  );
}

function FeatureRow({
  feature,
  e,
  blocked,
  fix,
  action,
}: {
  feature: CompanyFeature;
  e: FeatureEntitlement;
  /** Tuzatish tugmasi nega o'chiq — izoh o'rnida chiqadi. */
  blocked: string | null;
  /** Izoh ostida: o'ng tomonda yarim kenglikdagi kartada matnni siqib qo'yardi. */
  fix: React.ReactNode;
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
    <div className="flex items-center gap-3 border-t border-border/60 px-4 py-3 sm:px-5">
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', GROUP_TILE[groupOf(feature)])}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{t(`${K}.features.${feature}`)}</p>
        {blocked ? (
          <p className="text-xs text-amber-700 dark:text-amber-300">{blocked}</p>
        ) : (
          <p className="text-xs text-muted-foreground">{hint}</p>
        )}
        {fix && <div className="mt-2">{fix}</div>}
      </div>
      <Badge variant={variant} className="shrink-0 gap-1">
        {variant === 'success' && <CheckCircle2 className="size-3" aria-hidden />}
        {t(pill === 'active' ? `${K}.status.active` : `${K}.reasons.${pill}.label`)}
      </Badge>
      {/* Manba faqat tarifdan farq qilsa: «Tarifda» har qatorda takrorlanardi
          (2026-12-05). Tarifda yo'qligini holat belgisi aytadi. */}
      {(e.source === 'grant' || e.source === 'revoke') && (
        <Badge variant={e.source === 'grant' ? 'info' : 'muted'} className="hidden shrink-0 sm:inline-flex">
          {t(`${K}.source.${e.source}`)}
        </Badge>
      )}
      <div className="shrink-0">{action}</div>
    </div>
  );
}

function OverrideMenu({
  e,
  busy,
  blockedBy,
  onPick,
}: {
  e: FeatureEntitlement;
  busy: boolean;
  blockedBy: (mode: OverrideMode) => string | null;
  onPick: (mode: OverrideMode) => void;
}) {
  const { t } = useTranslation();
  const inPlanNow = e.source === 'plan' || e.source === 'grant';
  const item = (mode: OverrideMode, label: string) => {
    const why = blockedBy(mode);
    return (
      <DropdownMenuItem disabled={why !== null} onSelect={() => onPick(mode)} className="flex-col items-start gap-0.5">
        <span>{label}</span>
        {why && <span className="text-xs text-amber-700 dark:text-amber-300">{why}</span>}
      </DropdownMenuItem>
    );
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="size-8" aria-label={t(`${K}.actions.menu`)} disabled={busy}>
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {!inPlanNow && item('grant', t(`${K}.actions.grant`))}
        {inPlanNow && item('revoke', t(`${K}.actions.revoke`))}
        {(e.source === 'grant' || e.source === 'revoke') && item('default', t(`${K}.actions.restore`))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
