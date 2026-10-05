import type { Payment } from '../../entities/payment.entity';

/**
 * Pulni boshqa xodim (haydovchi, operator…) YIG'IB, kassada boshqa odam
 * TASDIQLAGANmi? Kunlik yopishdagi «Xodimlardan qabul qilingan» qatori va
 * kassa tarixidagi «Xodimdan qabul qilindi» sarlavhasi shu BITTA qoidadan —
 * ikki joyda ikki xil sanalmasin.
 */
export function isCollectedByStaff(
  p: Pick<Payment, 'collectedById' | 'confirmedById'>,
): boolean {
  return !!p.collectedById && !!p.confirmedById && p.collectedById !== p.confirmedById;
}
