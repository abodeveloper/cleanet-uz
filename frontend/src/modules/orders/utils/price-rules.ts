/**
 * Shartli kelishilgan narx («50 m² dan — 11 000») — ekran uchun holat.
 *
 * Hisobning O'ZI serverda (`backend/src/common/utils/price-rules.util.ts`):
 * amaldagi narxlar `servicePriceOverrides` bo'lib keladi va summa shundan.
 * Bu fayl faqat «qoida amaldami, chegaragacha qancha qoldi?» degan savolga
 * javob beradi — qoidalar o'sha fayl bilan BIR XIL (spec solishtiradi).
 * Web va mobil ulashadi, shuning uchun UI import qilmaydi.
 */

export interface PriceRuleView {
  serviceId: string;
  unitPrice: string;
  minQuantity?: string | null;
  serviceName?: string | null;
}

export interface PriceRuleItemInput {
  serviceId?: string | null;
  itemStatus?: string | null;
  lostFromStatus?: string | null;
  area?: string | null;
  quantity?: number | null;
  unitType?: string | null;
  service?: { unitType?: string | null } | null;
}

export interface PriceRuleState {
  rule: PriceRuleView;
  /** 0 — shartsiz. */
  threshold: number;
  /** Buyurtmadagi shu xizmatning jami o'lchovi. */
  volume: number;
  unitType: string | null;
  /** Hozir amal qiladi (shartga yetgan pog'onalardan eng kattasi). */
  active: boolean;
}

export function ruleThreshold(rule: { minQuantity?: string | null }): number {
  const n = Number(rule.minQuantity ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Bekor qilingan va sexga kelmagan — yo'q; bizda yo'qolgani sanaladi. */
function countsTowardVolume(item: PriceRuleItemInput): boolean {
  if (item.itemStatus === 'cancelled') return false;
  if (item.itemStatus === 'lost') return item.lostFromStatus !== 'pending_intake';
  return true;
}

function itemUnitType(item: PriceRuleItemInput): string | null {
  return item.service?.unitType ?? item.unitType ?? null;
}

export function serviceVolume(
  items: PriceRuleItemInput[],
  serviceId: string,
): number {
  return items
    .filter((item) => item.serviceId === serviceId && countsTowardVolume(item))
    .reduce((sum, item) => {
      if (itemUnitType(item) === 'piece') {
        return sum + Math.max(1, item.quantity ?? 1);
      }
      return sum + (Number(item.area ?? 0) || 0);
    }, 0);
}

/** Har qoida holati — xizmat bo'yicha, chegarasi o'sish tartibida. */
export function describePriceRules(
  rules: PriceRuleView[] | null | undefined,
  items: PriceRuleItemInput[],
): PriceRuleState[] {
  const list = (rules ?? []).filter((r) => r.serviceId);
  const best = new Map<string, number>();
  const volumes = new Map<string, number>();
  for (const rule of list) {
    const volume =
      volumes.get(rule.serviceId) ?? serviceVolume(items, rule.serviceId);
    volumes.set(rule.serviceId, volume);
    const threshold = ruleThreshold(rule);
    if (volume >= threshold) {
      best.set(rule.serviceId, Math.max(best.get(rule.serviceId) ?? -1, threshold));
    }
  }
  return list
    .map((rule) => {
      const threshold = ruleThreshold(rule);
      const sample = items.find(
        (item) => item.serviceId === rule.serviceId && itemUnitType(item),
      );
      const unitType = sample ? itemUnitType(sample) : null;
      return {
        rule,
        threshold,
        volume: volumes.get(rule.serviceId) ?? 0,
        unitType,
        active: best.get(rule.serviceId) === threshold,
      };
    })
    .sort((a, b) =>
      a.rule.serviceId === b.rule.serviceId
        ? a.threshold - b.threshold
        : a.rule.serviceId.localeCompare(b.rule.serviceId),
    );
}
