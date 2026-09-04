export type PendingFollowUpBannerMode = 'hidden' | 'discovered' | 'fromScheduled';

/** Operator qo'ng'iroq formasida ochiq follow-up banneri qachon va qanday ko'rinishini hal qiladi. */
export function resolvePendingFollowUpBanner(params: {
  hasExistingCustomer: boolean;
  urlFollowUpId: string;
  pendingFollowUp: { id: string } | null | undefined;
}): PendingFollowUpBannerMode {
  if (!params.hasExistingCustomer || !params.pendingFollowUp) return 'hidden';
  if (params.urlFollowUpId) return 'fromScheduled';
  return 'discovered';
}
