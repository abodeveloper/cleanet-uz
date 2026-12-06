import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, MessageSquareText, Send, type LucideIcon } from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { formatNumber } from '@/lib/number-format';
import { LoadingState, UnsavedChangesBar, SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import {
  useCustomerSms,
  useNotificationSettings,
  useUpdateNotificationSettings,
  type NotificationPreferences,
  type NotificationSettingsResponse,
} from '@/modules/notifications';

const M = 'customerMessages';

/** Mijoz mavzulari bo'yicha FAQAT Telegram kanali (SMS — «SMS → Avtomatik SMS»). */
function telegramPrefs(data: NotificationSettingsResponse | undefined): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const tp of data?.topics ?? []) {
    if (tp.audience === 'customer' && tp.channels.includes('telegram')) out[tp.key] = tp.values.telegram ?? true;
  }
  return out;
}

/**
 * «Sozlamalar → Mijozlarga xabarlar» — qaysi xabar mijozga Telegram'da ketadi.
 * SMS tomoni (yoqish, SMS ustuni, kimga SMS, SMS nomi, Kabinet havolasi, oy
 * hisobi) 2026-12-06 da «SMS → Avtomatik SMS» ga ko'chdi (owner: SMS bilan
 * bog'liq hamma narsa bitta bo'limda, bitta hisobdan). Bu yerda SMS haqida
 * bitta qator va havola. Yorliq kaliti `sms` eski havolalar uchun qoldi.
 *
 * Saqlash: server jadvalni TO'LIQ oladi — eng yangi server qiymatlari olinib,
 * faqat Telegram ustuni almashtiriladi (SMS tanlovi qaytib ketmaydi).
 */
export function CustomerSmsSettingsTab({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const sms = useCustomerSms(active);
  const topics = useNotificationSettings(active);
  const updateTopics = useUpdateNotificationSettings();
  const [prefs, setPrefs] = useState<Record<string, boolean>>({});
  const resetTopics = () => setPrefs(telegramPrefs(topics.data));
  useOnValueChange(topics.data, resetTopics);

  if (!sms.data || !topics.data) return <LoadingState kind="data" />;
  const data = sms.data;
  const settings = topics.data;
  const tgTopics = settings.topics.filter((tp) => tp.audience === 'customer' && tp.channels.includes('telegram'));
  const dirty = JSON.stringify(prefs) !== JSON.stringify(telegramPrefs(settings));

  const save = async () => {
    const fresh = (await topics.refetch()).data ?? settings;
    const all: NotificationPreferences = {};
    for (const tp of fresh.topics) all[tp.key] = { ...tp.values };
    for (const [key, v] of Object.entries(prefs)) all[key] = { ...all[key], telegram: v };
    await updateTopics.mutateAsync(all);
    appToast.success('notificationSettings.saved');
  };

  const blocked = data.off === 'platform' || data.off === 'not_allowed';
  const on = data.enabled && !blocked;
  const limit = data.billing === 'at_cost' ? 0 : data.limit;

  return (
    <div className="space-y-4 pb-20">
      <Section icon={Send} title={t('smsSection.settings.telegramTitle')} hint={t('smsSection.settings.telegramHint')}>
        <ul className="divide-y divide-border/60">
          {tgTopics.map((tp) => (
            <li key={tp.key} className="flex items-center justify-between gap-4 py-2.5">
              <span className="min-w-0 text-sm">
                <span className="block font-medium">{t(`notificationSettings.topics.${tp.key}`)}</span>
                <span className="block text-xs text-muted-foreground">{t(`${M}.channels.topicHints.${tp.key}`)}</span>
              </span>
              <Switch
                checked={prefs[tp.key] ?? true}
                aria-label={`${t(`notificationSettings.topics.${tp.key}`)} — ${t(`${M}.channels.telegram`)}`}
                onCheckedChange={(v) => setPrefs((p) => ({ ...p, [tp.key]: v }))}
              />
            </li>
          ))}
        </ul>
      </Section>

      {/* SMS — bitta qator: holat va «SMS → Avtomatik SMS» ga havola. */}
      <Card className="py-0">
        <CardContent className="p-0">
          <Link
            to="/sms/auto"
            className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40 sm:px-5"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <MessageSquareText className="size-[18px]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1 text-sm">
              <span className="block font-medium">
                {t(on ? `${M}.smsOn` : `${M}.smsOff`)}
                {on && limit > 0
                  ? ` · ${t('smsSection.settings.freeLeft', { count: formatNumber(Math.max(0, limit - data.used)) })}`
                  : null}
              </span>
              <span className="block text-xs text-muted-foreground">{t('smsSection.settings.smsHint')}</span>
            </span>
            <span className="hidden text-sm font-medium text-primary sm:inline">{t('smsSection.settings.smsLink')}</span>
            <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </CardContent>
      </Card>

      {dirty && (
        <UnsavedChangesBar saving={updateTopics.isPending} onCancel={resetTopics} onSave={() => void save()} />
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
