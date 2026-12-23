import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Link2, MessageSquare, Send, TriangleAlert, Type, Users, type LucideIcon } from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { AutoMessagesTable, type AutoMessage } from './AutoMessagesTable';
import { MESSAGE_STAGES, messageRoute, NAMED_MESSAGES, type MessageStageKey } from './auto-messages';
import { KabinetLinkRow } from './KabinetLinkRow';
import { ChoiceRow, InfoCallout, LoadingState, StatusTile, UnsavedChangesBar, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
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

  const toggle = (key: string, ch: Channel, v: boolean) =>
    setPrefs((p) => ({ ...p, [key]: { ...p[key], [ch]: v } }));
  // Eski serverda `telegram` yo'q — bot holati noma'lum, ustun ishlaydi deb turadi.
  const botOn = data.telegram?.botConnected ?? true;
  const channel = (tp: NotificationTopicSetting, ch: Channel) =>
    tp.channels.includes(ch)
      ? { checked: prefs[tp.key]?.[ch] ?? true, onChange: (v: boolean) => toggle(tp.key, ch, v) }
      : null;
  const message = (tp: NotificationTopicSetting): AutoMessage => {
    const named = NAMED_MESSAGES.includes(tp.key);
    return {
      key: tp.key,
      title: t(named ? `${A}.messages.${tp.key}.title` : `notificationSettings.topics.${tp.key}`),
      when: named ? t(`${A}.messages.${tp.key}.when`) : null,
      sample: data.samples?.[tp.key],
      telegram: channel(tp, 'telegram'),
      sms: channel(tp, 'sms'),
    };
  };
  const rest = customerTopics.filter((tp) => !NAMED_MESSAGES.includes(tp.key));
  const stages: { key: MessageStageKey; messages: AutoMessage[] }[] = [
    ...MESSAGE_STAGES.map((s, i) => ({
      key: s.key,
      messages: [
        ...s.topics.flatMap((k) => customerTopics.filter((tp) => tp.key === k)),
        ...(i === MESSAGE_STAGES.length - 1 ? rest : []),
      ].map(message),
    })).filter((s) => s.messages.length > 0),
    {
      key: 'login',
      messages: [
        {
          key: 'codes',
          title: t(`${A}.messages.codes.title`),
          when: t(`${A}.messages.codes.when`),
          note: t(`${A}.codeNote`),
          telegram: { text: t(`${A}.telegram.always`) },
          sms: { checked: codes, onChange: setCodes },
        },
      ],
    },
  ];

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

      {/* Kanal holati — «Hisob» dagi kartalar bilan bir xil (`StatusTile`). */}
      <ChannelTiles data={data} on={on} blocked={blocked} onToggle={setEnabled} />

      <AutoMessagesTable
        route={messageRoute(botOn, on, alsoTelegram)}
        stages={stages}
        telegramOn={botOn}
        smsOn={on}
        smsPrice={price ? `≈ ${formatMoney(price)}` : null}
      />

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

function ChannelTiles({
  data,
  on,
  blocked,
  onToggle,
}: {
  data: CustomerSmsOverview;
  on: boolean;
  blocked: boolean;
  onToggle: (v: boolean) => void;
}) {
  const { t } = useTranslation();
  const [why, setWhy] = useState(false);
  const tg = data.telegram;
  const outside = tg ? Math.max(0, tg.customers - tg.inBot) : 0;
  const limit = data.billing === 'at_cost' ? 0 : data.limit;
  const reasons = REASONS.map((r) => [r, data.notSentBy?.[r] ?? 0] as const).filter(([, n]) => n > 0);
  return (
    <>
      <div className="grid gap-3 md:grid-cols-3">
        <StatusTile
          icon={Send}
          label={t(`${A}.telegram.inBot`)}
          value={tg?.botConnected ? `${formatNumber(tg.inBot)} / ${formatNumber(tg.customers)}` : '—'}
          hint={
            !tg
              ? null
              : !tg.botConnected
                ? t(`${A}.telegram.noBotShort`)
                : outside > 0
                  ? t(on ? `${A}.telegram.outsideSmsShort` : `${A}.telegram.outsideNoneShort`, { count: formatNumber(outside) })
                  : t(`${A}.telegram.allInBot`)
          }
          action={
            tg && !tg.botConnected ? (
              <Button asChild variant="outline" size="sm">
                <Link to="/settings?tab=customer-bot">{t(`${A}.telegram.connect`)}</Link>
              </Button>
            ) : null
          }
        />
        <StatusTile
          icon={MessageSquare}
          label={t(`${A}.sms.sent`)}
          value={formatNumber(data.used)}
          hint={
            limit > 0
              ? t(`${A}.sms.freeLeftLine`, { left: formatNumber(Math.max(0, limit - data.used)), limit: formatNumber(limit) })
              : t(`${A}.sms.fromBalanceShort`)
          }
          action={
            <label className="flex items-center gap-2 text-xs font-medium">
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
        <StatusTile
          icon={TriangleAlert}
          label={t(`${A}.sms.notSent`)}
          value={formatNumber(data.notSent)}
          hint={data.notSent > 0 ? t(`${A}.sms.notSentHint`) : t(`${A}.sms.allSent`)}
          action={
            reasons.length ? (
              <Button variant="outline" size="sm" aria-expanded={why} onClick={() => setWhy((v) => !v)}>
                {t(`${A}.sms.why`)}
              </Button>
            ) : null
          }
        />
      </div>
      {why && reasons.length > 0 ? (
        <Card className="py-0">
          <ul className="divide-y divide-border/60">
            {reasons.map(([r, n]) => (
              <li key={r} className="flex justify-between gap-3 px-4 py-2.5 text-sm">
                <span>{t(`${M}.reasons.${r}`)}</span>
                <span className="font-semibold tabular-nums">{t(`${M}.count`, { count: n })}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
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
