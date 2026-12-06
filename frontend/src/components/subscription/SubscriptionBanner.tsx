import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronRight,
  Info,
  Lock,
  MessageCircle,
  Phone,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/stores/auth-store';
import { useSubscriptionStatus } from '@/modules/subscription';
import type { SubscriptionSeverity } from '@/modules/subscription';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { telHref, telegramHref } from '@/lib/platform-contacts';
import { cn } from '@/lib/utils';

/** Bugungi kun uchun yopish belgisi — ertaga banner qaytadan chiqadi. */
function dismissKey(severity: string): string {
  return `sw-sub-dismissed:${severity}:${new Date().toDateString()}`;
}

const SEVERITY_TONE: Record<
  Exclude<SubscriptionSeverity, 'none'>,
  { shell: string; icon: string; eyebrow: string; Icon: typeof Info }
> = {
  info: {
    shell:
      'border-sky-200/70 bg-gradient-to-r from-sky-50/80 via-card to-card shadow-sm dark:border-sky-900/40 dark:from-sky-950/25 dark:via-card dark:to-card',
    icon: 'bg-sky-100 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400',
    eyebrow: 'text-sky-700/80 dark:text-sky-300/80',
    Icon: Info,
  },
  warning: {
    shell:
      'border-amber-200/70 bg-gradient-to-r from-amber-50/80 via-card to-card shadow-sm dark:border-amber-900/40 dark:from-amber-950/25 dark:via-card dark:to-card',
    icon: 'bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400',
    eyebrow: 'text-amber-800/80 dark:text-amber-300/80',
    Icon: AlertTriangle,
  },
  critical: {
    shell:
      'border-red-200/70 bg-gradient-to-r from-red-50/80 via-card to-card shadow-sm dark:border-red-900/40 dark:from-red-950/25 dark:via-card dark:to-card',
    icon: 'bg-red-100 text-red-600 dark:bg-red-950/50 dark:text-red-400',
    eyebrow: 'text-red-800/80 dark:text-red-300/80',
    Icon: Lock,
  },
};

function ContactChip({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: typeof Phone;
  label: string;
}) {
  return (
    <a
      href={href}
      className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-background/70 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-border hover:bg-muted/60"
    >
      <Icon className="size-3.5 opacity-70" strokeWidth={1.75} />
      {label}
    </a>
  );
}

/**
 * Obuna muddati haqidagi ogohlantirish tasmasi.
 *
 * Qoidalar:
 * - `info`/`warning` — kuniga bir marta yopish mumkin.
 * - `critical` — yopilmaydi: ish to'xtash arafasida yoki to'xtagan.
 * - Rahbardan boshqa rollar faqat `critical` da xabar ko'radi va ularga
 *   to'lov emas, rahbarga murojaat qilish aytiladi (ular to'lay olmaydi).
 */
export function SubscriptionBanner() {
  const { t } = useTranslation();
  const { subscriptionState } = useLabels();
  const role = useAuthStore((s) => s.user?.role);
  const { data } = useSubscriptionStatus();
  const [dismissed, setDismissed] = useState<string | null>(null);

  if (!data || data.severity === 'none' || !data.message) return null;

  const isAdmin = role === 'company_admin';
  if (!isAdmin && data.severity !== 'critical') return null;

  const severity = data.severity as Exclude<SubscriptionSeverity, 'none'>;
  const canDismiss = severity !== 'critical';
  const key = dismissKey(severity);

  if (canDismiss && (dismissed === key || localStorage.getItem(key) === '1')) {
    return null;
  }

  const tone = SEVERITY_TONE[severity];
  const { Icon } = tone;
  const contacts = data.contacts;
  const stateLabel =
    subscriptionState[data.state as keyof typeof subscriptionState] ??
    data.state;
  const message = isAdmin ? data.message : t('subscription.banner.staffNotice');

  return (
    <div className="px-4 pt-3 sm:px-6 sm:pt-4">
      <div
        role="status"
        className={cn(
          'flex items-start gap-3.5 rounded-xl border px-4 py-3.5 sm:gap-4',
          tone.shell,
        )}
      >
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl sm:size-11',
            tone.icon,
          )}
        >
          <Icon className="size-5" strokeWidth={1.75} />
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="space-y-1">
            <p
              className={cn(
                'text-[11px] font-semibold uppercase tracking-wide',
                tone.eyebrow,
              )}
            >
              {stateLabel}
            </p>
            <p className="text-sm font-medium leading-snug text-foreground">
              {message}
            </p>
          </div>

          {isAdmin && (contacts.supportPhone || contacts.contactTelegram) && (
            <div className="flex flex-wrap items-center gap-2">
              {contacts.supportPhone && (
                <ContactChip
                  href={telHref(contacts.supportPhone)}
                  icon={Phone}
                  label={contacts.supportPhone}
                />
              )}
              {contacts.contactTelegram && (
                <ContactChip
                  href={telegramHref(contacts.contactTelegram)}
                  icon={MessageCircle}
                  label={contacts.contactTelegram}
                />
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isAdmin && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="hidden h-8 gap-1 rounded-lg border-border/70 bg-background/80 px-2.5 text-xs sm:inline-flex"
            >
              <Link to="/settings?tab=subscription">
                {t('subscription.settingsTab')}
                <ChevronRight className="size-3.5 opacity-60" />
              </Link>
            </Button>
          )}

          {canDismiss && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('common.actions.close')}
              className="size-8 shrink-0 rounded-lg text-muted-foreground hover:bg-background/80 hover:text-foreground"
              onClick={() => {
                localStorage.setItem(key, '1');
                setDismissed(key);
              }}
            >
              <X className="size-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
