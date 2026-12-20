import { useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Info,
  MessageSquare,
  Plug,
  RefreshCw,
  Send,
  StickyNote,
  Upload,
  Wallet,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { appToast } from '@/lib/app-toast';
import { ConfirmDialog, DetailSection, HintTooltip, InfoCallout, LoadingState } from '@/components/common';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { useEskizHealth, useSmsPriceCheck } from '@/modules/sms-balance';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Switch } from '@/components/ui/switch';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  useCompanyCodeTemplates,
  useEskizTemplateStatus,
  usePlatformSettings,
  useSendSmsTest,
  useSmsTemplates,
  useSubmitCodeTemplate,
  useSubmitMissingCodeTemplates,
  useUpdatePlatformSettings,
  type CompanyCodeTemplates,
  type EskizTemplateState,
  type EskizTemplateStatus,
  type SmsTemplateSample,
} from '@/modules/platform-settings';
import { useAuthStore } from '@/stores/auth-store';
import { HighlightedSample, SmsTemplateTestDialog } from './SmsTemplateTestDialog';

const DEFAULT_FROM = '4546';
const ESKIZ_CABINET_URL = 'https://my.eskiz.uz/';

/** Backend `PASSWORD_RESET_SMS_TEMPLATE_SAMPLE` bilan bir xil — belgi o‘zgarmasin. */
const OTP_TEMPLATE_SAMPLE =
  'Cleanet platformasidagi hisobingiz parolini tiklash uchun kod: 0000. Kodni hech kimga bermang.';

/** Backend `ESKIZ_GATEWAY_TEST_TEXT` — test hisobda faqat shu o‘tadi. */
const GATEWAY_TEST_TEXT = 'Bu Eskiz dan test';

/** Shablon guruhlari — sahifada shu tartibda, raqamlar ketma-ket davom etadi. */
const TEMPLATE_GROUPS = [
  { key: 'staff', kinds: ['password_reset'] },
  {
    key: 'order',
    kinds: ['on_way', 'ready', 'pickup_reminder', 'visit_failed', 'cancelled', 'done'],
  },
  { key: 'schedule', kinds: ['schedule'] },
  { key: 'money', kinds: ['paid', 'refund', 'debt'] },
  { key: 'codes', kinds: ['login_code'] },
] as const;

type Template = SmsTemplateSample;

function groupTemplates(list: Template[]) {
  let n = 0;
  const known = new Set<string>(TEMPLATE_GROUPS.flatMap((g) => [...g.kinds]));
  const groups = TEMPLATE_GROUPS.map((g) => ({
    key: g.key as string,
    items: list
      .filter((tpl) => (g.kinds as readonly string[]).includes(tpl.kind))
      .sort(
        (a, b) =>
          (g.kinds as readonly string[]).indexOf(a.kind) -
          (g.kinds as readonly string[]).indexOf(b.kind),
      ),
  }));
  const rest = list.filter((tpl) => !known.has(tpl.kind));
  if (rest.length) groups.push({ key: 'other', items: rest });
  return groups
    .filter((g) => g.items.length > 0)
    .map((g) => ({ ...g, items: g.items.map((tpl) => ({ tpl, no: ++n })) }));
}

/**
 * Platforma SMS (Eskiz). To'rt karta ish tartibida (owner 2026-12-06,
 * tasdiqlangan maket): holat va Eskiz hisobi xulosasi → korxonalar SMS puli
 * → ulanish va sinov → shablonlar (muammolilari ochiq, tasdiqlanganlari
 * yig'ilgan). Rejected: eski «1 Ulash · 2 Sinab · 3 Shablonlar» qadamlari —
 * kartalar tartibiga mos kelmasdi; 28 ta ochiq shablon sahifani ~6 700 px
 * qilardi va muammolisi topilmasdi.
 */
export function PlatformSmsTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = usePlatformSettings(true);
  const [copied, setCopied] = useState<string | null>(null);
  const [testPhone, setTestPhone] = useState(useAuthStore.getState().user?.phone ?? '');
  const [trying, setTrying] = useState<{
    tpl: Template;
    title: string;
    company?: string;
  } | null>(null);

  if (isLoading || !settings) {
    return <LoadingState kind="data" />;
  }

  const copyTemplate = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      appToast.success('settings.platform.smsTemplateCopied');
      setTimeout(() => setCopied(null), 2000);
    } catch {
      appToast.error(t('settings.platform.smsTemplateCopyFailed'));
    }
  };

  return (
    <div className="space-y-4">
      <SmsStatusCard settings={settings} />
      <SmsMoneyCard settings={settings} />
      <SmsConnectCard settings={settings} testPhone={testPhone} onTestPhone={setTestPhone} />
      <SmsTemplatesCard
        configured={settings.eskizConfigured}
        copied={copied}
        onCopy={(text) => void copyTemplate(text)}
        onTry={setTrying}
      />
      <SmsTemplateTestDialog
        template={trying?.tpl ?? null}
        title={trying?.title ?? ''}
        company={trying?.company}
        defaultPhone={testPhone.trim()}
        onClose={() => setTrying(null)}
      />
    </div>
  );
}

