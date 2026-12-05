import { useState, type FormEvent, type ReactNode } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  Send,
  StickyNote,
  Upload,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { appToast } from '@/lib/app-toast';
import { InfoCallout, LoadingState } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { EskizHealthCard } from './EskizHealthCard';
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

/** Platforma SMS (Eskiz) — xodim parol kodi va Telegramsiz mijozga SMS. */
export function PlatformSmsTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = usePlatformSettings(true);
  const updatePlatform = useUpdatePlatformSettings();
  const sendSmsTest = useSendSmsTest();
  const authPhone = useAuthStore((s) => s.user?.phone ?? '');
  const [copied, setCopied] = useState<string | null>(null);
  const { data: templates } = useSmsTemplates();
  const [testPhone, setTestPhone] = useState(authPhone);
  const eskiz = useEskizTemplateStatus(Boolean(settings?.eskizConfigured));
  const companyCodes = useCompanyCodeTemplates(Boolean(settings?.eskizConfigured));
  const [trying, setTrying] = useState<{
    tpl: Template;
    title: string;
    company?: string;
  } | null>(null);

  const { value: form, patch, reset } = useServerDraft({
    email: settings?.eskizEmail ?? '',
    password: '',
    from: settings?.eskizFrom || DEFAULT_FROM,
    monthlyLimit: String(settings?.smsMonthlyCompanyLimit ?? 300),
  });

  if (isLoading || !settings) {
    return <LoadingState kind="data" />;
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await updatePlatform.mutateAsync({
      eskizEmail: form.email.trim(),
      eskizFrom: form.from.trim() || DEFAULT_FROM,
      smsMonthlyCompanyLimit: Math.max(0, Math.floor(Number(form.monthlyLimit) || 0)),
      ...(form.password.trim() ? { eskizPassword: form.password.trim() } : {}),
    });
    reset();
  };

  const handleClearPassword = async () => {
    await updatePlatform.mutateAsync({ eskizPassword: '' });
    reset();
  };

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

  const handleSendTest = () => {
    const phone = testPhone.trim() || authPhone;
    if (!phone) {
      appToast.error(t('settings.platform.smsTestPhoneRequired'));
      return;
    }
    sendSmsTest.mutate(phone);
  };

  const configured = settings.eskizConfigured;
  const smsOn = settings.smsEnabled !== false;
  const list: Template[] = templates ?? [
    { kind: 'password_reset', text: OTP_TEMPLATE_SAMPLE },
  ];
  const groups = groupTemplates(list);
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const eskizData = configured && eskiz.data && !eskiz.data.error ? eskiz.data : null;
  const eskizOf = (text: string) => eskizLookup(eskizData, text);
  return (
    <div className="space-y-6">
      {/* Sarlavha: holat va ish tartibi */}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <MessageSquare className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold">
                  {t('settings.platform.smsTitle')}
                </h2>
                <Badge variant={configured ? 'success' : 'muted'}>
                  {configured
                    ? t('settings.platform.smsPage.statusOn')
                    : t('settings.platform.smsPage.statusOff')}
                </Badge>
                {!smsOn ? (
                  <Badge variant="warning">{t('settings.platform.smsPage.pausedBadge')}</Badge>
                ) : null}
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t('settings.platform.smsPage.subtitle')}
              </p>
            </div>
          </div>
          {/* Umumiy o'chirgich — Eskiz balansi tugasa yoki xato topilsa bir
              bosishda hamma SMS to'xtaydi (Telegram ishlayveradi). */}
          <div
            className={cn(
              'flex items-start gap-3 rounded-xl border px-4 py-3',
              smsOn ? 'border-border/70' : 'border-amber-300/70 bg-amber-50/60 dark:border-amber-500/30 dark:bg-amber-500/10',
            )}
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                {t(smsOn ? 'settings.platform.smsPage.switchOn' : 'settings.platform.smsPage.switchOff')}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {t(smsOn ? 'settings.platform.smsPage.switchOnHint' : 'settings.platform.smsPage.switchOffHint')}
              </p>
            </div>
            <Switch
              checked={smsOn}
              disabled={updatePlatform.isPending}
              aria-label={t('settings.platform.smsPage.switchLabel')}
              onCheckedChange={(v) => {
                if (!v && !window.confirm(t('settings.platform.smsPage.switchConfirm'))) return;
                updatePlatform.mutate({ smsEnabled: v });
              }}
            />
          </div>
          <ol className="grid gap-2 sm:grid-cols-3">
            {(['step1', 'step2', 'step3'] as const).map((key, i) => (
              <li
                key={key}
                className="flex items-center gap-2.5 rounded-xl border border-border/70 px-3 py-2.5"
              >
                <StepNo n={i + 1} />
                <span className="text-sm font-medium">
                  {t(`settings.platform.smsPage.${key}`)}
                </span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      {/* 1. Ulanish */}
      <Card>
        <StepHeader
          n={1}
          title={t('settings.platform.smsPage.connectTitle')}
          hint={t('settings.platform.smsPage.connectHint')}
        />
        <CardContent className="pt-0">
          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="eskiz-email"
                label={t('settings.platform.eskizEmail')}
                hint={t('settings.platform.eskizEmailHint')}
              >
                <Input
                  id="eskiz-email"
                  type="email"
                  autoComplete="off"
                  placeholder={t('settings.platform.eskizEmailPlaceholder')}
                  value={form.email}
                  onChange={(e) => patch({ email: e.target.value })}
                />
              </Field>
              <Field
                id="eskiz-password"
                label={t('settings.platform.eskizPassword')}
                hint={t('settings.platform.eskizPasswordHint')}
              >
                <PasswordInput
                  id="eskiz-password"
                  autoComplete="off"
                  placeholder={
                    settings.eskizPasswordHint ??
                    t('settings.platform.eskizPasswordPlaceholder')
                  }
                  value={form.password}
                  onChange={(e) => patch({ password: e.target.value })}
                />
              </Field>
              <Field
                id="eskiz-from"
                label={t('settings.platform.eskizFrom')}
                hint={t('settings.platform.eskizFromHint')}
              >
                <Input
                  id="eskiz-from"
                  autoComplete="off"
                  className="font-mono"
                  placeholder={DEFAULT_FROM}
                  value={form.from}
                  onChange={(e) => patch({ from: e.target.value })}
                />
              </Field>
              <Field
                id="sms-monthly-limit"
                label={t('settings.platform.smsMonthlyLimit')}
                hint={t('settings.platform.smsMonthlyLimitHint')}
              >
                <Input
                  id="sms-monthly-limit"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  className="tabular-nums"
                  value={form.monthlyLimit}
                  onChange={(e) => patch({ monthlyLimit: e.target.value })}
                />
              </Field>
            </div>

            {settings.usingEskizEnvFallback && (
              <InfoCallout tone="warning">
                {t('settings.platform.eskizEnvFallback')}
              </InfoCallout>
            )}

            <div className="flex flex-wrap gap-2 border-t border-border/60 pt-4">
              <Button type="submit" disabled={updatePlatform.isPending}>
                {updatePlatform.isPending
                  ? t('common.actions.saving')
                  : t('settings.platform.saveSms')}
              </Button>
              {configured && !settings.usingEskizEnvFallback && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={updatePlatform.isPending}
                  onClick={() => void handleClearPassword()}
                >
                  {t('settings.platform.clearEskizPassword')}
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Eskiz hisobi yetarlimi va narx javobini oldindan tekshirish. */}
      <EskizHealthCard />

      {/* Reklama SMS balansi qoidalari — o'z kartasi, o'z saqlashi. */}
      <PromoBalanceSettingsCard settings={settings} />

      {/* 2. Sinab ko'rish */}
      <Card>
        <StepHeader
          n={2}
          title={t('settings.platform.smsPage.testTitle')}
          hint={t('settings.platform.smsPage.testHint', { text: GATEWAY_TEST_TEXT })}
        />
        <CardContent className="space-y-2 pt-0">
          <label className="text-sm font-medium" htmlFor="eskiz-test-phone">
            {t('settings.platform.smsTestPhone')}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="eskiz-test-phone"
              type="tel"
              autoComplete="tel"
              className="font-mono sm:max-w-xs"
              placeholder={t('settings.platform.smsTestPhonePlaceholder')}
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
            />
            <Button
              type="button"
              disabled={!configured || sendSmsTest.isPending}
              onClick={handleSendTest}
            >
              <Send className="size-4" />
              {sendSmsTest.isPending
                ? t('common.actions.saving')
                : t('settings.platform.smsSendTest')}
            </Button>
          </div>
          {!configured ? (
            <p className="text-xs text-muted-foreground">
              {t('settings.platform.smsPage.testNeedConnect')}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {/* 3. Shablonlar */}
      <Card>
        <StepHeader
          n={3}
          title={t('settings.platform.smsPage.templatesTitle', { count: total })}
          hint={t('settings.platform.smsTemplatesHint')}
          action={
            <Button type="button" variant="outline" size="sm" asChild>
              <a href={ESKIZ_CABINET_URL} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" />
                {t('settings.platform.smsOpenCabinet')}
              </a>
            </Button>
          }
        />
        <CardContent className="space-y-6 pt-0">
          <EskizStatusBar
            configured={configured}
            loading={eskiz.isLoading}
            fetching={eskiz.isFetching}
            data={eskiz.data ?? null}
            samples={list}
            onRefresh={() => void eskiz.refetch()}
          />
          {groups.map((group) => (
            <section key={group.key} className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t(`settings.platform.smsPage.groups.${group.key}`)}
              </h3>
              <ul className="space-y-2.5">
                {group.items.map(({ tpl, no }) => (
                  <TemplateRow
                    key={tpl.text}
                    tpl={tpl}
                    no={no}
                    configured={configured}
                    eskizShown={Boolean(eskizData)}
                    submittable={group.key === 'codes'}
                    status={eskizOf(tpl.text)}
                    copied={copied}
                    onCopy={(text) => void copyTemplate(text)}
                    onTry={() =>
                      setTrying({
                        tpl,
                        title: templateTitle(t, tpl),
                        // Kod SMS'i umumiy namunada «Cleanet» nomi bilan.
                        company: group.key === 'codes' ? 'Cleanet' : undefined,
                      })
                    }
                  />
                ))}
              </ul>
              {group.key === 'codes' ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t('settings.platform.smsPage.companyCodes.groupHint')}
                </p>
              ) : null}
            </section>
          ))}
          {configured ? (
            <CompanyCodeSection
              data={companyCodes.data ?? null}
              loading={companyCodes.isLoading}
              fetching={companyCodes.isFetching}
              onRefresh={() => void companyCodes.refetch()}
              copied={copied}
              onCopy={(text) => void copyTemplate(text)}
              onTry={(tpl, title, company) => setTrying({ tpl, title, company })}
            />
          ) : null}
        </CardContent>
      </Card>
      <SmsTemplateTestDialog
        template={trying?.tpl ?? null}
        title={trying?.title ?? ''}
        company={trying?.company}
        defaultPhone={testPhone.trim() || authPhone}
        onClose={() => setTrying(null)}
      />
    </div>
  );
}

