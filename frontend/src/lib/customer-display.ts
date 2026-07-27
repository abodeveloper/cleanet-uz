import type { Customer } from '@/modules/customers';
export function formatCustomerSource(
  customer: Pick<Customer, 'source' | 'sourceNote'>,
  t: (key: string) => string,
): string {
  const label = t(`customerSource.${customer.source}`);
  if (customer.sourceNote?.trim()) {
    return `${label} — ${customer.sourceNote.trim()}`;
  }
  return label;
}
