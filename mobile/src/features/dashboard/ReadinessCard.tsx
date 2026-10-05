import { useRouter } from 'expo-router';
import { AlertOctagon, CircleDashed } from 'lucide-react-native';
import { Fragment } from 'react';
import { View } from 'react-native';
import {
  readinessMissingText,
  useReadiness,
  type ReadinessKey,
} from '@/modules/readiness';
import { Card, Divider, ListRow, Text } from '~/components/ui';
import { SectionLabel } from '~/features/dashboard/HeroActionCard';
import { useTranslation } from '~/i18n';

/**
 * Mobil sozlamalar alohida ekranlarga bo'lingan — web'dagi `?tab=` yo'llari
 * bu yerda ishlamaydi. Ekrani yo'q band (Click) bosilmaydi.
 */
const MOBILE_HREF: Partial<Record<ReadinessKey, string>> = {
  services: '/services',
  pay_plans: '/users',
  service_rates: '/settings/payroll-rates',
  drivers: '/users',
  profile: '/settings/company',
  opening_balance: '/finance/cashboxes',
  work_rules: '/settings/work-rules',
  payroll_settings: '/settings/payroll-rates',
  customer_bot: '/settings/telegram-bot',
};

/**
 * Rahbarga ishga tayyorlik — web `ReadinessCard` bilan bir manba
 * (`GET /readiness`). Mobilda faqat KO'RSATADI va tegishli ekranga olib
 * boradi: «ko'rib chiqdim» belgisi va ixtiyoriy bandlar web'da — bir
 * martalik sozlash kompyuterda qilinadi. Hammasi tayyor bo'lsa yo'qoladi.
 */
export function ReadinessCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const { data } = useReadiness(true);

  if (!data || data.done === data.total) return null;

  const pending = data.items
    .filter((i) => !i.done && i.level !== 'optional')
    .sort((a, b) => Number(b.level === 'blocker') - Number(a.level === 'blocker'));

  return (
    <View className="gap-2">
      <View className="flex-row items-baseline justify-between">
        <SectionLabel>{t('readiness.title')}</SectionLabel>
        <Text variant="caption" tone="muted" className="px-1">
          {t('readiness.progress', { done: data.done, total: data.total })}
        </Text>
      </View>
      <Card padded={false}>
        {pending.map((item, index) => {
          const href = MOBILE_HREF[item.key];
          const blocker = item.level === 'blocker';
          return (
            <Fragment key={item.key}>
              {index > 0 ? <Divider inset /> : null}
              <ListRow
                title={t(`readiness.items.${item.key}.title`)}
                subtitle={
                  readinessMissingText(item, t) ??
                  t(`readiness.items.${item.key}.hint`)
                }
                icon={blocker ? AlertOctagon : CircleDashed}
                iconTone={blocker ? 'destructive' : 'muted'}
                tooltip={t(`readiness.items.${item.key}.hint`)}
                onPress={href ? () => router.push(href as never) : undefined}
              />
            </Fragment>
          );
        })}
      </Card>
    </View>
  );
}
