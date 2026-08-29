import { useState } from 'react';
import { ChevronRight, Loader2, Info } from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
  useNotificationSettings,
  useUpdateNotificationSettings,
  type NotificationTopicSetting,
  type NotificationChannelKey,
  type NotificationPreferences,
} from '@/modules/notifications';

const CHANNELS: NotificationChannelKey[] = ['in_app', 'sms', 'telegram'];
const ROW_GRID =
  'grid grid-cols-[1fr_repeat(3,3.25rem)] items-center gap-1 sm:grid-cols-[1fr_repeat(3,4rem)]';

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

export function NotificationSettingsTab({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const { data, isLoading } = useNotificationSettings(active);
  const update = useUpdateNotificationSettings();
  const [prefs, setPrefs] = useState<NotificationPreferences>({});

  // Serverdan kelgan sozlamalar formaga ko'chiriladi (har yangilanishda).
  useOnValueChange(data, (next) => {
    if (!next) return;
    const values: NotificationPreferences = {};
    for (const topic of next.topics) {
      values[topic.key] = { ...topic.values };
    }
    setPrefs(values);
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
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }

  const staff = data.topics.filter((tp) => tp.audience === 'staff');
  const customer = data.topics.filter((tp) => tp.audience === 'customer');

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2 rounded-lg bg-primary/5 px-3 py-2.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
        <span>{t('notificationSettings.providerHint')}</span>
      </div>

      <TopicGroup
        titleKey="notificationSettings.audiences.staff"
        topics={staff}
        prefs={prefs}
        onToggle={toggle}
      />
      <TopicGroup
        titleKey="notificationSettings.audiences.customer"
        topics={customer}
        prefs={prefs}
        onToggle={toggle}
      />

      <div className="flex justify-end">
        <Button onClick={() => void handleSave()} disabled={update.isPending}>
          {update.isPending && <Loader2 className="size-4 animate-spin" />}
          {t('notificationSettings.save')}
        </Button>
      </div>
    </div>
  );
}
