import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import type { NotificationCategory } from '@/modules/notifications';
import {
  isUrgentNotification,
  notificationIcon,
  notificationTone,
  type NotificationTone,
} from '@/modules/notifications/notification-icons';
import { NotificationUrgentMark } from '@/components/notifications/NotificationUrgentMark';

/** Ohang → Tailwind (qo‘ng‘iroq + toast). */
export const NOTIFICATION_TONE_CLASS: Record<NotificationTone, string> = {
  info: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  primary: 'bg-primary/10 text-primary',
  success: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  warning: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  danger: 'bg-red-500/10 text-red-600 dark:text-red-400',
  muted: 'bg-muted text-muted-foreground',
};

/** @deprecated — `NOTIFICATION_TONE_CLASS` + `notificationTone` ishlating. */
export const NOTIFICATION_CATEGORY_CLASS: Record<
  NotificationCategory,
  string
> = {
  order: NOTIFICATION_TONE_CLASS.info,
  task: NOTIFICATION_TONE_CLASS.primary,
  payment: NOTIFICATION_TONE_CLASS.success,
  warehouse: NOTIFICATION_TONE_CLASS.warning,
  system: NOTIFICATION_TONE_CLASS.muted,
};

export interface NotificationToastProps {
  title: string;
  lines: string[];
  type: string;
  category: NotificationCategory;
  /** `data.msg` — shoshilinch / jarima variantini aniqlash. */
  msg?: string | null;
  onDismiss: () => void;
  onOpen?: () => void;
}

/**
 * Real-vaqt bildirishnoma toast — qo‘ng‘iroq paneli bilan bir xil:
 * ikonka + sarlavha + tafsilotlar alohida qatorlarda (· bilan emas).
 */
export function NotificationToast({
  title,
  lines,
  type,
  category,
  msg,
  onDismiss,
  onOpen,
}: NotificationToastProps) {
  const { t } = useTranslation();
  const urgent = isUrgentNotification(type, msg);
  const Icon = notificationIcon(type, category);
  const toneClass =
    NOTIFICATION_TONE_CLASS[notificationTone(type, category, msg)];

  return (
    <div
      role="status"
      className={cn(
        'relative flex w-[min(100vw-2rem,22.5rem)] items-start gap-3',
        'rounded-xl border border-border/80 bg-card p-3.5 pr-10',
        'shadow-[var(--shadow-float)]',
      )}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss();
        }}
        className={cn(
          'absolute -left-2 -top-2 flex size-6 items-center justify-center',
          'rounded-full border border-border/80 bg-card text-muted-foreground',
          'shadow-sm transition-colors hover:bg-muted hover:text-foreground',
        )}
        aria-label={t('common.actions.close')}
      >
        <X className="size-3.5" />
      </button>

      <button
        type="button"
        onClick={() => {
          onOpen?.();
          onDismiss();
        }}
        className="flex min-w-0 flex-1 items-start gap-3 text-left"
      >
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full',
            toneClass,
          )}
        >
          <Icon className="size-5" />
        </span>

        <span className="min-w-0 flex-1 pt-0.5">
          <span className="flex items-start gap-1 text-sm font-semibold leading-snug text-foreground">
            {urgent ? <NotificationUrgentMark /> : null}
            <span className="min-w-0">{title}</span>
          </span>
          {lines.length > 0 ? (
            <span className="mt-1 block space-y-0.5">
              {lines.map((line, i) => (
                <span
                  key={i}
                  className="block text-xs leading-snug text-muted-foreground"
                >
                  {line}
                </span>
              ))}
            </span>
          ) : null}
        </span>
      </button>
    </div>
  );
}
