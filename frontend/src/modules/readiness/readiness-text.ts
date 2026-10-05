import type { ReadinessItem } from './types';

type Translate = (
  key: string,
  params?: Record<string, string | number>,
) => string;

/** Ro'yxatda ko'rsatiladigan ismlar chegarasi — qolgani «va yana N ta». */
const MAX_NAMES = 5;

/**
 * «Nima yetishmayapti» — ismlar/nomlar yoki son. Sof funksiya (UI import
 * qilmaydi): web va mobil bitta bandni bir xil o'qisin.
 */
export function readinessMissingText(
  item: ReadinessItem,
  t: Translate,
): string | null {
  if (item.key === 'services' && item.missing.length) {
    return t('readiness.missing.modes', {
      list: item.missing.map((m) => t(`readiness.modes.${m}`)).join(', '),
    });
  }
  if (item.key === 'opening_balance' && item.count > 0) {
    return t('readiness.missing.cashboxes', { count: item.count });
  }
  if (item.missing.length) {
    const shown = item.missing.slice(0, MAX_NAMES).join(', ');
    const rest = item.missing.length - MAX_NAMES;
    return t(
      `readiness.missing.${item.key === 'pay_plans' ? 'staff' : 'services'}`,
      {
        list:
          rest > 0
            ? t('readiness.missing.more', { list: shown, count: rest })
            : shown,
      },
    );
  }
  return null;
}
