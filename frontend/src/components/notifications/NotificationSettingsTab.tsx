import { useState } from 'react';
import { ChevronRight, Copy, Loader2, MessageSquareText, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuthStore } from '@/stores/auth-store';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { cn } from '@/lib/utils';
import { InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import {
  useCustomerSms,
  useNotificationSettings,
  useUpdateCustomerSms,
  useUpdateNotificationSettings,
  type CustomerSmsOverview,
  type NotificationTopicSetting,
  type NotificationChannelKey,
  type NotificationPreferences,
  type NotificationSettingsResponse,
} from '@/modules/notifications';

const CHANNELS: NotificationChannelKey[] = ['in_app', 'sms', 'telegram'];
const ROW_GRID =
  'grid grid-cols-[1fr_repeat(3,3.25rem)] items-center gap-1 sm:grid-cols-[1fr_repeat(3,4rem)]';

function prefsFromSettings(
  data: NotificationSettingsResponse,
): NotificationPreferences {
  const values: NotificationPreferences = {};
  for (const topic of data.topics) {
    values[topic.key] = { ...topic.values };
  }
  return values;
}

function ChannelCells({
  topic,
  prefs,
  onToggle,
}: {
  topic: NotificationTopicSetting;
  prefs: NotificationPreferences;
  onToggle: (topic: string, channel: NotificationChannelKey, value: boolean) => void;
}) {
  return (
    <>
      {CHANNELS.map((ch) => {
        const applicable = topic.channels.includes(ch);
        return (
          <span key={ch} className="flex justify-center">
            {applicable ? (
              <Switch
                checked={prefs[topic.key]?.[ch] ?? true}
                onCheckedChange={(v) => onToggle(topic.key, ch, v)}
              />
            ) : (
              <span className="text-muted-foreground/40">—</span>
            )}
          </span>
        );
      })}
    </>
  );
}

// Bir mavzu qatori — bosilganda ichidagi bildirishnomalar ro'yxati ochiladi.
function TopicRow({
  topic,
  prefs,
  onToggle,
}: {
  topic: NotificationTopicSetting;
  prefs: NotificationPreferences;
  onToggle: (topic: string, channel: NotificationChannelKey, value: boolean) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const examples = topic.examples;

  return (
    <div className="px-4 py-2.5">
      <div className={ROW_GRID}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-1.5 pr-2 text-left text-sm transition-colors hover:text-foreground"
        >
          <ChevronRight
            className={cn(
              'size-3.5 shrink-0 text-muted-foreground transition-transform',
              open && 'rotate-90',
            )}
          />
          <span>{t(`notificationSettings.topics.${topic.key}`)}</span>
        </button>
        <ChannelCells topic={topic} prefs={prefs} onToggle={onToggle} />
      </div>

      {open && examples.length > 0 && (
        <div className="mt-3 overflow-x-auto rounded-lg bg-muted/40">
          <table className="w-full min-w-[34rem] table-fixed border-collapse text-left text-xs">
            <thead>
              <tr className="text-[11px] font-medium text-muted-foreground">
                <th className="w-[38%] px-3 py-2 font-medium">
                  {t('notificationSettings.notification')}
                </th>
                <th className="w-[28%] px-3 py-2 font-medium">
                  {t('notificationSettings.who')}
                </th>
                <th className="w-[34%] px-3 py-2 font-medium">
                  {t('notificationSettings.when')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {examples.map((ex) => {
                // `id` bo'lsa — i18n tarjimasi (tizim yuboradigan xabar bilan bir xil).
                // `t` tarjima topilmasa kalitning o'zini qaytaradi (defaultValue'ni
                // qo'llab-quvvatlamaydi) — shuning uchun zaxirani o'zimiz tekshiramiz,
                // aks holda foydalanuvchi xom kalitni ko'radi.
                const tr = (field: 'text' | 'who' | 'when') => {
                  if (!ex.id) return ex[field];
                  const key = `notificationSettings.examples.${ex.id}.${field}`;
                  const value = t(key);
                  return value === key ? ex[field] : value;
                };
                return (
                  <tr key={ex.id ?? ex.text} className="align-top">
                    <td className="px-3 py-2 font-medium text-foreground/90">
                      {tr('text')}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={cn(
                          'inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold leading-relaxed',
                          topic.audience === 'customer'
                            ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                            : 'bg-primary/10 text-primary',
                        )}
                      >
                        {tr('who')}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{tr('when')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function TopicGroup({
  titleKey,
  topics,
  prefs,
  onToggle,
}: {
  titleKey: string;
  topics: NotificationTopicSetting[];
  prefs: NotificationPreferences;
  onToggle: (topic: string, channel: NotificationChannelKey, value: boolean) => void;
}) {
  const { t } = useTranslation();
  if (topics.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-xl bg-muted/30">
      <div className="px-4 py-2.5">
        <p className="text-sm font-semibold">{t(titleKey)}</p>
      </div>

      {/* Kanal sarlavhalari */}
      <div className={cn(ROW_GRID, 'border-b border-border/40 px-4 py-2')}>
        <span />
        {CHANNELS.map((ch) => (
          <span
            key={ch}
            className="text-center text-[11px] font-medium text-muted-foreground"
          >
            {t(`notificationSettings.channels.${ch}`)}
          </span>
        ))}
      </div>

      <div className="divide-y divide-border/40">
        {topics.map((topic) => (
          <TopicRow key={topic.key} topic={topic} prefs={prefs} onToggle={onToggle} />
        ))}
      </div>
    </div>
  );
}

// Telegramsiz mijozga SMS — pullik, shuning uchun alohida o'chirgich va sarf.
function CustomerSmsRow({
  overview,
  checked,
  onChange,
  groups,
  onGroups,
  alsoTelegram,
  onAlsoTelegram,
}: {
  overview: CustomerSmsOverview;
  checked: boolean;
  onChange: (v: boolean) => void;
  groups: string[];
  onGroups: (v: string[]) => void;
  alsoTelegram: boolean;
  onAlsoTelegram: (v: boolean) => void;
}) {
  const { t } = useTranslation();
  // Cleanet tomonidan yopilgan bo'lsa korxona yoqa olmaydi — sababi aytiladi.
  const blocked = overview.off === 'platform' || overview.off === 'not_allowed';
  const allGroups = overview.allGroups ?? [];
  return (
    <div className="space-y-3 rounded-xl bg-muted/30 px-4 py-3">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <MessageSquareText className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {t('notificationSettings.customerSms.title')}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {t('notificationSettings.customerSms.description')}
          </p>
          <p className="mt-1.5 text-xs font-medium tabular-nums text-card-foreground">
            {overview.limit > 0
              ? t('notificationSettings.customerSms.usage', {
                  used: overview.used,
                  limit: overview.limit,
                })
              : t('notificationSettings.customerSms.usageUnlimited', {
                  used: overview.used,
                })}
            {overview.notSent > 0 && (
              <span className="ml-2 text-muted-foreground">
                {t('notificationSettings.customerSms.notSent', {
                  count: overview.notSent,
                })}
              </span>
            )}
          </p>
          {overview.limit > 0 && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t('notificationSettings.customerSms.limitNote')}
            </p>
          )}
        </div>
        <Switch
          checked={checked && !blocked}
          disabled={blocked}
          onCheckedChange={onChange}
        />
      </div>
      {blocked && (
        <InfoCallout tone="warning">
          {t(
            overview.off === 'platform'
              ? 'notificationSettings.customerSms.offPlatform'
              : 'notificationSettings.customerSms.offNotAllowed',
          )}
        </InfoCallout>
      )}
      {checked && !blocked && overview.alsoTelegram !== undefined && (
        <div className="space-y-2 border-t border-border/60 pt-3">
          <p className="text-xs font-semibold">
            {t('notificationSettings.customerSms.audienceTitle')}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {([false, true] as const).map((value) => {
              const on = alsoTelegram === value;
              const key = value ? 'everyone' : 'noTelegram';
              return (
                <label
                  key={key}
                  className={cn(
                    'flex cursor-pointer items-start gap-2.5 rounded-lg border bg-background px-3 py-2.5',
                    on ? 'border-primary/40' : 'border-border/70',
                  )}
                >
                  <input
                    type="radio"
                    name="customer-sms-audience"
                    className="mt-1 size-4 accent-primary"
                    checked={on}
                    onChange={() => onAlsoTelegram(value)}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">
                      {t(`notificationSettings.customerSms.audience.${key}.title`)}
                    </span>
                    <span className="block text-xs leading-snug text-muted-foreground">
                      {t(`notificationSettings.customerSms.audience.${key}.hint`)}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}
      {checked && !blocked && allGroups.length > 0 && (
        <div className="space-y-2 border-t border-border/60 pt-3">
          <p className="text-xs font-semibold">
            {t('notificationSettings.customerSms.groupsTitle')}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t('notificationSettings.customerSms.groupsHint')}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {allGroups.map((g) => {
              const on = groups.includes(g);
              return (
                <label
                  key={g}
                  className={cn(
                    'flex cursor-pointer items-start gap-2.5 rounded-lg border bg-background px-3 py-2.5',
                    on ? 'border-primary/40' : 'border-border/70',
                  )}
                >
                  <Checkbox
                    className="mt-0.5"
                    checked={on}
                    onCheckedChange={(v) =>
                      onGroups(
                        v === true
                          ? allGroups.filter((x) => x === g || groups.includes(x))
                          : groups.filter((x) => x !== g),
                      )
                    }
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">
                      {t(`notificationSettings.customerSms.groups.${g}.title`)}
                    </span>
                    <span className="block text-xs leading-snug text-muted-foreground">
                      {t(`notificationSettings.customerSms.groups.${g}.hint`)}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}
      {checked && !blocked && !overview.platformReady && (
        <InfoCallout tone="warning">
          {t('notificationSettings.customerSms.notReady')}
        </InfoCallout>
      )}
      {overview.enabled && !blocked && groups.includes('codes') && <KabinetLink />}
    </div>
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
    <div className="space-y-2 border-t border-border/60 pt-3">
      <p className="text-xs font-semibold">{t('notificationSettings.customerSms.kabinetTitle')}</p>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {t('notificationSettings.customerSms.kabinetText')}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md bg-background px-2 py-1.5 text-xs">{url}</code>
        <Button type="button" size="sm" variant="outline" onClick={copy}>
          <Copy className="size-3.5" />
          {t('notificationSettings.customerSms.copy')}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setQr((v) => !v)}>
          <QrCode className="size-3.5" />
          {t('notificationSettings.customerSms.qr')}
        </Button>
      </div>
      {qr && (
        <div className="w-fit rounded-lg bg-white p-3">
          <QRCodeSVG value={url} size={144} />
        </div>
      )}
    </div>
  );
}

export function NotificationSettingsTab({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const { data, isLoading } = useNotificationSettings(active);
  const update = useUpdateNotificationSettings();
  const sms = useCustomerSms(active);
  const updateSms = useUpdateCustomerSms();
  const [smsEnabled, setSmsEnabled] = useState<boolean | null>(null);
  useOnValueChange(sms.data?.enabled, (next) => {
    if (typeof next === 'boolean') setSmsEnabled(next);
  });
  const [smsAlsoTelegram, setSmsAlsoTelegram] = useState(false);
  useOnValueChange(sms.data?.alsoTelegram, (next) => {
    setSmsAlsoTelegram(next === true);
  });
  const [smsGroups, setSmsGroups] = useState<string[]>([]);
  useOnValueChange(sms.data?.groups?.join(','), () => {
    setSmsGroups(sms.data?.groups ?? []);
  });
  const [prefs, setPrefs] = useState<NotificationPreferences>(() =>
    data ? prefsFromSettings(data) : {},
  );

  // Serverdan kelgan sozlamalar formaga ko'chiriladi (har yangilanishda).
  useOnValueChange(data, (next) => {
    if (next) setPrefs(prefsFromSettings(next));
  });

  const toggle = (
    topic: string,
    channel: NotificationChannelKey,
    value: boolean,
  ) => {
    setPrefs((prev) => ({
      ...prev,
      [topic]: { ...prev[topic], [channel]: value },
    }));
  };

  const handleSave = async () => {
    await update.mutateAsync(prefs);
    if (sms.data) {
      const groupsChanged =
        sms.data.groups !== undefined &&
        smsGroups.join(',') !== sms.data.groups.join(',');
      const enabledChanged = smsEnabled !== null && smsEnabled !== sms.data.enabled;
      const audienceChanged =
        sms.data.alsoTelegram !== undefined && smsAlsoTelegram !== sms.data.alsoTelegram;
      if (groupsChanged || enabledChanged || audienceChanged) {
        await updateSms.mutateAsync({
          ...(enabledChanged ? { enabled: smsEnabled! } : {}),
          ...(groupsChanged ? { groups: smsGroups } : {}),
          ...(audienceChanged ? { alsoTelegram: smsAlsoTelegram } : {}),
        });
      }
    }
    appToast.success('notificationSettings.saved');
  };

  if (isLoading || !data) {
    return <LoadingState bare />;
  }

  const staff = data.topics.filter((tp) => tp.audience === 'staff');
  const customer = data.topics.filter((tp) => tp.audience === 'customer');

  return (
    <div className="space-y-5">
      <InfoCallout tone="primary">
        {t('notificationSettings.providerHint')}
      </InfoCallout>

      <TopicGroup
        titleKey="notificationSettings.audiences.staff"
        topics={staff}
        prefs={prefs}
        onToggle={toggle}
      />
      {sms.data && smsEnabled !== null && (
        <CustomerSmsRow
          overview={sms.data}
          checked={smsEnabled}
          onChange={setSmsEnabled}
          groups={smsGroups}
          onGroups={setSmsGroups}
          alsoTelegram={smsAlsoTelegram}
          onAlsoTelegram={setSmsAlsoTelegram}
        />
      )}
      <TopicGroup
        titleKey="notificationSettings.audiences.customer"
        topics={customer}
        prefs={prefs}
        onToggle={toggle}
      />

      <Button onClick={() => void handleSave()} disabled={update.isPending || updateSms.isPending}>
        {(update.isPending || updateSms.isPending) && <Loader2 className="size-4 animate-spin" />}
        {t('notificationSettings.save')}
      </Button>
    </div>
  );
}
