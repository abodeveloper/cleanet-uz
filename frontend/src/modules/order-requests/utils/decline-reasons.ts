import { ORDER_REQUEST_DECLINE_REASONS } from '../types/order-request.types';

/** Korxonaning voz kechish sabablari — backend `lead-decline-reasons.ts`. */
export interface LeadDeclineReasons {
  /** Yashirilgan tayyor sabablar. */
  hidden: string[];
  own: { code: string; name: string; hidden: boolean; removed: boolean }[];
}

type T = (key: string) => string;

const OTHER = 'other';
/** Tayyor nomlar (`orderRequests.declineReasons`): operatorniki va tizimniki. */
const NAMED = new Set<string>([...ORDER_REQUEST_DECLINE_REASONS, 'mistake', 'silent']);

/** Sabab nomi: tayyori tarjimadan, korxonaniki — yozilganidek. */
export function declineReasonName(
  code: string,
  reasons: LeadDeclineReasons | null | undefined,
  t: T,
): string {
  if (NAMED.has(code)) return t(`orderRequests.declineReasons.${code}`);
  return (
    reasons?.own.find((o) => o.code === code)?.name ?? t(`orderRequests.declineReasons.${OTHER}`)
  );
}

/** Tanlash ro'yxati: o'chirilganlari chiqmaydi, «Boshqa» doim oxirida. */
export function declineReasonOptions(
  reasons: LeadDeclineReasons | null | undefined,
  t: T,
): { value: string; label: string }[] {
  const hidden = reasons?.hidden ?? [];
  const codes = [
    ...ORDER_REQUEST_DECLINE_REASONS.filter((c) => c !== OTHER && !hidden.includes(c)),
    ...(reasons?.own ?? []).filter((o) => !o.hidden && !o.removed).map((o) => o.code),
    OTHER,
  ];
  return codes.map((value) => ({ value, label: declineReasonName(value, reasons, t) }));
}
