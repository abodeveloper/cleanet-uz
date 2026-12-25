/**
 * «Sof zarar» katagida nima turadi — ro'yxat va ish sahifasi BIR XIL aytsin.
 *
 * Pul yozilgan bo'lsa — har doim summa, natija qanday bo'lmasin: gilam
 * topilgandan keyin ham berilgan tovon qaytmaydi va hisobotda turadi. Ilgari
 * «Topildi» da «Zarar yo'q» chiqib, hisobot bilan zid bo'lardi. «Tovon
 * to'lanadi» deb yopilib summa yozilmagan ish ham «zarar yo'q» emas.
 */
export type NetLossState = 'amount' | 'pending' | 'unrecorded' | 'none';

export function netLossState(row: {
  status: string;
  outcome: string | null;
  compensatedAmount: string | number;
  penaltyAmount: string | number;
}): NetLossState {
  if (Number(row.compensatedAmount) > 0.01 || Number(row.penaltyAmount) > 0.01) {
    return 'amount';
  }
  if (row.status !== 'resolved') return 'pending';
  return row.outcome === 'compensated' ? 'unrecorded' : 'none';
}
