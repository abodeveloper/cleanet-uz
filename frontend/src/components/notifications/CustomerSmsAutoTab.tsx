import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Link2, MessageSquareText, Type, Users, type LucideIcon } from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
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
  type NotificationPreferences,
  type NotificationSettingsResponse,
} from '@/modules/notifications';
import { useSmsBalance, useSmsPaidReturn } from '@/modules/sms-balance';
import { SmsMonthCard, SmsVerdict } from './CustomerSmsSummary';

const M = 'customerMessages';
const S = 'smsSection.auto';
/** «Kirish kodlari» o'chiq bo'lsa yuboriladigan guruhlar (qolgan uchtasi doim yoqiq). */
const GROUPS_WITHOUT_CODES = ['order', 'schedule', 'money'];

/** Mijoz mavzulari bo'yicha FAQAT SMS kanali (Telegram — Sozlamalarda). */
function smsPrefs(data: NotificationSettingsResponse | undefined): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const tp of data?.topics ?? []) {
    if (tp.audience === 'customer' && tp.channels.includes('sms')) out[tp.key] = tp.values.sms ?? true;
  }
  return out;
}

/**
 * «SMS → Avtomatik SMS» (owner 2026-12-06): buyurtma xabarlarining SMS tomoni —
 * SMS'ni yoqish, qaysi xabar SMS bo'lib ketadi, kirish kodlari, kimga SMS,
 * SMS'dagi nom, Kabinet havolasi. Telegram ustuni «Sozlamalar → Mijozlarga
 * xabarlar» da qoldi. Rejected: butun jadvalni (Telegram + SMS) bu yerga
 * ko'chirish — Telegram SMS bo'limiga tegishli emas; jadvalni ikki joyda
 * to'liq takrorlash — bir fakt, ikki uy.
 *
 * Saqlash: server mavzular jadvalini TO'LIQ oladi, shuning uchun eng yangi
 * server qiymatlari olinib, faqat SMS ustuni almashtiriladi — boshqa sahifada
 * saqlangan Telegram tanlovi qaytib ketmaydi.
 */
export function CustomerSmsAutoTab() {
  const { t } = useTranslation();
  const sms = useCustomerSms(true);
  const topics = useNotificationSettings(true);
  const smsPaid = useSmsPaidReturn();
  const balance = useSmsBalance(true);
  const updateSms = useUpdateCustomerSms();
  const updateTopics = useUpdateNotificationSettings();

  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [alsoTelegram, setAlsoTelegram] = useState(false);
  const [codes, setCodes] = useState(true);
  const [smsName, setSmsName] = useState('');
  const [prefs, setPrefs] = useState<Record<string, boolean>>({});
  const resetSms = () => {
    setEnabled(sms.data?.enabled ?? null);
    setAlsoTelegram(sms.data?.alsoTelegram === true);
    setCodes(sms.data?.groups?.includes('codes') ?? true);
    setSmsName(sms.data?.smsName ?? '');
  };
  const resetTopics = () => setPrefs(smsPrefs(topics.data));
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
  const smsTopics = settings.topics.filter((tp) => tp.audience === 'customer' && tp.channels.includes('sms'));

  const blocked = data.off === 'platform' || data.off === 'not_allowed';
  const on = enabled && !blocked;
  const savedCodes = data.groups?.includes('codes') ?? true;

  const enabledChanged = enabled !== data.enabled;
  const codesChanged = codes !== savedCodes;
  const audienceChanged = data.alsoTelegram !== undefined && alsoTelegram !== data.alsoTelegram;
  const nameChanged = data.smsName !== undefined && smsName.trim() !== (data.smsName ?? '');
  const topicsChanged = JSON.stringify(prefs) !== JSON.stringify(smsPrefs(settings));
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
      for (const [key, v] of Object.entries(prefs)) all[key] = { ...all[key], sms: v };
      await updateTopics.mutateAsync(all);
    }
    appToast.success('notificationSettings.saved');
  };

  return (
    <div className="space-y-4 pb-20">
      {smsPaid ? <InfoCallout tone="info">{t('smsBalance.paid')}</InfoCallout> : null}
      <SmsVerdict
        data={data}
        balance={balance.data}
        on={on}
        action={
          <label className="flex items-center gap-2.5 text-sm font-medium">
            {t(on ? `${M}.smsOn` : `${M}.smsOff`)}
            <Switch
              checked={on}
              disabled={blocked}
              aria-label={t('notificationSettings.customerSms.switchLabel')}
              onCheckedChange={setEnabled}
            />
          </label>
        }
      />

      {data.enabled && !blocked && <SmsMonthCard data={data} />}

      <Section icon={MessageSquareText} title={t(`${S}.tableTitle`)} hint={t(`${S}.tableHint`)}>
        <ul className="divide-y divide-border/60">
          {smsTopics.map((tp) => (
            <li key={tp.key} className="flex items-center justify-between gap-4 py-2.5">
              <span className="min-w-0 text-sm">
                <span className="block font-medium">{t(`notificationSettings.topics.${tp.key}`)}</span>
                <span className="block text-xs text-muted-foreground">{t(`${M}.channels.topicHints.${tp.key}`)}</span>
              </span>
              <Switch
                checked={prefs[tp.key] ?? true}
                disabled={!on}
                aria-label={`${t(`notificationSettings.topics.${tp.key}`)} — ${t(`${M}.channels.sms`)}`}
                onCheckedChange={(v) => setPrefs((p) => ({ ...p, [tp.key]: v }))}
              />
            </li>
          ))}
          <li className="flex items-center justify-between gap-4 py-2.5">
            <span className="min-w-0 text-sm">
              <span className="block font-medium">{t(`${M}.channels.codes`)}</span>
              <span className="block text-xs text-muted-foreground">{t(`${M}.channels.codesHint`)}</span>
            </span>
            <Switch
              checked={codes}
              disabled={!on}
              aria-label={`${t(`${M}.channels.codes`)} — ${t(`${M}.channels.sms`)}`}
              onCheckedChange={setCodes}
            />
          </li>
        </ul>
        {!on && <p className="text-xs text-muted-foreground">{t(`${M}.channels.smsOffHint`)}</p>}
      </Section>

      {on && data.alsoTelegram !== undefined && (
        <Section
          icon={Users}
          title={t('notificationSettings.customerSms.audienceTitle')}
          hint={t('notificationSettings.customerSms.audienceHint')}
        >
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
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
      )}

      {on && data.smsName !== undefined && (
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
      )}

      {data.enabled && !blocked && savedCodes && (
        <Section
          icon={Link2}
          title={t('notificationSettings.customerSms.kabinetTitle')}
          hint={t('notificationSettings.customerSms.kabinetText')}
        >
          <KabinetLinkRow />
        </Section>
      )}

      <InfoCallout tone="info">
        {t(`${S}.telegramNote`)}{' '}
        <Link to="/settings?tab=sms" className="font-medium text-primary underline-offset-4 hover:underline">
          {t(`${S}.telegramLink`)}
        </Link>
      </InfoCallout>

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
