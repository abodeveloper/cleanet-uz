import { MessagesSquare } from 'lucide-react';
import { PageHeader } from '@/components/common';
import { CustomerMessagesTab } from '@/components/notifications/CustomerMessagesTab';
import { PlanFeatureNotice } from '@/components/settings/PlanFeatureNotice';
import { useTranslation } from '@/i18n';

/** «SMS → Avtomatik xabarlar» — mijozga o'zi ketadigan xabarlar (Telegram va SMS). */
export function SmsAutoPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <PageHeader title={t('smsSection.auto.title')} description={t('smsSection.auto.subtitle')} icon={MessagesSquare} />
      <PlanFeatureNotice features={['promo_sms']} />
      <CustomerMessagesTab />
    </div>
  );
}
