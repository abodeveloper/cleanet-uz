import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Link2, MessageSquare, MessagesSquare, Send, Type, Users, type LucideIcon } from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { KabinetLinkRow } from './KabinetLinkRow';
import { ChoiceRow, InfoCallout, LoadingState, UnsavedChangesBar, SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  useCustomerSms,
  useNotificationSettings,
  useUpdateCustomerSms,
  useUpdateNotificationSettings,
  type CustomerSmsOverview,
  type NotificationPreferences,
  type NotificationSettingsResponse,
  type NotificationTopicSetting,
} from '@/modules/notifications';
import { useSmsBalance, useSmsPaidReturn } from '@/modules/sms-balance';

const M = 'customerMessages';
const A = 'smsSection.auto';
/** «Kirish kodlari» o'chiq bo'lsa yuboriladigan guruhlar (qolgan uchtasi doim yoqiq). */
const GROUPS_WITHOUT_CODES = ['order', 'schedule', 'money'];
const REASONS = ['opted_out', 'failed', 'no_balance', 'limit', 'not_configured'] as const;

/**
 * Bosqichlar — rahbar xabarni buyurtma yo'lida qidiradi. Ro'yxatda yo'q yangi
 * mavzu oxirgi bosqichga tushadi (yo'qolmaydi).
 */
const STAGES: { key: string; topics: string[] }[] = [
  { key: 'pickup', topics: ['customer_pickup', 'customer_onsite_visit'] },
  { key: 'delivery', topics: ['customer_delivery', 'customer_ready'] },
  { key: 'money', topics: ['customer_debt', 'customer_status'] },
];

type Channel = 'telegram' | 'sms';
type Prefs = Record<string, Partial<Record<Channel, boolean>>>;

function customerPrefs(data: NotificationSettingsResponse | undefined): Prefs {
  const out: Prefs = {};
  for (const tp of data?.topics ?? []) {
    if (tp.audience !== 'customer') continue;
    out[tp.key] = {};
    for (const ch of ['telegram', 'sms'] as const) {
      if (tp.channels.includes(ch)) out[tp.key][ch] = tp.values[ch] ?? true;
    }
  }
  return out;
}

/**
 * «SMS → Avtomatik xabarlar» (owner 2026-12-06 maketi
 * `docs/mockups/2026-12-06-avtomatik-xabarlar.html`): mijozga o'zi ketadigan
 * HAMMA xabar bitta joyda — Telegram va SMS birga («hammasini bir yerdan
 * boshqaramiz»). Tepada ikki kanal holati, keyin bosqich bo'yicha xabarlar
 * (namuna matni, Telegram · tekin, SMS · narxi), keyin kimga SMS, SMS nomi,
 * Kabinet havolasi. Rejected (o'sha kun): SMS ustunini bu yerga, Telegram'ni
 * Sozlamalarda qoldirish — bitta qaror ikki sahifaga bo'lindi.
 *
 * Saqlash: server mavzular jadvalini TO'LIQ oladi — yangisi olinib, mijoz
 * mavzulari almashtiriladi (xodimlar qismi o'zgarmaydi).
 */
