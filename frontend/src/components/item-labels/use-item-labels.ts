import { useCompanyBranding } from '@/modules/companies';
import { labelItemDone, useOrderLabels, type LabelStage } from '@/modules/item-labels';

export function useLabels(orderId: string) {
  const { data: branding } = useCompanyBranding();
  const { data } = useOrderLabels(orderId, branding?.itemLabelsEnabled === true);
  return data?.required ? data : null;
}

/** Qabul tugmasi shu holatga qaraydi; yakuniy qaror serverda. */
export function useLabelsBlocked(orderId: string, stage: LabelStage = 'intake') {
  const data = useLabels(orderId);
  return !!data && data.items.some((i) => !labelItemDone(i, stage));
}

/** Yorliq shu buyurtmaga majburiymi: «Kelmadi» qator menyusiga ko'chadi. */
export function useLabelsActive(orderId: string) {
  return !!useLabels(orderId);
}

/** Skanerlangan gilam sexda: unda «Kelmadi» tugmasi ma'nosiz. */
export function useScannedItemIds(orderId: string) {
  const data = useLabels(orderId);
  return new Set(data?.items.filter((i) => i.scanned).map((i) => i.id));
}