/** Bitta namuna: nomi, Eskiz holati, sinov / izoh / nusxa tugmalari va matn. */
function TemplateRow({
  tpl,
  no,
  configured,
  eskizShown,
  submittable = false,
  status,
  copied,
  onCopy,
  onTry,
}: {
  tpl: Template;
  no?: number;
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
  return (
    <li className="flex gap-3 rounded-xl border border-border/70 bg-card p-3.5">
      {no != null ? <StepNo n={no} /> : null}
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <p className="text-sm font-medium">{templateTitle(t, tpl)}</p>
            {eskizShown ? <EskizStateBadge status={status} /> : null}
          </div>
          <div className="flex shrink-0 flex-wrap gap-1.5">
            {configured ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                title={t('settings.platform.smsPage.tryHint')}
                onClick={onTry}
              >
                <Send className="size-4" />
                {t('settings.platform.smsPage.try')}
              </Button>
            ) : null}
            {tpl.note && !viaApi ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => onCopy(tpl.note!)}>
                {copied === tpl.note ? <Check className="size-4" /> : <StickyNote className="size-4" />}
                {copied === tpl.note
                  ? t('settings.platform.smsTemplateCopiedShort')
                  : t('settings.platform.smsPage.noteButton')}
              </Button>
            ) : null}
            {viaApi && eskizShown && needsCabinet(status) ? (
              <Button
                type="button"
                size="sm"
                disabled={submit.isPending}
                onClick={() => submit.mutate(tpl.text)}
              >
                <Upload className="size-4" />
                {submit.isPending
                  ? t('settings.platform.smsPage.eskiz.submitting')
                  : t('settings.platform.smsPage.eskiz.submit')}
              </Button>
            ) : (
              <Button type="button" variant="outline" size="sm" onClick={() => onCopy(tpl.text)}>
                {copied === tpl.text ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied === tpl.text
                  ? t('settings.platform.smsTemplateCopiedShort')
                  : t('settings.platform.smsTemplateCopy')}
              </Button>
            )}
          </div>
        </div>
        <p className="rounded-lg bg-muted/50 px-3 py-2.5 text-sm leading-relaxed text-foreground">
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
      </div>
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
  fetching,
  onRefresh,
  copied,
  onCopy,
  onTry,
}: {
  data: CompanyCodeTemplates | null;
  loading: boolean;
  fetching: boolean;
  onRefresh: () => void;
  copied: string | null;
  onCopy: (text: string) => void;
  onTry: (tpl: Template, title: string, company: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const submitMissing = useSubmitMissingCodeTemplates();
  const missing = (data?.companies ?? []).some((c) => c.templates.some((tpl) => !tpl.eskiz));
  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t('settings.platform.smsPage.companyCodes.title')}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t('settings.platform.smsPage.companyCodes.hint')}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" variant="ghost" size="sm" disabled={fetching} onClick={onRefresh}>
            <RefreshCw className={cn('size-4', fetching && 'animate-spin')} />
            {t('settings.platform.smsPage.eskiz.refresh')}
          </Button>
          {missing && !data?.error ? (
            <Button
              type="button"
              size="sm"
              disabled={submitMissing.isPending}
              onClick={() => submitMissing.mutate()}
            >
              <Upload className="size-4" />
              {submitMissing.isPending
                ? t('settings.platform.smsPage.eskiz.submitting')
                : t('settings.platform.smsPage.companyCodes.submitMissing')}
            </Button>
          ) : null}
        </div>
      </div>
      {loading ? (
        <LoadingState kind="data" />
      ) : data?.error ? (
        <InfoCallout tone="warning">
          {t('settings.platform.smsPage.eskiz.error', { error: data.error })}
        </InfoCallout>
      ) : (
        <ul className="space-y-2">
          {(data?.companies ?? []).map((c) => {
            const done = c.approved === c.templates.length;
            const expanded = open === c.id;
            return (
              <li key={c.id} className="rounded-xl border border-border/70 bg-card">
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
                    className={cn(
                      'size-4 shrink-0 text-muted-foreground transition-transform',
                      expanded && 'rotate-180',
                    )}
                  />
                </button>
                {expanded ? (
                  <div className="space-y-2 border-t border-border/70 p-3">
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
      )}
    </section>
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

/** Shablonlar tepasida: Eskiz'dagi umumiy holat. */
function EskizStatusBar({
  configured,
  loading,
  fetching,
  data,
  samples,
  onRefresh,
}: {
  configured: boolean;
  loading: boolean;
  fetching: boolean;
  data: EskizTemplateStatus | null;
  samples: Template[];
  onRefresh: () => void;
}) {
  const { t } = useTranslation();
  if (!configured) {
    return <InfoCallout tone="info">{t('settings.platform.smsPage.eskiz.notConfigured')}</InfoCallout>;
  }
  if (loading) return <LoadingState kind="data" />;
  if (data?.error) {
    return (
      <InfoCallout tone="warning">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>{t('settings.platform.smsPage.eskiz.error', { error: data.error })}</span>
          <Button type="button" variant="outline" size="sm" onClick={onRefresh}>
            <RefreshCw className={cn('size-4', fetching && 'animate-spin')} />
            {t('settings.platform.smsPage.eskiz.refresh')}
          </Button>
        </div>
      </InfoCallout>
    );
  }
  if (!data) return null;
  const counts = {
    approved: 0,
    moderation: 0,
    in_process: 0,
    rejected: 0,
    unknown: 0,
    notSent: 0,
  };
  for (const tpl of samples) {
    const hit = eskizLookup(data, tpl.text);
    if (!hit) counts.notSent += 1;
    else counts[hit.state] += 1;
  }
  const parts = (
    [
      ['approved', 'sumApproved'],
      ['moderation', 'sumModeration'],
      ['in_process', 'sumInProcess'],
      ['rejected', 'sumRejected'],
      ['unknown', 'sumUnknown'],
      ['notSent', 'sumNotSent'],
    ] as const
  )
    .filter(([k]) => counts[k] > 0)
    .map(([k, key]) => t(`settings.platform.smsPage.eskiz.${key}`, { count: counts[k] }));

  return (
    <div className="space-y-2 rounded-xl border border-border/70 bg-muted/30 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">{t('settings.platform.smsPage.eskiz.statusTitle')}</p>
          <p className="text-sm text-muted-foreground">{parts.join(' · ')}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={fetching}
            onClick={onRefresh}
          >
            <RefreshCw className={cn('size-4', fetching && 'animate-spin')} />
            {t('settings.platform.smsPage.eskiz.refresh')}
          </Button>
        </div>
      </div>
      {data.others > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('settings.platform.smsPage.eskiz.others', { count: data.others })}
        </p>
      ) : null}
    </div>
  );
}

/** Kartaning nomi: holati bo'lsa aniq holat, aks holda tur nomi. */
function templateTitle(t: (key: string) => string, tpl: Template): string {
  if (tpl.variant && !tpl.variant.endsWith('.default')) {
    return t(`settings.platform.smsVariant.${tpl.variant}`);
  }
  return t(`settings.platform.smsKind.${tpl.kind}`);
}

/** Tartib raqami — bosqichlar va shablonlar uchun bitta ko'rinish. */
function StepNo({ n }: { n: number }) {
  return (
    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold tabular-nums text-primary">
      {n}
    </span>
  );
}

function StepHeader({
  n,
  title,
  hint,
  action,
}: {
  n: number;
  title: string;
  hint: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 p-5">
      <StepNo n={n} />
      <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold leading-7">{title}</h3>
          <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{hint}</p>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </div>
  );
}

/**
 * Reklama SMS balansi: ustama, eng kam to'ldirish, kirish kodlari zaxirasi
 * va Click orqali to'ldirish o'chirgichi (standart O'CHIQ — yuborish yo'li
 * qurilmaguncha pul olinmasin). Faqat O'ZGARGAN maydon yuboriladi.
 */
function PromoBalanceSettingsCard({
  settings,
}: {
  settings: {
    smsPromoMarkupPct?: number;
    smsTopupMin?: number;
    smsServiceReserve?: number;
    smsTopupEnabled?: boolean;
    smsPromoPartPrice?: number;
    smsServicePartPrice?: number;
    smsPromoGift?: number;
  };
}) {
  const { t } = useTranslation();
  const update = useUpdatePlatformSettings();
  const initial = {
    markup: String(settings.smsPromoMarkupPct ?? 20),
    min: String(settings.smsTopupMin ?? 100000),
    reserve: String(settings.smsServiceReserve ?? 300000),
    partPrice: String(settings.smsPromoPartPrice ?? 370),
    servicePartPrice: String(settings.smsServicePartPrice ?? 170),
    gift: String(settings.smsPromoGift ?? 20000),
  };
  const { value: form, patch, reset } = useServerDraft(initial);
  const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
  const changes = {
    ...(form.markup !== initial.markup ? { smsPromoMarkupPct: num(form.markup) } : {}),
    ...(form.min !== initial.min ? { smsTopupMin: Math.max(1000, num(form.min)) } : {}),
    ...(form.reserve !== initial.reserve ? { smsServiceReserve: num(form.reserve) } : {}),
    ...(form.partPrice !== initial.partPrice ? { smsPromoPartPrice: Math.max(1, num(form.partPrice)) } : {}),
    ...(form.servicePartPrice !== initial.servicePartPrice
      ? { smsServicePartPrice: Math.max(1, num(form.servicePartPrice)) }
      : {}),
    ...(form.gift !== initial.gift ? { smsPromoGift: num(form.gift) } : {}),
  };
  const dirty = Object.keys(changes).length > 0;
  return (
    <Card>
      <CardContent className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold">{t('smsBalance.platform.title')}</p>
            <p className="text-sm text-muted-foreground">{t('smsBalance.platform.hint')}</p>
          </div>
        </div>
        <div className="flex items-start justify-between gap-4 rounded-lg bg-muted/40 p-4">
          <div className="min-w-0">
            <p className="text-sm font-medium">{t('smsBalance.platform.enabled')}</p>
            <p className="text-xs text-muted-foreground">{t('smsBalance.platform.enabledHint')}</p>
          </div>
          <Switch
            checked={settings.smsTopupEnabled === true}
            disabled={update.isPending}
            aria-label={t('smsBalance.platform.enabled')}
            onCheckedChange={(v) => update.mutate({ smsTopupEnabled: v })}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="sms-markup" label={t('smsBalance.platform.markup')} hint={t('smsBalance.platform.markupHint')}>
            <Input id="sms-markup" type="number" min={0} max={500} inputMode="numeric" className="tabular-nums" value={form.markup} onChange={(e) => patch({ markup: e.target.value })} />
          </Field>
          <Field id="sms-topup-min" label={t('smsBalance.platform.min')} hint={t('smsBalance.platform.minHint')}>
            <Input id="sms-topup-min" type="number" min={1000} inputMode="numeric" className="tabular-nums" value={form.min} onChange={(e) => patch({ min: e.target.value })} />
          </Field>
          <Field id="sms-reserve" label={t('smsBalance.platform.reserve')} hint={t('smsBalance.platform.reserveHint')}>
            <Input id="sms-reserve" type="number" min={0} inputMode="numeric" className="tabular-nums" value={form.reserve} onChange={(e) => patch({ reserve: e.target.value })} />
          </Field>
          <Field id="sms-part-price" label={t('smsBalance.platform.partPrice')} hint={t('smsBalance.platform.partPriceHint')}>
            <Input id="sms-part-price" type="number" min={1} inputMode="numeric" className="tabular-nums" value={form.partPrice} onChange={(e) => patch({ partPrice: e.target.value })} />
          </Field>
          <Field id="sms-service-part-price" label={t('smsBalance.platform.servicePartPrice')} hint={t('smsBalance.platform.servicePartPriceHint')}>
            <Input id="sms-service-part-price" type="number" min={1} inputMode="numeric" className="tabular-nums" value={form.servicePartPrice} onChange={(e) => patch({ servicePartPrice: e.target.value })} />
          </Field>
          <Field id="sms-promo-gift" label={t('smsBalance.platform.gift')} hint={t('smsBalance.platform.giftHint')}>
            <Input id="sms-promo-gift" type="number" min={0} inputMode="numeric" className="tabular-nums" value={form.gift} onChange={(e) => patch({ gift: e.target.value })} />
          </Field>
        </div>
        <div className="flex justify-end border-t border-border/60 pt-4">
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
      </CardContent>
    </Card>
  );
}

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      {children}
      <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
    </div>
  );
}