type Settings = NonNullable<ReturnType<typeof usePlatformSettings>['data']>;
type TryTarget = { tpl: Template; title: string; company?: string };

const P = 'settings.platform.smsPage';

/**
 * 1. Holat: umumiy o'chirgich va Eskiz hisobi XULOSASI so'z bilan — qancha
 * yetmaydi va nima yopiq (owner 2026-12-06: aksiya nega ketmayotgani
 * ko'rinmasdi). Raqamlar — xulosaning isboti, ostida.
 */
function SmsStatusCard({ settings }: { settings: Settings }) {
  const { t } = useTranslation();
  const update = useUpdatePlatformSettings();
  const health = useEskizHealth();
  const h = health.data;
  const configured = settings.eskizConfigured;
  const smsOn = settings.smsEnabled !== false;
  const [confirmStop, setConfirmStop] = useState(false);
  // Aksiya Eskiz'da zaxiradan ortig'ini ishlatadi (`eskizCoversPromo`).
  const room = h?.eskiz != null ? Math.max(0, h.eskiz - h.reserve) : null;
  return (
    <DetailSection
      icon={MessageSquare}
      tone="primary"
      title={
        <span className="flex flex-wrap items-center gap-2">
          {t('settings.platform.smsTitle')}
          <Badge variant={configured ? 'success' : 'muted'}>
            {configured ? t(`${P}.statusOn`) : t(`${P}.statusOff`)}
          </Badge>
          {!smsOn ? <Badge variant="warning">{t(`${P}.pausedBadge`)}</Badge> : null}
        </span>
      }
      description={t(`${P}.subtitle`)}
      action={
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            {t(`${P}.switchLabel`)}
            <Switch
              checked={smsOn}
              disabled={update.isPending}
              aria-label={t(`${P}.switchLabel`)}
              onCheckedChange={(v) => {
                if (v) update.mutate({ smsEnabled: true });
                else setConfirmStop(true);
              }}
            />
          </label>
      }
    >
      <ConfirmDialog
        open={confirmStop}
        onOpenChange={setConfirmStop}
        title={t(`${P}.switchConfirmTitle`)}
        description={t(`${P}.switchConfirm`)}
        confirmLabel={t(`${P}.switchConfirmAction`)}
        isLoading={update.isPending}
        onConfirm={() =>
          update.mutate({ smsEnabled: false }, { onSuccess: () => setConfirmStop(false) })
        }
      />
      <div className="space-y-4">
        {!smsOn ? <InfoCallout tone="warning">{t(`${P}.switchOffHint`)}</InfoCallout> : null}

        {configured && h ? (
          <>
            {h.eskiz == null ? (
              <InfoCallout tone="warning">{t(`${P}.verdict.unknown`)}</InfoCallout>
            ) : h.shortfall ? (
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-destructive/10 px-4 py-3 text-destructive">
                <AlertTriangle className="size-5 shrink-0" aria-hidden />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold">
                    {room
                      ? t(`${P}.verdict.shortRoom`, { sum: formatMoney(h.shortfall), room: formatMoney(room) })
                      : t(`${P}.verdict.short`, { sum: formatMoney(h.shortfall) })}
                  </p>
                  <p>{t(`${P}.verdict.shortSub`)}</p>
                </div>
                <Button type="button" variant="outline" size="sm" asChild>
                  <a href={ESKIZ_CABINET_URL} target="_blank" rel="noopener noreferrer">
                    my.eskiz.uz
                    <ExternalLink className="size-4" />
                  </a>
                </Button>
              </div>
            ) : (
              <p className="flex items-center gap-2 text-sm font-medium">
                <Check className="size-4 text-primary" aria-hidden />
                {t(`${P}.verdict.ok`, {
                  sum: formatMoney(Math.max(0, h.eskiz - h.prepaidTotal - (h.freeLeftCost ?? 0) - h.reserve)),
                })}
              </p>
            )}
            <div className="flex items-stretch gap-2">
              <dl className="grid flex-1 gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <Metric label={t(`${P}.metrics.eskiz`)} value={h.eskiz == null ? '—' : formatMoney(h.eskiz)} />
                <Metric
                  label={t(`${P}.metrics.companies`, { count: h.prepaidCompanies })}
                  value={formatMoney(h.prepaidTotal)}
                />
                <Metric
                  label={t(`${P}.metrics.free`, { count: h.freeLeftCompanies ?? 0 })}
                  value={formatMoney(h.freeLeftCost ?? 0)}
                />
                <Metric label={t(`${P}.metrics.reserve`)} value={formatMoney(h.reserve)} />
              </dl>
              <HintTooltip label={t(`${P}.eskiz.refresh`)}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="self-center"
                  aria-label={t(`${P}.eskiz.refresh`)}
                  disabled={health.isFetching}
                  onClick={() => void health.refetch()}
                >
                  <RefreshCw className={cn('size-4', health.isFetching && 'animate-spin')} />
                </Button>
              </HintTooltip>
            </div>
          </>
        ) : null}
      </div>
    </DetailSection>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted/40 px-3 py-2.5">
      <dt className="truncate text-xs text-muted-foreground">{label}</dt>
      <dd className="text-base font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/**
 * 2. Korxonalar SMS puli — barcha pul qoidalari bitta joyda, bitta «Saqlash».
 * Oylik tekin SMS soni ham shu yerda (ilgari «Ulanish» ichida, «chegarada SMS
 * to'xtaydi» degan eski izoh bilan — 2026-12-05 dan beri balansdan ketadi).
 * Faqat O'ZGARGAN maydon yuboriladi.
 */
function SmsMoneyCard({ settings }: { settings: Settings }) {
  const { t } = useTranslation();
  const update = useUpdatePlatformSettings();
  const check = useSmsPriceCheck();
  const r = check.data;
  const initial = {
    markup: String(settings.smsPromoMarkupPct ?? 20),
    partPrice: String(settings.smsPromoPartPrice ?? 370),
    servicePartPrice: String(settings.smsServicePartPrice ?? 170),
    monthly: String(settings.smsMonthlyCompanyLimit ?? 300),
    min: String(settings.smsTopupMin ?? 100000),
    gift: String(settings.smsPromoGift ?? 20000),
    reserve: String(settings.smsServiceReserve ?? 300000),
    promoMax: String(settings.smsPromoMonthlyMax ?? 2),
    clickFee: settings.clickFeePct == null ? '' : String(settings.clickFeePct),
  };
  const { value: form, patch, reset } = useServerDraft(initial);
  const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
  const changed = (k: keyof typeof initial) => form[k] !== initial[k];
  const changes = {
    ...(changed('markup') ? { smsPromoMarkupPct: num(form.markup) } : {}),
    ...(changed('partPrice') ? { smsPromoPartPrice: Math.max(1, num(form.partPrice)) } : {}),
    ...(changed('servicePartPrice') ? { smsServicePartPrice: Math.max(1, num(form.servicePartPrice)) } : {}),
    ...(changed('monthly') ? { smsMonthlyCompanyLimit: num(form.monthly) } : {}),
    ...(changed('min') ? { smsTopupMin: Math.max(1000, num(form.min)) } : {}),
    ...(changed('gift') ? { smsPromoGift: num(form.gift) } : {}),
    ...(changed('reserve') ? { smsServiceReserve: num(form.reserve) } : {}),
    ...(changed('promoMax')
      ? { smsPromoMonthlyMax: Math.min(30, Math.max(1, num(form.promoMax))) }
      : {}),
    // Bo'sh — «kiritilmagan» (foyda hisobida «foiz kiritilmagan» chiqadi).
    ...(changed('clickFee')
      ? {
          clickFeePct:
            form.clickFee === ''
              ? null
              : Math.min(20, Math.max(0, Math.round(Number(form.clickFee) * 100) / 100)),
        }
      : {}),
  };
  const dirty = Object.keys(changes).length > 0;
  const M = `${P}.money`;
  const field = (k: keyof typeof initial, unit: string, min = 0, decimal = false) => (
    <MoneyField
      id={`sms-${k}`}
      label={t(`${M}.${k}`)}
      hint={t(`${M}.${k}Hint`)}
      unit={unit}
      min={min}
      decimal={decimal}
      value={form[k]}
      onChange={(v) => patch({ [k]: v } as Partial<typeof initial>)}
    />
  );
  const som = t(`${M}.unitSom`);
  return (
    <DetailSection icon={Wallet} title={t(`${M}.title`)} description={t(`${M}.hint`)}>
      <div className="space-y-5">
        <MoneyGroup title={t(`${M}.groupPrice`)}>
          {field('markup', '%')}
          {field('partPrice', som, 1)}
          {field('servicePartPrice', som, 1)}
        </MoneyGroup>
        <MoneyGroup title={t(`${M}.groupFree`)}>
          {field('monthly', t(`${M}.unitParts`))}
          {field('min', som, 1000)}
          {field('gift', som)}
        </MoneyGroup>
        <MoneyGroup title={t(`${M}.groupPromo`)}>
          {field('promoMax', t(`${M}.unitSms`), 1)}
        </MoneyGroup>
        <MoneyGroup title={t(`${M}.groupReserve`)}>
          {field('reserve', som)}
          {field('clickFee', '%', 0, true)}
          <div className="flex items-end sm:col-span-2">
            <label className="flex h-10 items-center gap-3 text-sm">
              <Switch
                checked={settings.smsTopupEnabled === true}
                disabled={update.isPending}
                aria-label={t('smsBalance.platform.enabled')}
                onCheckedChange={(v) => update.mutate({ smsTopupEnabled: v })}
              />
              {t('smsBalance.platform.enabled')}
              <InfoHint label={t('smsBalance.platform.enabledHint')} />
            </label>
          </div>
        </MoneyGroup>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          {/* Eskiz narx javobini tekshirish — tannarx rejimidan oldin. */}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm">
            <Button type="button" variant="ghost" size="sm" disabled={check.isPending} onClick={() => check.mutate()}>
              {t('smsBalance.health.priceTitle')}
            </Button>
            <InfoHint label={t('smsBalance.health.priceHint')} />
            {r ? (
              <span className="text-xs text-muted-foreground">
                {!r.found
                  ? t('smsBalance.health.priceNone')
                  : r.recognized != null
                    ? t('smsBalance.health.priceOk', { sum: formatMoney(r.recognized) })
                    : r.answered
                      ? t('smsBalance.health.priceBad')
                      : t('smsBalance.health.priceNoAnswer')}
              </span>
            ) : null}
          </div>
          <Button
            type="button"
            disabled={!dirty || update.isPending}
            onClick={async () => {
              await update.mutateAsync(changes);
              reset();
            }}
          >
            {t('smsBalance.platform.save')}
          </Button>
        </div>
      </div>
    </DetailSection>
  );
}

function MoneyGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</h4>
      <div className="grid gap-4 sm:grid-cols-3">{children}</div>
    </section>
  );
}

function MoneyField({
  id,
  label,
  hint,
  unit,
  min,
  value,
  onChange,
  decimal = false,
}: {
  id: string;
  label: string;
  hint: string;
  unit: string;
  min: number;
  /** Kasr son (foiz: 1.5) — bo'shliq bilan formatlanmaydi, bo'sh qoldirish mumkin. */
  decimal?: boolean;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-1.5 text-sm font-medium" htmlFor={id}>
        {label}
        <InfoHint label={hint} />
      </label>
      <div className="relative">
        {/* Matn maydoni: «100 000» bo'shliq bilan o'qiladi (number input
            bo'shliq ko'rsatmaydi); saqlashda faqat raqamlar olinadi. */}
        <Input
          id={id}
          inputMode={decimal ? 'decimal' : 'numeric'}
          className="pr-14 tabular-nums"
          value={decimal || value === '' ? value : formatNumber(Number(value))}
          onChange={(e) =>
            onChange(
              decimal
                ? e.target.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1')
                : e.target.value.replace(/\D/g, ''),
            )
          }
          onBlur={() => {
            if (value !== '' && Number(value) < min) onChange(String(min));
          }}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
          {unit}
        </span>
      </div>
    </div>
  );
}

/** Izoh — kichik (i) ostida: kartada bir qatordan ortiq kulrang matn bo'lmasin. */
function InfoHint({ label }: { label: string }) {
  return (
    <HintTooltip label={label}>
      <button type="button" className="text-muted-foreground/70 hover:text-foreground" aria-label={label}>
        <Info className="size-3.5" />
      </button>
    </HintTooltip>
  );
}

/** 3. Ulanish va sinov — email, parol, jo'natuvchi; test SMS shu kartada. */
function SmsConnectCard({
  settings,
  testPhone,
  onTestPhone,
}: {
  settings: Settings;
  testPhone: string;
  onTestPhone: (v: string) => void;
}) {
  const { t } = useTranslation();
  const update = useUpdatePlatformSettings();
  const sendSmsTest = useSendSmsTest();
  const configured = settings.eskizConfigured;
  const { value: form, patch, reset } = useServerDraft({
    email: settings.eskizEmail ?? '',
    password: '',
    from: settings.eskizFrom || DEFAULT_FROM,
  });
  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await update.mutateAsync({
      eskizEmail: form.email.trim(),
      eskizFrom: form.from.trim() || DEFAULT_FROM,
      ...(form.password.trim() ? { eskizPassword: form.password.trim() } : {}),
    });
    reset();
  };
  const handleClearPassword = async () => {
    await update.mutateAsync({ eskizPassword: '' });
    reset();
  };
  const handleSendTest = () => {
    const phone = testPhone.trim();
    if (!phone) {
      appToast.error(t('settings.platform.smsTestPhoneRequired'));
      return;
    }
    sendSmsTest.mutate(phone);
  };
  return (
    <DetailSection
      icon={Plug}
      title={
        <span className="flex items-center gap-1.5">
          {t(`${P}.connectTitle`)}
          <InfoHint label={t(`${P}.connectHint`)} />
        </span>
      }
      description={t(`${P}.connectShort`)}
    >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <ConnectField id="eskiz-email" label={t('settings.platform.eskizEmail')} hint={t('settings.platform.eskizEmailHint')}>
              <Input
                id="eskiz-email"
                type="email"
                autoComplete="off"
                placeholder={t('settings.platform.eskizEmailPlaceholder')}
                value={form.email}
                onChange={(e) => patch({ email: e.target.value })}
              />
            </ConnectField>
            <ConnectField id="eskiz-password" label={t('settings.platform.eskizPassword')} hint={t('settings.platform.eskizPasswordHint')}>
              <PasswordInput
                id="eskiz-password"
                autoComplete="off"
                placeholder={settings.eskizPasswordHint ?? t('settings.platform.eskizPasswordPlaceholder')}
                value={form.password}
                onChange={(e) => patch({ password: e.target.value })}
              />
            </ConnectField>
            <ConnectField id="eskiz-from" label={t('settings.platform.eskizFrom')} hint={t('settings.platform.eskizFromHint')}>
              <Input
                id="eskiz-from"
                autoComplete="off"
                className="font-mono"
                placeholder={DEFAULT_FROM}
                value={form.from}
                onChange={(e) => patch({ from: e.target.value })}
              />
            </ConnectField>
          </div>
          {settings.usingEskizEnvFallback ? (
            <InfoCallout tone="warning">{t('settings.platform.eskizEnvFallback')}</InfoCallout>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? t('common.actions.saving') : t('settings.platform.saveSms')}
            </Button>
            {configured && !settings.usingEskizEnvFallback ? (
              <Button type="button" variant="ghost" disabled={update.isPending} onClick={() => void handleClearPassword()}>
                {t('settings.platform.clearEskizPassword')}
              </Button>
            ) : null}
            <span className="flex-1" />
            <Input
              id="eskiz-test-phone"
              type="tel"
              autoComplete="tel"
              aria-label={t('settings.platform.smsTestPhone')}
              className="w-44 font-mono"
              placeholder={t('settings.platform.smsTestPhonePlaceholder')}
              value={testPhone}
              onChange={(e) => onTestPhone(e.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              disabled={!configured || sendSmsTest.isPending}
              title={t(`${P}.testHint`, { text: GATEWAY_TEST_TEXT })}
              onClick={handleSendTest}
            >
              <Send className="size-4" />
              {sendSmsTest.isPending ? t('common.actions.saving') : t(`${P}.testButton`)}
            </Button>
          </div>
        </form>
    </DetailSection>
  );
}

function ConnectField({ id, label, hint, children }: { id: string; label: string; hint: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-1.5 text-sm font-medium" htmlFor={id}>
        {label}
        <InfoHint label={hint} />
      </label>
      {children}
    </div>
  );
}

/**
 * 4. Shablonlar — avval e'tibor kerak bo'lganlari (tasdiqlanmagan), ochiq;
 * tasdiqlanganlari guruhlarda yig'ilgan, bosilsa ochiladi. Namunalardagi
 * «EcoWash Navoiy» — Eskiz'da aynan shu matn bilan tasdiqlangan namuna
 * (`matchEskizTemplate` matnni to'liq solishtiradi): o'zgartirilsa holatlar yo'qoladi.
 */
function SmsTemplatesCard({
  configured,
  copied,
  onCopy,
  onTry,
}: {
  configured: boolean;
  copied: string | null;
  onCopy: (text: string) => void;
  onTry: (target: TryTarget) => void;
}) {
  const { t } = useTranslation();
  const { data: templates } = useSmsTemplates();
  const eskiz = useEskizTemplateStatus(configured);
  const companyCodes = useCompanyCodeTemplates(configured);
  const [open, setOpen] = useState<string | null>(null);
  const list: Template[] = templates ?? [{ kind: 'password_reset', text: OTP_TEMPLATE_SAMPLE }];
  const groups = groupTemplates(list);
  const eskizData = configured && eskiz.data && !eskiz.data.error ? eskiz.data : null;
  const statusOf = (text: string) => eskizLookup(eskizData, text);
  const approved = (text: string) => statusOf(text)?.state === 'approved';
  const attention = eskizData ? list.filter((tpl) => !approved(tpl.text)) : [];
  const codes = companyCodes.data && !companyCodes.data.error ? companyCodes.data.companies : [];
  const codesLeft = codes.filter((c) => c.approved < c.templates.length).length;
  const groupOf = (tpl: Template) => groups.find((g) => g.items.some((i) => i.tpl === tpl))?.key ?? 'other';
  const row = (tpl: Template) => (
    <TemplateRow
      key={tpl.text}
      tpl={tpl}
      configured={configured}
      eskizShown={Boolean(eskizData)}
      submittable={groupOf(tpl) === 'codes'}
      status={statusOf(tpl.text)}
      copied={copied}
      onCopy={onCopy}
      onTry={() =>
        onTry({
          tpl,
          title: templateTitle(t, tpl),
          company: groupOf(tpl) === 'codes' ? 'Cleanet' : undefined,
        })
      }
    />
  );
  const toggle = (key: string) => setOpen((cur) => (cur === key ? null : key));
  return (
    <DetailSection
      icon={FileText}
      title={
        <span className="flex items-center gap-1.5">
          {t(`${P}.templates.title`)}
          <InfoHint label={t(`${P}.templates.hint`)} />
        </span>
      }
      description={
        eskizData
          ? attention.length
            ? t(`${P}.templates.summary`, { approved: list.length - attention.length, attention: attention.length })
            : t(`${P}.templates.summaryAll`, { count: list.length })
          : undefined
      }
      action={
        <div className="flex items-center gap-1">
          {configured ? (
            <HintTooltip label={t(`${P}.eskiz.refresh`)}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t(`${P}.eskiz.refresh`)}
                disabled={eskiz.isFetching || companyCodes.isFetching}
                onClick={() => {
                  void eskiz.refetch();
                  void companyCodes.refetch();
                }}
              >
                <RefreshCw className={cn('size-4', (eskiz.isFetching || companyCodes.isFetching) && 'animate-spin')} />
              </Button>
            </HintTooltip>
          ) : null}
          <Button type="button" variant="outline" size="sm" asChild>
            <a href={ESKIZ_CABINET_URL} target="_blank" rel="noopener noreferrer">
              {t(`${P}.templates.cabinet`)}
              <ExternalLink className="size-4" />
            </a>
          </Button>
        </div>
      }
    >
      <div className="space-y-4">

        {!configured ? (
          <InfoCallout tone="info">{t(`${P}.eskiz.notConfigured`)}</InfoCallout>
        ) : eskiz.isLoading ? (
          <LoadingState kind="data" />
        ) : eskiz.data?.error ? (
          <InfoCallout tone="warning">{t(`${P}.eskiz.error`, { error: eskiz.data.error })}</InfoCallout>
        ) : null}

        {attention.length ? (
          <section className="space-y-2">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t(`${P}.templates.attention`)}
            </h4>
            <ul className="space-y-2">{attention.map(row)}</ul>
          </section>
        ) : null}

        <section>
          <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {eskizData ? t(`${P}.templates.approved`) : t(`${P}.templates.all`)}
          </h4>
          <ul className="divide-y rounded-xl ring-1 ring-border">
            {groups.map((g) => {
              const items = g.items.map((i) => i.tpl).filter((tpl) => !eskizData || approved(tpl.text));
              if (!items.length) return null;
              const key = `g:${g.key}`;
              return (
                <FoldRow
                  key={key}
                  title={t(`${P}.groups.${g.key}`)}
                  aside={<span className="text-sm text-muted-foreground">{t(`${P}.templates.count`, { count: items.length })}</span>}
                  open={open === key}
                  onToggle={() => toggle(key)}
                >
                  <ul className="space-y-2">{items.map(row)}</ul>
                </FoldRow>
              );
            })}
            {configured ? (
              <FoldRow
                title={t(`${P}.companyCodes.title`)}
                aside={
                  codes.length ? (
                    <Badge variant={codesLeft ? 'warning' : 'success'}>
                      {codesLeft
                        ? t(`${P}.templates.codesLeft`, { count: codesLeft })
                        : t(`${P}.companyCodes.allApproved`)}
                    </Badge>
                  ) : null
                }
                open={open === 'codes'}
                onToggle={() => toggle('codes')}
              >
                <CompanyCodeSection
                  data={companyCodes.data ?? null}
                  loading={companyCodes.isLoading}
                  copied={copied}
                  onCopy={onCopy}
                  onTry={(tpl, title, company) => onTry({ tpl, title, company })}
                />
              </FoldRow>
            ) : null}
          </ul>
        </section>
      </div>
    </DetailSection>
  );
}

function FoldRow({
  title,
  aside,
  open,
  onToggle,
  children,
}: {
  title: string;
  aside?: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none hover:bg-muted/30 focus-visible:bg-muted/40"
        aria-expanded={open}
        onClick={onToggle}
      >
        <ChevronRight
          className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')}
          aria-hidden
        />
        <span className="min-w-0 flex-1 text-sm font-medium">{title}</span>
        {aside}
      </button>
      {/* Ichidagi kartalar sarlavhaga tegmasin (owner 2026-12-06). */}
      {open ? <div className="border-t px-4 pb-4 pt-3">{children}</div> : null}
    </li>
  );
}

/**
 * Bitta namuna: nomi, Eskiz holati, ixcham tugmalar (sinov, izoh, nusxa) va
 * matn. Tugmalar belgili — 28 ta qatorda uchtadan yozuvli tugma sahifani
 * to'ldirardi (2026-12-06); nomi tooltip'da.
 */
function TemplateRow({
  tpl,
  configured,
  eskizShown,
  submittable = false,
  status,
  copied,
  onCopy,
  onTry,
}: {
  tpl: Template;
  configured: boolean;
  eskizShown: boolean;
  /**
   * Kod matni — Eskiz'ga API orqali, izohsiz yuboriladi (2026-12-04):
   * unda korxona nomi o'zgarmas, API tashlaydigan izoh kerak emas.
   */
  submittable?: boolean;
  status: EskizHit;
  copied: string | null;
  onCopy: (text: string) => void;
  onTry: () => void;
}) {
  const { t } = useTranslation();
  const submit = useSubmitCodeTemplate();
  const viaApi = submittable && !(tpl.vars ?? []).some((v) => v.kind === 'company');
  const iconButton = (label: string, icon: ReactNode, onClick: () => void) => (
    <HintTooltip label={label}>
      <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={label} onClick={onClick}>
        {icon}
      </Button>
    </HintTooltip>
  );
  return (
    <li className="space-y-2 rounded-xl p-3 ring-1 ring-border">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-sm font-medium">{templateTitle(t, tpl)}</p>
        {eskizShown ? <EskizStateBadge status={status} /> : null}
        <div className="flex shrink-0 items-center gap-0.5">
          {configured ? iconButton(t('settings.platform.smsPage.try'), <Send className="size-4" />, onTry) : null}
          {tpl.note && !viaApi
            ? iconButton(
                t('settings.platform.smsPage.noteButton'),
                copied === tpl.note ? <Check className="size-4" /> : <StickyNote className="size-4" />,
                () => onCopy(tpl.note!),
              )
            : null}
          {viaApi && eskizShown && needsCabinet(status) ? (
            <Button type="button" size="sm" disabled={submit.isPending} onClick={() => submit.mutate(tpl.text)}>
              <Upload className="size-4" />
              {submit.isPending
                ? t('settings.platform.smsPage.eskiz.submitting')
                : t('settings.platform.smsPage.eskiz.submit')}
            </Button>
          ) : (
            iconButton(
              t('settings.platform.smsTemplateCopy'),
              copied === tpl.text ? <Check className="size-4" /> : <Copy className="size-4" />,
              () => onCopy(tpl.text),
            )
          )}
        </div>
      </div>
      <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm leading-relaxed text-foreground">
        <HighlightedSample text={tpl.text} vars={tpl.vars} />
      </p>
      {/* Eskiz API izohni tashlaydi (2026-12-02) — korxona nomi
          o'zgaruvchan shablon faqat Eskiz kabinetidan, matn va izoh bilan. */}
      {eskizShown && needsCabinet(status) && !viaApi ? (
        <p className="text-xs text-muted-foreground">
          {t(
            tpl.note
              ? 'settings.platform.smsPage.eskiz.addInCabinetNote'
              : 'settings.platform.smsPage.eskiz.addInCabinet',
          )}
        </p>
      ) : null}
    </li>
  );
}

/**
 * Korxonalarning kod matnlari. Eskiz kod SMS'ida korxona nomini o'zgaruvchan
 * qilmaydi (2026-12-03) — har korxona matni alohida qo'shiladi; tasdiqlanguncha
 * kod «Cleanet» nomi bilan ketadi (server o'zi tekshiradi).
 */
function CompanyCodeSection({
  data,
  loading,
  copied,
  onCopy,
  onTry,
}: {
  data: CompanyCodeTemplates | null;
  loading: boolean;
  copied: string | null;
  onCopy: (text: string) => void;
  onTry: (tpl: Template, title: string, company: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const submitMissing = useSubmitMissingCodeTemplates();
  const missing = (data?.companies ?? []).some((c) => c.templates.some((tpl) => !tpl.eskiz));
  if (loading) return <LoadingState kind="data" />;
  if (data?.error) {
    return <InfoCallout tone="warning">{t('settings.platform.smsPage.eskiz.error', { error: data.error })}</InfoCallout>;
  }
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-xs text-muted-foreground">
          {t('settings.platform.smsPage.companyCodes.hint')}
        </p>
        {missing ? (
          <Button type="button" size="sm" disabled={submitMissing.isPending} onClick={() => submitMissing.mutate()}>
            <Upload className="size-4" />
            {submitMissing.isPending
              ? t('settings.platform.smsPage.eskiz.submitting')
              : t('settings.platform.smsPage.companyCodes.submitMissing')}
          </Button>
        ) : null}
      </div>
      <ul className="space-y-2">
        {(data?.companies ?? []).map((c) => {
          const done = c.approved === c.templates.length;
          const expanded = open === c.id;
          return (
            <li key={c.id} className="rounded-xl ring-1 ring-border">
              <button
                type="button"
                className="flex w-full items-center gap-3 px-3.5 py-3 text-left"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : c.id)}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{c.name}</p>
                  {c.shown !== c.name ? (
                    <p className="truncate text-xs text-muted-foreground">
                      {t('settings.platform.smsPage.companyCodes.shown', { name: c.shown })}
                    </p>
                  ) : null}
                </div>
                <Badge variant={done ? 'success' : 'warning'}>
                  {done
                    ? t('settings.platform.smsPage.companyCodes.allApproved')
                    : t('settings.platform.smsPage.companyCodes.partly', {
                        approved: c.approved,
                        total: c.templates.length,
                      })}
                </Badge>
                <ChevronDown
                  className={cn('size-4 shrink-0 text-muted-foreground transition-transform', expanded && 'rotate-180')}
                />
              </button>
              {expanded ? (
                <div className="space-y-2 border-t p-3">
                  {!done ? (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {t('settings.platform.smsPage.companyCodes.fallback')}
                    </p>
                  ) : null}
                  <ul className="space-y-2">
                    {c.templates.map((tpl) => (
                      <TemplateRow
                        key={tpl.text}
                        tpl={tpl}
                        configured
                        eskizShown
                        submittable
                        status={tpl.eskiz}
                        copied={copied}
                        onCopy={onCopy}
                        onTry={() => onTry(tpl, `${c.shown} — ${templateTitle(t, tpl)}`, c.shown)}
                      />
                    ))}
                  </ul>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type EskizHit = EskizTemplateStatus['items'][number]['eskiz'];

/** Namunaning Eskiz'dagi qatori (server matni bo'yicha moslagan). */
function eskizLookup(data: EskizTemplateStatus | null, text: string): EskizHit {
  return data?.items.find((i) => i.text === text)?.eskiz ?? null;
}

/** Eskiz kabinetiga qo'shilishi kerak: hali yo'q yoki rad etilgan. */
function needsCabinet(hit: EskizHit): boolean {
  return hit == null || hit.state === 'rejected';
}

const ESKIZ_BADGE: Record<EskizTemplateState, 'success' | 'warning' | 'info' | 'danger' | 'muted'> = {
  approved: 'success',
  moderation: 'warning',
  in_process: 'info',
  rejected: 'danger',
  unknown: 'muted',
};

function EskizStateBadge({ status }: { status: EskizHit }) {
  const { t } = useTranslation();
  if (!status) {
    return <Badge variant="muted">{t('settings.platform.smsPage.eskiz.notSent')}</Badge>;
  }
  return (
    <Badge variant={ESKIZ_BADGE[status.state]} title={status.raw}>
      {status.state === 'unknown'
        ? t('settings.platform.smsPage.eskiz.unknown', { raw: status.raw || '—' })
        : t(`settings.platform.smsPage.eskiz.${status.state}`)}
    </Badge>
  );
}

/** Kartaning nomi: holati bo'lsa aniq holat, aks holda tur nomi. */
function templateTitle(t: (key: string) => string, tpl: Template): string {
  if (tpl.variant && !tpl.variant.endsWith('.default')) {
    return t(`settings.platform.smsVariant.${tpl.variant}`);
  }
  return t(`settings.platform.smsKind.${tpl.kind}`);
}
