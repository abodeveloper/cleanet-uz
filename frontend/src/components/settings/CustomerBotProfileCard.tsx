import { IdCard } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { SectionHeader } from '@/components/common';
import { FormTextarea } from '@/components/forms';
import { Card, CardContent } from '@/components/ui/card';
import type { CompanySettingsFormData } from '@/modules/auth';

/**
 * Bot tavsifi — mijoz botni ochganda Telegram'ning o'zi ko'rsatadigan
 * matn. Ilgari u token bilan bitta «Bot ma'lumotlari» texnik kartasida
 * edi, holbuki u MIJOZ o'qiydigan matn (AI ham undan foydalanadi) — endi
 * «Mijoz ko'radi» bo'limida, salomlashuv bilan yonma-yon.
 */
export function CustomerBotProfileCard() {
  const { t } = useTranslation();
  return (
    <Card>
      <SectionHeader
        icon={IdCard}
        title={t('settings.company.customerBot.profile.title')}
        description={t('settings.company.customerBot.profile.description')}
      />
      <CardContent className="space-y-4">
        <FormTextarea<CompanySettingsFormData>
          name="telegramBotDescription"
          label={t('settings.company.customerBot.botDescription')}
          hint={t('settings.company.customerBot.botDescriptionHint')}
          placeholder={t('settings.company.customerBot.botDescriptionPlaceholder')}
          rows={3}
        />
        <FormTextarea<CompanySettingsFormData>
          name="customerBot.descriptionRu"
          label={t('settings.company.customerBot.botDescriptionRu')}
          hint={t('settings.company.customerBot.botDescriptionRuHint')}
          rows={3}
        />
      </CardContent>
    </Card>
  );
}
