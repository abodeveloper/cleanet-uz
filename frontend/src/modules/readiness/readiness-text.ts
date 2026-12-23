import type { ReadinessItem } from './types';

type Translate = (
  key: string,
  params?: Record<string, string | number>,
) => string;

/** Ro'yxatda ko'rsatiladigan ismlar chegarasi — qolgani «va yana N ta». */
const MAX_NAMES = 5;

/**
 * Yetishmayotganlarning ekrandagi NOMLARI. Backend kod yuboradi (bajarish
 * turi, aloqa maydoni, kassa turi) — nom foydalanuvchi tilida chiziladi;
 * xodim va xizmat nomlari o'zgarmaydi.
 */
export function readinessMissingNames(
  item: ReadinessItem,
  t: Translate,
): string[] {
  switch (item.key) {
    case 'services':
      return item.missing.map((m) => t(`readiness.modes.${m}`));
    case 'profile':
      return item.missing.map((m) => t(`readiness.profileFields.${m}`));
    case 'opening_balance':
      return item.missing.map((code) => {
        if (code === 'cash_drawer' || code === 'owner_cash') {
          return t(`readiness.places.${code}`);
        }
        if (code.startsWith('owner_cash:')) {
          return t('readiness.places.owner_cash_of', {
            name: code.slice('owner_cash:'.length),
          });
        }
        return code;
      });
    default:
      return item.missing;
  }
}

/** «telefon va manzil», uchtadan boshlab «a, b va c». */
const joinAnd = (names: string[], t: Translate) =>
  names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} ${t('readiness.missing.and')} ${names[names.length - 1]}`;

/**
 * «Nima yetishmayapti» — ismlar/nomlar yoki son. Sof funksiya (UI import
 * qilmaydi): web va mobil bitta bandni bir xil o'qisin.
 */
export function readinessMissingText(
  item: ReadinessItem,
  t: Translate,
): string | null {
  const names = readinessMissingNames(item, t);
  if (item.key === 'services' && names.length) {
    return t('readiness.missing.modes', { list: names.join(', ') });
  }
  if (item.key === 'profile' && names.length) {
    return t('readiness.missing.profile', { list: joinAnd(names, t) });
  }
  if (item.key === 'opening_balance') {
    // Eski server faqat sonni yuboradi (`missing` bo'sh).
    if (names.length) {
      return t('readiness.missing.places', { list: joinAnd(names, t) });
    }
    if (item.count > 0) {
      return t('readiness.missing.cashboxes', { count: item.count });
    }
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
