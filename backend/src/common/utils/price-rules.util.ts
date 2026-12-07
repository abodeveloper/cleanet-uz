import {
  OrderLifecycleStatus,
  ServiceUnitType,
  isTerminalItemStatus,
} from '../enums';
import type { ServicePriceOverride } from './order-pricing.util';
import { addonsUnitTotal, type OrderServiceAddon } from './service-addons.util';

/**
 * Operator buyurtmada kelishgan xizmat narxi — SHARTLI bo'lishi mumkin:
 * «50 m² dan oshsa — 11 000 so'm». `minQuantity` bo'sh = shartsiz (eski
 * «kelishilgan narx»).
 *
 * Ikki ustun ATAYLAB ajratilgan:
 * - `orders.service_price_rules` — operator NIMA kelishgani (qoida);
 * - `orders.service_price_overrides` — HOZIR amaldagi narxlar, shu fayldan
 *   chiqariladi (`resolvePriceRules`). Narx hisoblaydigan hamma joy (summa,
 *   navbatlar, ekranlar) faqat shuni o'qiydi va shartlarni bilishi shart emas.
 *
 * Shart m² / kg / dona bo'yicha va buyurtmadagi SHU XIZMATNING JAMI
 * o'lchovi bo'yicha tekshiriladi (bitta buyum bo'yicha emas) — mijoz bilan
 * «jami 120 m² gilam» deb kelishiladi. Chegaraga yetgach narx BUTUN hajmga
 * qo'llanadi.
 */
export interface ServicePriceRule {
  serviceId: string;
  unitPrice: string;
  /** Shu o'lchovdan (m² / kg / dona) boshlab amal qiladi; bo'sh = har doim. */
  minQuantity?: string | null;
}

export interface PriceRuleItem {
  serviceId: string;
  itemStatus: OrderLifecycleStatus;
  lostFromStatus?: OrderLifecycleStatus | null;
  area?: string | null;
  quantity?: number | null;
  service?: { unitType: ServiceUnitType } | null;
}

export function ruleThreshold(rule: Pick<ServicePriceRule, 'minQuantity'>) {
  const n = Number(rule.minQuantity ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function isConditionalRule(rule: Pick<ServicePriceRule, 'minQuantity'>) {
  return ruleThreshold(rule) > 0;
}

/**
 * Buyum hajmga sanaladimi. Bekor qilingan va sexga KELMAGAN buyum —
 * yo'q. Bizda YO'QOLGAN buyum esa sanaladi: mijoz bizning aybimiz bilan
 * kelishilgan chegirmasini yo'qotmasin (summaga u baribir kirmaydi).
 */
function countsTowardVolume(item: PriceRuleItem): boolean {
  if (!isTerminalItemStatus(item.itemStatus)) return true;
  return (
    item.itemStatus === OrderLifecycleStatus.LOST &&
    item.lostFromStatus !== OrderLifecycleStatus.PENDING_INTAKE
  );
}

function itemVolume(item: PriceRuleItem): number {
  if (item.service?.unitType === ServiceUnitType.PIECE) {
    return Math.max(1, item.quantity ?? 1);
  }
  return Number(item.area ?? 0) || 0;
}

/** Xizmat bo'yicha jami o'lchov (m² / kg / dona). */
export function serviceVolumes(items: PriceRuleItem[]): Map<string, number> {
  const volumes = new Map<string, number>();
  for (const item of items) {
    if (!item.serviceId || !countsTowardVolume(item)) continue;
    volumes.set(
      item.serviceId,
      (volumes.get(item.serviceId) ?? 0) + itemVolume(item),
    );
  }
  return volumes;
}

function withAddons(
  rule: ServicePriceRule,
  addons: OrderServiceAddon[] | null | undefined,
): ServicePriceOverride {
  const extra = addonsUnitTotal(addons, rule.serviceId);
  return {
    serviceId: rule.serviceId,
    unitPrice: extra
      ? (Number(rule.unitPrice) + extra).toFixed(2)
      : rule.unitPrice,
  };
}

/**
 * Hozir amaldagi narxlar: har xizmat uchun shartiga yetgan qoidalardan
 * ENG KATTA chegaralisi. Hech biriga yetmagan xizmat ro'yxatga kirmaydi —
 * u buyumning o'z (katalog) narxida hisoblanadi.
 *
 * Qo'shimcha xizmat kelishilgan narx USTIGA qo'shiladi: kelishuv yuvish haqida,
 * aks holda narx kelishilgan buyurtmada solib berish tekin bo'lib qolardi.
 * Shu yerda qo'shiladi — amaldagi narxni o'qiydigan joylar bilishi shart emas.
 */
export function resolvePriceRules(
  rules: ServicePriceRule[] | null | undefined,
  items: PriceRuleItem[],
  addons?: OrderServiceAddon[] | null,
): ServicePriceOverride[] | null {
  if (!rules?.length) return null;
  const volumes = serviceVolumes(items);
  const best = new Map<string, ServicePriceRule>();
  for (const rule of rules) {
    if (!rule.serviceId) continue;
    const threshold = ruleThreshold(rule);
    if ((volumes.get(rule.serviceId) ?? 0) < threshold) continue;
    const current = best.get(rule.serviceId);
    if (!current || threshold >= ruleThreshold(current)) {
      best.set(rule.serviceId, rule);
    }
  }
  const resolved = [...best.values()].map((r) => withAddons(r, addons));
  return resolved.length ? resolved : null;
}

/**
 * Buyumga MUZLATISH mumkin bo'lgan narxlar — faqat shartsizlari. Shartli
 * narx muzlatilsa, hajm keyin chegaradan tushganda (buyum bekor qilindi)
 * chegirma buyumda qolib ketardi.
 */
export function unconditionalOverrides(
  rules: ServicePriceRule[] | null | undefined,
  addons?: OrderServiceAddon[] | null,
): ServicePriceOverride[] | null {
  const rows = (rules ?? [])
    .filter((r) => r.serviceId && !isConditionalRule(r))
    .map((r) => withAddons(r, addons));
  return rows.length ? rows : null;
}

/** Bitta xizmatda bir xil chegarali ikkita qoida — qaysi biri amal qilishi noaniq. */
export function findDuplicateRule(
  rules: ServicePriceRule[],
): ServicePriceRule | null {
  const seen = new Set<string>();
  for (const rule of rules) {
    const key = `${rule.serviceId}:${ruleThreshold(rule)}`;
    if (seen.has(key)) return rule;
    seen.add(key);
  }
  return null;
}
