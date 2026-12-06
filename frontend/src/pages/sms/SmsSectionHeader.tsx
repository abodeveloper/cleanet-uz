import { NavLink } from 'react-router-dom';
import { MessageSquareText } from 'lucide-react';
import { PageHeader } from '@/components/common';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

/**
 * «SMS» bo'limi (owner 2026-12-06): sidebar'da BITTA qator, ichida uch tab —
 * Hisob (`/sms`), Xabarnomalar (`/promo-sms`), Avtomatik SMS (`/sms/auto`).
 * Hammasi bitta SMS hisobidan ketadi, shuning uchun bitta joyda.
 *
 * Tablar manzilga bog'liq (havola), `?tab=` emas: Xabarnomalarning o'z ichki
 * tablari (`?tab=texts|rules`) bor, ikki daraja bir parametrda to'qnashardi.
 * Ko'rinishi ham boshqa — chiziqli; ichki tablar avvalgidek segment.
 * Rejected: SMS pulini «Sozlamalar → To'lovlar» da obuna bilan birga saqlash
 * (obuna — boshqa narsa) va sidebar'da guruh ichida guruh.
 */
const TABS = [
  { to: '/sms', key: 'account', end: true },
  { to: '/promo-sms', key: 'promo', end: false },
  { to: '/sms/auto', key: 'auto', end: true },
] as const;

export function SmsSectionHeader({ action }: { action?: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('smsSection.title')}
        description={t('smsSection.subtitle')}
        icon={MessageSquareText}
        action={action}
      />
      <nav className="flex gap-6 overflow-x-auto border-b border-border/70" aria-label={t('smsSection.title')}>
        {TABS.map((tab) => (
          <NavLink
            key={tab.key}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              cn(
                '-mb-px whitespace-nowrap border-b-2 px-0.5 pb-2.5 pt-1 text-sm font-medium transition-colors',
                isActive
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )
            }
          >
            {t(`smsSection.tabs.${tab.key}`)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
