import { useTranslation } from '@/i18n';
import { getAssistantNavPages } from '@/modules/ai-assistant/nav-pages';
import { useAuthStore } from '@/stores/auth-store';

/** Topilma darajasi ranglari — «Tahlil» paneli va bosh sahifa kartasi. */
export const FINDING_TONE = {
  critical: {
    dot: 'bg-red-500',
    stripe: 'before:bg-red-500',
    text: 'text-red-600 dark:text-red-400',
    icon: 'bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400',
    badge: 'danger',
  },
  warning: {
    dot: 'bg-amber-500',
    stripe: 'before:bg-amber-500',
    text: 'text-amber-600 dark:text-amber-400',
    icon: 'bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
    badge: 'warning',
  },
  info: {
    dot: 'bg-sky-500',
    stripe: 'before:bg-sky-500',
    text: 'text-sky-600 dark:text-sky-400',
    icon: 'bg-sky-100 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400',
    badge: 'info',
  },
} as const;

/**
 * Muammo tugmasining nomi — u olib boradigan sahifaning MENYUDAGI nomi
 * («Qarzdorlar»), umumiy «Ochish» emas. Havola filtr bilan bo'lishi
 * mumkin («/orders?…») — yo'l bo'yicha solishtiriladi.
 */
export function useFindingPageLabel() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  return (href: string) => {
    const path = href.split('?')[0];
    const page = getAssistantNavPages(role).find((p) => p.href === path);
    return page ? t(page.labelKey) : t('insights.finding.open');
  };
}

export function verdictLine(
  t: T,
  verdict: { critical: number; warning: number },
): string {
  return verdictText(t, verdict.critical, verdict.warning);
}

type T = ReturnType<typeof useTranslation>['t'];

function verdictText(t: T, critical: number, warning: number): string {
  if (critical > 0 && warning > 0) {
    return t('insights.verdict.both', { critical, warning });
  }
  if (critical > 0) return t('insights.verdict.critical', { count: critical });
  return t('insights.verdict.warning', { count: warning });
}
