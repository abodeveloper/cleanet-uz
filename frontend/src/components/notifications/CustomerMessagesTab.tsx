import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Link2, MessageSquare, MessagesSquare, Send, TriangleAlert, Type, Users, type LucideIcon } from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { formatMoney, formatNumber } from '@/lib/number-format';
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

      {/* Kanal holati — «Hisob» dagi kartalar bilan bir xil (`StatusTile`). */}
      <ChannelTiles data={data} on={on} blocked={blocked} onToggle={setEnabled} />

      <Card>
        <SectionHeader icon={MessagesSquare} title={t(`${A}.tableTitle`)} description={t(`${A}.tableHint`)} />
        <CardContent className="pt-0">
          {/* Kanal nomi va narxi ustun boshida BIR MARTA (owner 2026-12-06: har
              qatordagi ramkali «Telegram tekin / SMS ≈ narx» tugmalari xunuk edi). */}
          <div className="sticky top-0 z-10 grid grid-cols-2 items-end gap-3 border-b border-border/60 bg-card pb-2 pt-1 text-xs font-medium text-muted-foreground sm:grid-cols-[minmax(0,1fr)_8rem_8rem]">
            <span className="max-sm:hidden">{t(`${A}.colMessage`)}</span>
            <span className="sm:text-center">
              <span className="block text-foreground">Telegram</span>
              {t(`${A}.telegram.free`)}
            </span>
            <span className="sm:text-center">
              <span className="block text-foreground">SMS</span>
              {price ? `≈ ${formatMoney(price)}` : ''}
            </span>
          </div>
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

type Toggle = { checked: boolean; disabled?: boolean; onChange: (v: boolean) => void };

/**
 * Bitta xabar: nomi, qachon ketadi, mijoz nima o'qiydi; ustunlarda ikki o'chirgich.
 * Telefonda matn to'liq enda, o'chirgichlar ostida o'z kanali nomi bilan: uch
 * ustun matnga 46px qoldirib, har so'zni alohida qatorga tushirardi.
 */
function MessageRow({
  title,
  hint,
  sample,
  telegram,
  telegramNote,
  sms,
}: {
  title: string;
  hint: string;
  sample?: string;
  telegram: Toggle | null;
  telegramNote?: string;
  sms: Toggle | null;
}) {
  return (
    <li className="grid grid-cols-2 items-center gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_8rem_8rem]">
      <div className="min-w-0 max-sm:col-span-2">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
        {sample ? (
          <p className="mt-1 max-w-2xl text-xs italic leading-relaxed text-muted-foreground/90">«{sample}»</p>
        ) : null}
      </div>
      <Cell name={title} channel="Telegram" toggle={telegram} empty={telegramNote ?? '—'} />
      <Cell name={title} channel="SMS" toggle={sms} empty="—" />
    </li>
  );
}

function Cell({ name, channel, toggle, empty }: { name: string; channel: string; toggle: Toggle | null; empty: string }) {
  return (
    <div className="flex items-center gap-2 sm:justify-center">
      <span className="text-xs font-medium text-muted-foreground sm:hidden">{channel}</span>
      {toggle ? (
        <Switch
          checked={toggle.checked}
          disabled={toggle.disabled}
          aria-label={`${name} — ${channel}`}
          onCheckedChange={toggle.onChange}
        />
      ) : (
        <span className="text-xs text-muted-foreground sm:text-center">{empty}</span>
      )}
    </div>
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
