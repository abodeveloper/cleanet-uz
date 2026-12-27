import { useTranslation } from '@/i18n';
import type { NavFlags } from '@/lib/role-access';
import { getAssistantNavPages } from '@/modules/ai-assistant/nav-pages';

const ALL_FLAGS: NavFlags = {
  internalRules: true,
  attendance: true,
  orderRequests: true,
  vehicles: true,
  logisticsMap: true,
  logisticsPages: true,
  insights: true,
};
import { useAuthStore } from '@/stores/auth-store';

/** Topilma darajasi ranglari — «Tahlil» paneli va bosh sahifa kartasi. */
export const FINDING_TONE = {
  critical: {
    dot: 'bg-red-500',
    icon: 'bg-red-100 text-red-600 dark:bg-red-400/12 dark:text-red-400',
    badge: 'danger',
  },
  warning: {
    dot: 'bg-amber-500',
    icon: 'bg-amber-100 text-amber-600 dark:bg-amber-400/12 dark:text-amber-400',
    badge: 'warning',
  },
  info: {
    dot: 'bg-sky-500',
    icon: 'bg-sky-100 text-sky-600 dark:bg-sky-400/12 dark:text-sky-400',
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
    // Menyuda bu sahifa «Tsex → Umumiy»: tugmada yolg'iz «Umumiy» hech narsa demaydi.
    if (path === '/workshop/overview') return t('roleHome.workshopState');
    // Faqat NOM uchun — bayroqli bandlar («Davomat», «Mashinalar») ham
    // topilsin. Ruxsat bu yerda emas: havolani server menyudan tekshirgan.
    const page = getAssistantNavPages(
      role,
      undefined,
      undefined,
      ALL_FLAGS,
    ).find((p) => p.href === path);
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
