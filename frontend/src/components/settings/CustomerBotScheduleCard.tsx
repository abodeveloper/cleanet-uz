import { CalendarDays, Clock, MapPinned } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import type { CompanySettingsFormData } from '@/modules/auth';
import type { CustomerBotCompanyInfo } from './customer-bot-connection';
import { SettingsLinkRow } from './SettingsLinkRow';

const K = 'settings.company.customerBot.schedule';

/**
 * Bot bularni ham ishlatadi, lekin ular «Ish qoidalari» da turadi
 * (davomat va logistika bilan BIR ma'lumot — ikkinchi nusxa ochilmaydi):
 * sex ish kunlari va bayramlar — «bugun olib ketish mumkinmi», xizmat
 * hududi — so'rov qayerdan qabul qilinadi, mijozlar uchun ish vaqti — «Aloqa» da. Bu yerda holat va havola.
 */
export function CustomerBotScheduleCard({
  form,
  companyInfo,
}: {
  form: UseFormReturn<CompanySettingsFormData>;
  companyInfo?: CustomerBotCompanyInfo | null;
}) {
  const { t } = useTranslation();
  const calendar = form.watch('workCalendar') ?? companyInfo?.workCalendar;
  const configured =
    Boolean(form.watch('workCalendarTouched')) ||
    Boolean(companyInfo?.workCalendar?.configured);
  const radius = form.watch('serviceArea')?.radiusKm?.trim();
  const hasPoint = Boolean(companyInfo?.workshopLocation);
  const today = new Date().toISOString().slice(0, 10);
  const holidays = (calendar?.holidays ?? []).filter((h) => h.date >= today);

  const days = (calendar?.workDays ?? [])
    .slice()
    .sort((a, b) => a - b)
    .map((d) => t(`${K}.weekdays.${d}`))
    .join(', ');

  const bot = form.watch('customerBot');
  const hoursText =
    bot.hoursEnabled && bot.days.length
      ? `${bot.days.map((d) => t(`${K}.weekdays.${d}`)).join(', ')}, ${t(
          'settings.company.customerBot.features.hoursRange',
        )
          .replace('{from}', bot.open)
          .replace('{to}', bot.close)}`
      : null;

  return (
    <Card>
      <SectionHeader
        icon={CalendarDays}
        title={t(`${K}.title`)}
        description={t(`${K}.description`)}
      />
      <CardContent className="divide-y divide-border/60">
        <SettingsLinkRow
          icon={Clock}
          label={t('settings.company.leadRules.reply.hours')}
          value={hoursText ?? t(`${K}.hoursNotSet`)}
          to="/settings?tab=rules-leads"
          action={t(`${K}.open`)}
          warn={!hoursText}
        />
        <SettingsLinkRow
          icon={CalendarDays}
          label={t(`${K}.workDays`)}
          value={
            configured && days
              ? `${days}${holidays.length ? `, ${t(`${K}.holidays`, { count: holidays.length })}` : ''}`
              : t(`${K}.workDaysNotSet`)
          }
          to="/settings?tab=rules-orders"
          action={t(`${K}.open`)}
          warn={!configured}
        />
        <SettingsLinkRow
          icon={MapPinned}
          label={t(`${K}.area`)}
          value={
            radius && hasPoint
              ? t(`${K}.areaValue`, { km: radius })
              : t(`${K}.areaNotSet`)
          }
          to="/settings?tab=rules-logistics"
          action={t(`${K}.open`)}
        />
      </CardContent>
    </Card>
  );
}