export function CustomerMessagesTab() {
  const { t } = useTranslation();
  const sms = useCustomerSms(true);
  const topics = useNotificationSettings(true);
  const balance = useSmsBalance(true);
  const smsPaid = useSmsPaidReturn();
  const updateSms = useUpdateCustomerSms();
  const updateTopics = useUpdateNotificationSettings();

  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [alsoTelegram, setAlsoTelegram] = useState(false);
  const [codes, setCodes] = useState(true);
  const [smsName, setSmsName] = useState('');
  const [prefs, setPrefs] = useState<Prefs>({});
  const resetSms = () => {
    setEnabled(sms.data?.enabled ?? null);
    setAlsoTelegram(sms.data?.alsoTelegram === true);
    setCodes(sms.data?.groups?.includes('codes') ?? true);
    setSmsName(sms.data?.smsName ?? '');
  };
  const resetTopics = () => setPrefs(customerPrefs(topics.data));
  useOnValueChange(
    sms.data
      ? [sms.data.enabled, sms.data.alsoTelegram, sms.data.groups?.join(','), sms.data.smsName ?? ''].join('|')
      : null,
    resetSms,
  );
  useOnValueChange(topics.data, resetTopics);

  if (!sms.data || !topics.data || enabled === null) return <LoadingState kind="data" />;
  const data = sms.data;
  const settings = topics.data;
  const customerTopics = settings.topics.filter((tp) => tp.audience === 'customer');

  const blocked = data.off === 'platform' || data.off === 'not_allowed';
  const on = enabled && !blocked;
  const savedCodes = data.groups?.includes('codes') ?? true;
  const price = balance.data?.serviceSmsPrice;

  const enabledChanged = enabled !== data.enabled;
  const codesChanged = codes !== savedCodes;
  const audienceChanged = data.alsoTelegram !== undefined && alsoTelegram !== data.alsoTelegram;
  const nameChanged = data.smsName !== undefined && smsName.trim() !== (data.smsName ?? '');
  const topicsChanged = JSON.stringify(prefs) !== JSON.stringify(customerPrefs(settings));
  const dirty = enabledChanged || codesChanged || audienceChanged || nameChanged || topicsChanged;

  const save = async () => {
    if (enabledChanged || codesChanged || audienceChanged || nameChanged) {
      await updateSms.mutateAsync({
        ...(enabledChanged ? { enabled } : {}),
        ...(codesChanged ? { groups: codes ? [...GROUPS_WITHOUT_CODES, 'codes'] : GROUPS_WITHOUT_CODES } : {}),
        ...(audienceChanged ? { alsoTelegram } : {}),
        ...(nameChanged ? { smsName: smsName.trim() } : {}),
      });
    }
    if (topicsChanged) {
      const fresh = (await topics.refetch()).data ?? settings;
      const all: NotificationPreferences = {};
      for (const tp of fresh.topics) all[tp.key] = { ...tp.values };
      for (const [key, v] of Object.entries(prefs)) all[key] = { ...all[key], ...v };
      await updateTopics.mutateAsync(all);
    }
    appToast.success('notificationSettings.saved');
  };

  const known = new Set(STAGES.flatMap((s) => s.topics));
  const stages = STAGES.map((s) => ({
    key: s.key,
    topics: s.topics
      .map((k) => customerTopics.find((tp) => tp.key === k))
      .filter((tp): tp is NotificationTopicSetting => Boolean(tp)),
  }));
  const rest = customerTopics.filter((tp) => !known.has(tp.key));
  if (rest.length) stages[stages.length - 1].topics.push(...rest);
  const toggle = (key: string, ch: Channel, v: boolean) =>
    setPrefs((p) => ({ ...p, [key]: { ...p[key], [ch]: v } }));

  // Sabab bor holatlar — gap kartalar ustida (o'chirgich ishlamaydi yoki SMS ketmaydi).
  const blockKey =
    data.off === 'platform'
      ? 'blockedPlatform'
      : data.off === 'not_allowed'
        ? 'blockedNotAllowed'
        : on && !data.platformReady
          ? 'notReady'
          : null;

  return (
    <div className="space-y-4 pb-20">
      {smsPaid ? <InfoCallout tone="info">{t('smsBalance.paid')}</InfoCallout> : null}
      {blockKey ? (
        <InfoCallout tone="warning">
          <span className="font-medium">{t(`${M}.verdict.${blockKey}.title`)}</span> — {t(`${M}.verdict.${blockKey}.text`)}
        </InfoCallout>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-2">
        <TelegramCard data={data} smsOn={on} />
        <SmsCard
          data={data}
          on={on}
          blocked={blocked}
          onToggle={setEnabled}
          balance={balance.data?.balance ?? data.balance ?? 0}
        />
      </div>

      <Card>
        <SectionHeader icon={MessagesSquare} title={t(`${A}.tableTitle`)} description={t(`${A}.tableHint`)} />
        <CardContent className="pt-0">
          {stages
            .filter((s) => s.topics.length > 0)
            .map((s) => (
              <div key={s.key}>
                <p className="pb-1.5 pt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t(`${A}.stages.${s.key}`)}
                </p>
                <ul className="divide-y divide-border/60">
                  {s.topics.map((tp) => (
                    <MessageRow
                      key={tp.key}
                      title={t(`notificationSettings.topics.${tp.key}`)}
                      hint={t(`${M}.channels.topicHints.${tp.key}`)}
                      sample={data.samples?.[tp.key]}
                      telegram={
                        tp.channels.includes('telegram')
                          ? { checked: prefs[tp.key]?.telegram ?? true, onChange: (v) => toggle(tp.key, 'telegram', v) }
                          : null
                      }
                      sms={
                        tp.channels.includes('sms')
                          ? { checked: prefs[tp.key]?.sms ?? true, disabled: !on, onChange: (v) => toggle(tp.key, 'sms', v) }
                          : null
                      }
                      price={price}
                    />
                  ))}
                </ul>
              </div>
            ))}
          <p className="pb-1.5 pt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t(`${A}.stages.login`)}
          </p>
          <ul>
            <MessageRow
              title={t(`${M}.channels.codes`)}
              hint={t(`${M}.channels.codesHint`)}
              telegram={null}
              telegramNote={t(`${M}.channels.codesTelegram`)}
              sms={{ checked: codes, disabled: !on, onChange: setCodes }}
              price={price}
            />
          </ul>
          {!on && <p className="pt-3 text-xs text-muted-foreground">{t(`${M}.channels.smsOffHint`)}</p>}
        </CardContent>
      </Card>

      {on && (data.alsoTelegram !== undefined || data.smsName !== undefined) ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.alsoTelegram !== undefined ? (
            <Section
              icon={Users}
              title={t('notificationSettings.customerSms.audienceTitle')}
              hint={t('notificationSettings.customerSms.audienceHint')}
            >
              <div className="grid gap-2" role="radiogroup">
                {([false, true] as const).map((value) => {
                  const key = value ? 'everyone' : 'noTelegram';
                  return (
                    <ChoiceRow
                      key={key}
                      checked={alsoTelegram === value}
                      title={t(`notificationSettings.customerSms.audience.${key}.title`)}
                      hint={t(`notificationSettings.customerSms.audience.${key}.hint`)}
                      onSelect={() => setAlsoTelegram(value)}
                    />
                  );
                })}
              </div>
            </Section>
          ) : null}
          {data.smsName !== undefined ? (
            <Section
              icon={Type}
              title={t('notificationSettings.customerSms.nameTitle')}
              hint={t('notificationSettings.customerSms.nameHint', { max: data.smsNameMax ?? 24 })}
            >
              <Input
                value={smsName}
                maxLength={data.smsNameMax ?? 24}
                placeholder={data.companyName ?? ''}
                aria-label={t('notificationSettings.customerSms.nameTitle')}
                onChange={(e) => setSmsName(e.target.value)}
              />
              <p className="rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
                <span className="font-semibold">
                  {(smsName.trim() || data.smsNameShown || '').slice(0, data.smsNameMax ?? 24)}:
                </span>{' '}
                <span className="text-muted-foreground">{t('notificationSettings.customerSms.namePreviewTail')}</span>
              </p>
            </Section>
          ) : null}
        </div>
      ) : null}

      {data.enabled && !blocked && savedCodes ? (
        <Section
          icon={Link2}
          title={t('notificationSettings.customerSms.kabinetTitle')}
          hint={t('notificationSettings.customerSms.kabinetText')}
        >
          <KabinetLinkRow />
        </Section>
      ) : null}

      {dirty && (
        <UnsavedChangesBar
          saving={updateSms.isPending || updateTopics.isPending}
          onCancel={() => {
            resetSms();
            resetTopics();
          }}
          onSave={() => void save()}
        />
      )}
    </div>
  );
}

