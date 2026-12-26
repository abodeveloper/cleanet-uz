import type { CompanySettingsFormData } from '@/modules/auth';
import type { LeadDeclineReasons } from '@/modules/order-requests';

export type LeadReasonsForm = CompanySettingsFormData['leadDeclineReasons'];

/** Chegaralar backend bilan bir xil (`lead-decline-reasons.ts`). */
export const OWN_REASONS_MAX = 15;
export const OWN_REASON_NAME_MAX = 40;

/** Olib tashlangan sabab formaga chiqmaydi — nomini server o'zi saqlaydi. */
export function readLeadReasonsForm(stored?: LeadDeclineReasons | null): LeadReasonsForm {
  return {
    hidden: stored?.hidden ?? [],
    own: (stored?.own ?? [])
      .filter((o) => !o.removed)
      .map(({ code, name, hidden }) => ({ code, name, hidden })),
  };
}

const key = (v: string) => v.toLowerCase().replace(/[ʻʼ‘’`´']/g, "'").trim();

/** Shu nom bormi: harf kattaligi va apostrof turi farq qilmaydi. */
export const reasonNameTaken = (name: string, names: string[]): boolean =>
  names.some((n) => key(n) === key(name));
