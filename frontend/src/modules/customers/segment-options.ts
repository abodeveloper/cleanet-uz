import { CUSTOMER_SEGMENTS, type CustomerSegment } from './constants';

export interface CustomerSegmentOption {
  /** `''` — tanlanmagan (faqat formada). */
  value: CustomerSegment | '';
  label: string;
  description?: string;
}

/**
 * Mijoz profili selectlari — label + tavsif (Hint kaliti). `withNone` —
 * formalar: birinchi variant «Tanlanmagan»; filtrda u kerak emas.
 */
export function buildCustomerSegmentOptions(
  t: (key: string) => string,
  options?: { withDescription?: boolean; withNone?: boolean },
): CustomerSegmentOption[] {
  const withDescription = options?.withDescription ?? true;

  return [
    ...(options?.withNone ? [{ value: '' as const, label: t('customerSegment.none') }] : []),
    ...CUSTOMER_SEGMENTS.map((value) => ({
      value,
      label: t(`customerSegment.${value}`),
      ...(withDescription
        ? { description: t(`customerSegment.${value}Hint`) }
        : {}),
    })),
  ];
}
