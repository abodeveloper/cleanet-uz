import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, MessageSquareText } from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { cn } from '@/lib/utils';
import { InfoCallout, LoadingState, UnsavedChangesBar } from '@/components/common';
import { Switch } from '@/components/ui/switch';
import {
  useNotificationSettings,
  useUpdateNotificationSettings,
  type NotificationTopicSetting,
  type NotificationChannelKey,
  type NotificationPreferences,
  type NotificationSettingsResponse,
} from '@/modules/notifications';

const CHANNELS: NotificationChannelKey[] = ['in_app', 'sms', 'telegram'];
/** Ustun soni guruhga qarab: xodimlarda SMS yo'q (faqat mijozga ketadi). */
const ROW_GRID: Record<number, string> = {
  2: 'grid grid-cols-[1fr_repeat(2,3.25rem)] items-center gap-1 sm:grid-cols-[1fr_repeat(2,4rem)]',
  3: 'grid grid-cols-[1fr_repeat(3,3.25rem)] items-center gap-1 sm:grid-cols-[1fr_repeat(3,4rem)]',
};

/** Guruhda kamida bitta mavzuga tegishli kanallar — shu ustunlar chiziladi. */
function groupChannels(topics: NotificationTopicSetting[]): NotificationChannelKey[] {
  const used = CHANNELS.filter((ch) => topics.some((tp) => tp.channels.includes(ch)));
  return used.length >= 2 ? used : CHANNELS;
}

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
  channels,
  prefs,
  onToggle,
}: {
  topic: NotificationTopicSetting;
  channels: NotificationChannelKey[];
  prefs: NotificationPreferences;
  onToggle: (topic: string, channel: NotificationChannelKey, value: boolean) => void;
}) {
  return (
    <>
      {channels.map((ch) => {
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
  channels,
  prefs,
  onToggle,
}: {
  topic: NotificationTopicSetting;
  channels: NotificationChannelKey[];
  prefs: NotificationPreferences;
  onToggle: (topic: string, channel: NotificationChannelKey, value: boolean) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const examples = topic.examples;

  return (
    <div className="px-4 py-2.5">
      <div className={ROW_GRID[channels.length] ?? ROW_GRID[3]}>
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
        <ChannelCells topic={topic} channels={channels} prefs={prefs} onToggle={onToggle} />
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
  const channels = groupChannels(topics);

  return (
    <div className="overflow-hidden rounded-xl bg-muted/30">
      <div className="px-4 py-2.5">
        <p className="text-sm font-semibold">{t(titleKey)}</p>
      </div>

      {/* Kanal sarlavhalari */}
      <div
        className={cn(
          ROW_GRID[channels.length] ?? ROW_GRID[3],
          'border-b border-border/40 px-4 py-2',
        )}
      >
        <span />
        {channels.map((ch) => (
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
          <TopicRow
            key={topic.key}
            topic={topic}
            channels={channels}
            prefs={prefs}
            onToggle={onToggle}
          />
        ))}
      </div>
    </div>
  );
}

export function NotificationSettingsTab({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const { data, isLoading } = useNotificationSettings(active);
  const update = useUpdateNotificationSettings();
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
    appToast.success('notificationSettings.saved');
  };

  if (isLoading || !data) {
    return <LoadingState bare />;
  }

  // Sozlamalar andozasi: saqlash paneli faqat o'zgarish bo'lsa chiqadi.
  const dirty =
    JSON.stringify(prefs) !== JSON.stringify(prefsFromSettings(data));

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
      <Link
        to="/settings?tab=sms"
        className="flex items-center gap-3 rounded-xl bg-muted/30 px-4 py-3 transition-colors hover:bg-muted/50"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <MessageSquareText className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">
            {t('notificationSettings.customerSms.title')}
          </span>
          <span className="block text-xs text-muted-foreground">
            {t('notificationSettings.customerSms.movedHint')}
          </span>
        </span>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </Link>
      <TopicGroup
        titleKey="notificationSettings.audiences.customer"
        topics={customer}
        prefs={prefs}
        onToggle={toggle}
      />

      {dirty && (
        <UnsavedChangesBar
          saving={update.isPending}
          onSave={() => void handleSave()}
          onCancel={() => setPrefs(prefsFromSettings(data))}
        />
      )}
    </div>
  );
}
