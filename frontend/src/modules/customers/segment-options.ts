import { CUSTOMER_SEGMENTS, type CustomerSegment } from './constants';

export interface CustomerSegmentOption {
  value: CustomerSegment;
  label: string;
  description?: string;
}

/** Mijoz profili selectlari — label + tavsif (Hint kaliti). */
export function buildCustomerSegmentOptions(
  t: (key: string) => string,
  options?: { withDescription?: boolean },
): CustomerSegmentOption[] {
  const withDescription = options?.withDescription ?? true;

  return CUSTOMER_SEGMENTS.map((value) => ({
    value,
    label: t(`customerSegment.${value}`),
    ...(withDescription
      ? { description: t(`customerSegment.${value}Hint`) }
      : {}),
  }));
}
