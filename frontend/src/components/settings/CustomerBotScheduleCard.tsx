import { ArrowRight, CalendarDays, MapPinned } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { CompanySettingsFormData } from '@/modules/auth';
import type { CustomerBotCompanyInfo } from './customer-bot-connection';

const K = 'settings.company.customerBot.schedule';

/**
 * Bot bu ikkisini ham ishlatadi, lekin ular «Ish qoidalari» da turadi
 * (davomat va logistika bilan BIR ma'lumot — ikkinchi nusxa ochilmaydi):
 * sex ish kunlari va bayramlar — «bugun olib ketish mumkinmi», xizmat
 * hududi — so'rov qayerdan qabul qilinadi. Bu yerda holat va havola.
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

  return (
    <Card>
      <SectionHeader
        icon={CalendarDays}
        title={t(`${K}.title`)}
        description={t(`${K}.description`)}
      />
      <CardContent className="divide-y divide-border/60">
        <Row
          icon={CalendarDays}
          label={t(`${K}.workDays`)}
          value={
            configured && days
              ? `${days}${holidays.length ? ` · ${t(`${K}.holidays`, { count: holidays.length })}` : ''}`
              : t(`${K}.workDaysNotSet`)
          }
          hint={t(`${K}.workDaysHint`)}
          href="/settings?tab=rules-orders"
          warn={!configured}
        />
        <Row
          icon={MapPinned}
          label={t(`${K}.area`)}
          value={
            radius && hasPoint
              ? t(`${K}.areaValue`, { km: radius })
              : t(`${K}.areaNotSet`)
          }
          hint={t(`${K}.areaHint`)}
          href="/settings?tab=rules-logistics"
        />
      </CardContent>
    </Card>
  );
}

function Row({
  icon: Icon,
  label,
  value,
  hint,
  href,
  warn = false,
}: {
  icon: typeof CalendarDays;
  label: string;
  value: string;
  hint: string;
  /** «Ish qoidalari» ning o'sha bo'limi: ish kunlari — muddatlarda, hudud — logistikada. */
  href: string;
  warn?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{label}</p>
        <p className={warn ? 'text-sm text-amber-700 dark:text-amber-400' : 'text-sm'}>
          {value}
        </p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <Button type="button" variant="outline" size="sm" asChild>
        <Link to={href}>
          {t(`${K}.open`)}
          <ArrowRight className="size-4" />
        </Link>
      </Button>
    </div>
  );
}
