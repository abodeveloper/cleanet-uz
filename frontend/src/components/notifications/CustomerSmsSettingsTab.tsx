import { useState } from 'react';
import { Copy, Link2, QrCode, Send, Type, Users, type LucideIcon } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuthStore } from '@/stores/auth-store';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { ChoiceRow, LoadingState, UnsavedChangesBar, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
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
import { useSmsBalance, useSmsTopup } from '@/modules/sms-balance';
import { SmsBalanceCard, SmsMonthCard, SmsTopupDialog, SmsVerdict } from './CustomerSmsSummary';

const M = 'customerMessages';
/** «Kirish kodlari» o'chiq bo'lsa yuboriladigan guruhlar (qolgan uchtasi doim yoqiq). */
const GROUPS_WITHOUT_CODES = ['order', 'schedule', 'money'];

function customerPrefs(data: NotificationSettingsResponse | undefined): NotificationPreferences {
  const out: NotificationPreferences = {};
  for (const tp of data?.topics ?? []) {
    if (tp.audience === 'customer') out[tp.key] = { ...tp.values };
  }
  return out;
}

/**
 * «Sozlamalar → Mijozlarga xabarlar» (2026-12-05, egasi tasdiqlagan maket):
 * mijozga ketadigan hamma narsa BITTA joyda. Tepada xulosa, keyin «Bu oy» va
 * «SMS balansi» (isbot), so'ng sozlamalar: qaysi xabar qaysi kanalda (ilgari
 * «Xodimlarga xabarlar → Mijozlar» va «SMS → Qaysi SMS'lar» — ikki joyda edi),
 * kimga SMS, SMS'dagi nom, Kabinet havolasi. Saqlash — bitta `UnsavedChangesBar`.
 * Yorliq kaliti `sms` qoldi: Click qaytish havolasi va bildirishnomalar shunga.
 */
export function CustomerSmsSettingsTab({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const sms = useCustomerSms(active);
  const topics = useNotificationSettings(active);
  const balance = useSmsBalance(active);
  const topup = useSmsTopup();
  const updateSms = useUpdateCustomerSms();
  const updateTopics = useUpdateNotificationSettings();
  const [topupOpen, setTopupOpen] = useState(false);

  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [alsoTelegram, setAlsoTelegram] = useState(false);
  const [codes, setCodes] = useState(true);
  const [smsName, setSmsName] = useState('');
  const [prefs, setPrefs] = useState<NotificationPreferences>({});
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
      // Server to'liq jadvalni oladi: xodimlar qismi o'zgarmasdan qo'shiladi.
      const all: NotificationPreferences = {};
      for (const tp of settings.topics) all[tp.key] = { ...tp.values };
      await updateTopics.mutateAsync({ ...all, ...prefs });
    }
    appToast.success('notificationSettings.saved');
  };

  const pay = (amount: number) =>
    topup.mutate(amount, {
      onSuccess: (res) => {
        window.location.href = res.paymentUrl;
      },
    });

  return (
    <div className="space-y-4 pb-20">
      <SmsVerdict
        data={data}
        balance={balance.data}
        on={on}
        onTopup={() => setTopupOpen(true)}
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

      {data.enabled && !blocked && (
        <div className="grid gap-4 lg:grid-cols-2">
          <SmsMonthCard data={data} />
          {balance.data ? (
            <SmsBalanceCard
              data={balance.data}
              atCost={data.billing === 'at_cost'}
              onTopup={() => setTopupOpen(true)}
            />
          ) : null}
        </div>
      )}

      <p className="px-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t(`${M}.settingsHeading`)}
      </p>

      <Section icon={Send} title={t(`${M}.channels.title`)} hint={t(`${M}.channels.hint`)}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] border-collapse text-sm">
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th className="py-2 text-left font-medium">{t(`${M}.channels.message`)}</th>
                <th className="w-24 py-2 font-medium">{t(`${M}.channels.telegram`)}</th>
                <th className="w-24 py-2 font-medium">{t(`${M}.channels.sms`)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {customerTopics.map((tp) => (
                <tr key={tp.key}>
                  <td className="py-2.5 pr-3">
                    <span className="block font-medium">{t(`notificationSettings.topics.${tp.key}`)}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t(`${M}.channels.topicHints.${tp.key}`)}
                    </span>
                  </td>
                  {(['telegram', 'sms'] as const).map((ch) => (
                    <td key={ch} className="text-center">
                      {tp.channels.includes(ch) ? (
                        <Switch
                          checked={prefs[tp.key]?.[ch] ?? true}
                          disabled={ch === 'sms' && !on}
                          aria-label={`${t(`notificationSettings.topics.${tp.key}`)} — ${t(`${M}.channels.${ch}`)}`}
                          onCheckedChange={(v) =>
                            setPrefs((p) => ({ ...p, [tp.key]: { ...p[tp.key], [ch]: v } }))
                          }
                        />
                      ) : (
                        <span className="text-muted-foreground/50">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td className="py-2.5 pr-3">
                  <span className="block font-medium">{t(`${M}.channels.codes`)}</span>
                  <span className="block text-xs text-muted-foreground">{t(`${M}.channels.codesHint`)}</span>
                </td>
                <td className="text-center text-xs text-muted-foreground">{t(`${M}.channels.codesTelegram`)}</td>
                <td className="text-center">
                  <Switch
                    checked={codes}
                    disabled={!on}
                    aria-label={`${t(`${M}.channels.codes`)} — ${t(`${M}.channels.sms`)}`}
                    onCheckedChange={setCodes}
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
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
            <span className="text-muted-foreground">
              {t('notificationSettings.customerSms.namePreviewTail')}
            </span>
          </p>
        </Section>
      )}

      {data.enabled && !blocked && savedCodes && <KabinetLink />}

      {balance.data && (
        <SmsTopupDialog
          open={topupOpen}
          onOpenChange={setTopupOpen}
          data={balance.data}
          pending={topup.isPending}
          onPay={pay}
        />
      )}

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

/** Sozlamalar kartasi — umumiy andoza (`SectionHeader`). */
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

/**
 * Brauzerdagi Kabinet havolasi — SMS yoqilgan korxonada mijoz Telegramsiz,
 * telefon raqami va SMS kod bilan kiradi. Havola va QR (sayt, vizitka).
 */
function KabinetLink() {
  const { t } = useTranslation();
  const companyId = useAuthStore((s) => s.user?.companyId);
  const [qr, setQr] = useState(false);
  if (!companyId) return null;
  const url = `${window.location.origin}/c/${companyId}`;
  const copy = () => {
    navigator.clipboard
      .writeText(url)
      .then(() => appToast.success('notificationSettings.customerSms.copied'))
      .catch(() => undefined);
  };
  return (
    <Section
      icon={Link2}
      title={t('notificationSettings.customerSms.kabinetTitle')}
      hint={t('notificationSettings.customerSms.kabinetText')}
    >
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-muted/60 px-3 py-2 text-sm">{url}</code>
        <Button type="button" variant="outline" onClick={copy}>
          <Copy className="size-4" />
          {t('notificationSettings.customerSms.copy')}
        </Button>
        <Button type="button" variant="outline" onClick={() => setQr((v) => !v)}>
          <QrCode className="size-4" />
          {t('notificationSettings.customerSms.qr')}
        </Button>
      </div>
      {qr && (
        <div className="w-fit rounded-xl bg-white p-3 ring-1 ring-border">
          <QRCodeSVG value={url} size={160} />
        </div>
      )}
    </Section>
  );
}
