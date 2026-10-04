import { UserRole, WorkLogRole } from '../../common/enums';
import {
  IncentiveMetric,
  IncentivePeriod,
  IncentiveRewardKind,
  IncentiveScope,
} from '../../entities/incentive-rule.entity';

/**
 * Rag'bat o'lchovlari katalogi — YAGONA manba: har o'lchov qaysi ROLNING
 * ishi, birligi nima va manbasi qayerda. Rol o'lchovdan chiqadi (bitta
 * o'lchov — bitta rol), shuning uchun formada «kimga» alohida so'ralmaydi.
 *
 * Manba ish haqi bilan BIR XIL: sex ishi — `counted` ish yozuvi (m²
 * xizmat, ulush bilan; qayta yuvish ham sanaladi, qaytarilgan sifatsiz
 * ish — yo'q), haydovchi — o'zi olib kelgan va o'zi yetkazgan buyurtmalar.
 */
export const INCENTIVE_METRICS: Record<
  IncentiveMetric,
  { role: UserRole; unit: 'sqm' | 'orders'; workLogRole?: WorkLogRole }
> = {
  [IncentiveMetric.WASHED_AREA]: {
    role: UserRole.WASHER,
    unit: 'sqm',
    workLogRole: WorkLogRole.WASHER,
  },
  [IncentiveMetric.PACKED_AREA]: {
    role: UserRole.PACKAGER,
    unit: 'sqm',
    workLogRole: WorkLogRole.PACKAGER,
  },
  [IncentiveMetric.ON_SITE_AREA]: {
    role: UserRole.ON_SITE_WASHER,
    unit: 'sqm',
    workLogRole: WorkLogRole.ON_SITE_WASHER,
  },
  [IncentiveMetric.DRIVER_ORDERS]: {
    role: UserRole.DRIVER,
    unit: 'orders',
  },
};

/** Birlik matni (xabarlar uchun, o'zbekcha). */
export function unitUz(metric: IncentiveMetric): string {
  return INCENTIVE_METRICS[metric].unit === 'sqm' ? 'm²' : 'safar';
}

/**
 * Qoidaning «o'rni» — bir xil o'rinda ikki FAOL qoida bo'lmaydi: aks
 * holda bitta natija uchun ikki marta to'lanardi (savdo bonuslaridagi
 * «o'lchovlar kesishmasin» qoidasi). Mukofot TURI o'rinning qismi emas:
 * «birlik uchun» va «qat'iy summa» bir natija uchun baribir ikki to'lov.
 */
export function incentiveSlotKey(rule: {
  metric: IncentiveMetric;
  scope: IncentiveScope;
  period: IncentivePeriod;
}): string {
  return `${rule.metric}:${rule.scope}:${rule.period}`;
}

export function isRewardKind(v: unknown): v is IncentiveRewardKind {
  return Object.values(IncentiveRewardKind).includes(v as IncentiveRewardKind);
}
