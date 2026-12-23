import { IdCard } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { SectionHeader } from '@/components/common';
import { FormTextarea } from '@/components/forms';
import { Card, CardContent } from '@/components/ui/card';
import type { CompanySettingsFormData } from '@/modules/auth';
import type { BotTextLocale } from './CustomerBotSections';

const K = 'settings.company.customerBot.profile';

/** Bot tavsifi — «Start» dan OLDIN Telegram ko'rsatadigan matn (AI ham o'qiydi). */
export function CustomerBotProfileCard({ locale }: { locale: BotTextLocale }) {
  const { t } = useTranslation();
  return (
    <Card>
      <SectionHeader icon={IdCard} title={t(`${K}.title`)} description={t(`${K}.description`)} />
      <CardContent>
        <FormTextarea<CompanySettingsFormData>
          key={locale}
          name={locale === 'uz' ? 'telegramBotDescription' : 'customerBot.descriptionRu'}
          label={t(`${K}.text`)}
          hint={t(`${K}.hint`)}
          maxLength={512}
          rows={3}
        />
      </CardContent>
    </Card>
  );
}