/** Kanal kartasining raqami: yorliq, qiymat, ixtiyoriy kichik qo'shimcha. */
function Stat({ label, value, extra, tone }: { label: string; value: string; extra?: React.ReactNode; tone?: 'warn' }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tabular-nums">
        <span className={cn('text-xl font-bold tracking-tight', tone === 'warn' && 'text-amber-700 dark:text-amber-400')}>
          {value}
        </span>
        {extra ? <span className="text-sm text-muted-foreground"> {extra}</span> : null}
      </p>
    </div>
  );
}

function ChannelHead({ icon: Icon, title, right }: { icon: LucideIcon; title: string; right: React.ReactNode }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-3">
      <span className="flex items-center gap-2.5 font-semibold">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-foreground/70">
          <Icon className="size-4" aria-hidden />
        </span>
        {title}
      </span>
      {right}
    </div>
  );
}

function TelegramCard({ data, smsOn }: { data: CustomerSmsOverview; smsOn: boolean }) {
  const { t } = useTranslation();
  const tg = data.telegram;
  const outside = tg ? Math.max(0, tg.customers - tg.inBot) : 0;
  return (
    <Card className="py-0">
      <CardContent className="flex h-full flex-col gap-3 p-4 sm:p-5">
        <ChannelHead
          icon={Send}
          title="Telegram"
          right={
            tg?.botConnected ? (
              <span className="text-sm font-medium">
                {t(`${A}.telegram.connected`)}
                {tg.botUsername ? <span className="text-muted-foreground"> · @{tg.botUsername}</span> : null}
              </span>
            ) : (
              <Link to="/settings?tab=customer-bot" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                {t(`${A}.telegram.connect`)}
              </Link>
            )
          }
        />
        {/* Bot ulanmagan bo'lsa mijozga Telegram xabari umuman bormaydi —
            «botda N mijoz» soni chalg'itardi (mijoz Cleanet botida bo'lishi mumkin). */}
        {tg && !tg.botConnected ? (
          <p className="text-sm text-muted-foreground">{t(`${A}.telegram.noBot`)}</p>
        ) : null}
        {tg?.botConnected ? (
          <div className="flex flex-wrap gap-x-8 gap-y-2">
            <Stat
              label={t(`${A}.telegram.inBot`)}
              value={formatNumber(tg.inBot)}
              extra={`/ ${formatNumber(tg.customers)}`}
            />
            <Stat label={t(`${A}.price`)} value={t(`${A}.telegram.free`)} />
          </div>
        ) : null}
        {tg?.botConnected && outside > 0 ? (
          <p className="text-xs text-muted-foreground">
            {t(smsOn ? `${A}.telegram.outsideSms` : `${A}.telegram.outsideNone`, { count: formatNumber(outside) })}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function SmsCard({
  data,
  on,
  blocked,
  onToggle,
  balance,
}: {
  data: CustomerSmsOverview;
  on: boolean;
  blocked: boolean;
  onToggle: (v: boolean) => void;
  balance: number;
}) {
  const { t } = useTranslation();
  const [why, setWhy] = useState(false);
  const limit = data.billing === 'at_cost' ? 0 : data.limit;
  const reasons = REASONS.map((r) => [r, data.notSentBy?.[r] ?? 0] as const).filter(([, n]) => n > 0);
  return (
    <Card className="py-0">
      <CardContent className="flex h-full flex-col gap-3 p-4 sm:p-5">
        <ChannelHead
          icon={MessageSquare}
          title="SMS"
          right={
            <label className="flex items-center gap-2.5 text-sm font-medium">
              {t(on ? `${M}.smsOn` : `${M}.smsOff`)}
              <Switch
                checked={on}
                disabled={blocked}
                aria-label={t('notificationSettings.customerSms.switchLabel')}
                onCheckedChange={onToggle}
              />
            </label>
          }
        />
        <div className="flex flex-wrap gap-x-8 gap-y-2">
          <Stat label={t(`${A}.sms.sent`)} value={formatNumber(data.used)} />
          {limit > 0 ? (
            <Stat
              label={t(`${A}.sms.freeLeft`)}
              value={formatNumber(Math.max(0, limit - data.used))}
              extra={`/ ${formatNumber(limit)}`}
            />
          ) : null}
          {data.notSent > 0 ? (
            <Stat
              label={t(`${A}.sms.notSent`)}
              value={formatNumber(data.notSent)}
              tone="warn"
              extra={
                reasons.length ? (
                  <button
                    type="button"
                    className="font-semibold text-primary underline-offset-4 hover:underline"
                    aria-expanded={why}
                    onClick={() => setWhy((v) => !v)}
                  >
                    {t(`${A}.sms.why`)}
                  </button>
                ) : null
              }
            />
          ) : null}
        </div>
        {why && reasons.length > 0 ? (
          <ul className="divide-y divide-border/60 rounded-lg ring-1 ring-border/60">
            {reasons.map(([r, n]) => (
              <li key={r} className="flex justify-between gap-3 px-3 py-2 text-sm">
                <span>{t(`${M}.reasons.${r}`)}</span>
                <span className="font-semibold tabular-nums">{t(`${M}.count`, { count: n })}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {t(limit > 0 ? `${A}.sms.afterFree` : `${A}.sms.fromBalance`, { sum: formatMoney(balance) })}{' '}
          <Link to="/sms" className="font-medium text-primary underline-offset-4 hover:underline">
            {t('nav.smsAccount')}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

type Toggle = { checked: boolean; disabled?: boolean; onChange: (v: boolean) => void };

/** Bitta xabar: nomi, qachon ketadi, mijoz nima o'qiydi, ikki kanal o'chirgichi. */
function MessageRow({
  title,
  hint,
  sample,
  telegram,
  telegramNote,
  sms,
  price,
}: {
  title: string;
  hint: string;
  sample?: string;
  telegram: Toggle | null;
  telegramNote?: string;
  sms: Toggle | null;
  price: number | undefined;
}) {
  const { t } = useTranslation();
  return (
    <li className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
        {sample ? (
          <p className="mt-1.5 max-w-xl rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs leading-relaxed text-foreground/80">{sample}</p>
        ) : null}
      </div>
      <div className="flex gap-2">
        <ChannelSwitch
          name={title}
          label="Telegram"
          sub={t(`${A}.telegram.free`)}
          toggle={telegram}
          empty={telegramNote ?? '—'}
        />
        <ChannelSwitch name={title} label="SMS" sub={price ? `≈ ${formatMoney(price)}` : ''} toggle={sms} empty="—" />
      </div>
    </li>
  );
}

function ChannelSwitch({
  name,
  label,
  sub,
  toggle,
  empty,
}: {
  name: string;
  label: string;
  sub: string;
  toggle: Toggle | null;
  empty: string;
}) {
  if (!toggle) {
    return <span className="flex w-40 items-center justify-center text-xs text-muted-foreground">{empty}</span>;
  }
  return (
    <label
      className={cn(
        'flex w-40 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm',
        toggle.checked && !toggle.disabled ? 'border-primary/40' : 'border-border',
        toggle.disabled && 'opacity-60',
      )}
    >
      <span className="whitespace-nowrap">
        {label} <span className="text-xs text-muted-foreground">{sub}</span>
      </span>
      <Switch
        checked={toggle.checked}
        disabled={toggle.disabled}
        aria-label={`${name} — ${label}`}
        onCheckedChange={toggle.onChange}
      />
    </label>
  );
}

function Section({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <SectionHeader icon={Icon} title={title} description={hint} />
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}
