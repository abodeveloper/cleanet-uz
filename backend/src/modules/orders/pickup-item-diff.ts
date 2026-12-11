import type { RecordPickupLineDto } from './dto/order.dto';
import type { OrderServiceAddon } from '../../common/utils/service-addons.util';

/** Diff faqat shu maydonlarga qaraydi — `OrderItem` to'liq kerak emas. */
export type PickupDraftItem = {
  id: string;
  serviceId: string;
  shortId: string;
  labelPrintedAt?: Date | null;
  addons?: OrderServiceAddon[] | null;
};

export type PickupItemPlan<T extends PickupDraftItem> = {
  /** Joyida qoladigan buyum va uning yangi qatori (miqdor = 1). */
  keep: Array<{ item: T; line: RecordPickupLineDto }>;
  /** Yangi buyum bo'ladigan qatorlar. */
  create: RecordPickupLineDto[];
  /** O'chadigan qoralama buyumlar. */
  remove: T[];
};

/**
 * Haydovchi qatorlarni qayta saqlaganda qaysi buyum QOLISHini hal qiladi.
 *
 * Avval hamma qoralama o'chib, qaytadan yozilardi: yopishtirilgan QR yorliq
 * o'chgan buyumga tegishli bo'lib qolib, skaner «topilmadi» derdi. Endi
 * `itemId` li qator o'sha buyumni saqlaydi — ID, `shortId` va yorliq kodi
 * o'zgarmaydi.
 *
 * Yorlig'i chop etilgan buyumning XIZMATI o'zgarsa, buyum qolmaydi: yorliqda
 * xizmat nomi yozilgan, eski yorliq endi boshqa narsani aytardi. Rad etilgan
 * variant — xizmatni almashtirib kodni saqlash: sexda yorliq bilan ro'yxat
 * bir-biriga to'g'ri kelmay qolardi.
 *
 * `relabel` (haydovchi, 2026-12-11) — buyum baribir qoladi (raqami, nuqson
 * rasmi bilan), yorlig'i esa eskiradi (`labelOutdated`) va yangisi so'raladi.
 */
export function planPickupItems<T extends PickupDraftItem>(
  drafts: T[],
  lines: RecordPickupLineDto[],
  relabel = false,
): PickupItemPlan<T> {
  const byId = new Map(drafts.map((item) => [item.id, item]));
  const claimed = new Set<string>();
  const keep: PickupItemPlan<T>['keep'] = [];
  const create: RecordPickupLineDto[] = [];

  for (const line of lines) {
    const count = Math.max(1, Math.floor(line.quantity));
    const item = line.itemId ? byId.get(line.itemId) : undefined;
    const reusable =
      !!item &&
      !claimed.has(item.id) &&
      (relabel || !(item.labelPrintedAt && item.serviceId !== line.serviceId));
    const plain = { ...line, itemId: undefined };
    if (!reusable) {
      create.push(plain);
      continue;
    }
    claimed.add(item.id);
    // Ishni aytmagan qator (eski ilova, boshqa ekran) buyumning o'z ishlarini
    // o'chirmasin: berilmagan = o'zgarmagan. Xizmat almashsa — yo'q: ish
    // eski xizmatniki, yangisida «topilmadi» xatosi chiqardi.
    if (
      plain.addons === undefined &&
      item.addons != null &&
      item.serviceId === line.serviceId
    ) {
      plain.addons = item.addons.map((a) => ({
        addonId: a.addonId,
        count: count,
      }));
    }
    // Qatordagi ish «birinchi N tasiga»: saqlanadigan buyum — birinchisi.
    const split = (take: (c: number) => number) =>
      plain.addons?.map((a) => ({ ...a, count: take(a.count) }));
    keep.push({
      item,
      line: { ...plain, quantity: 1, addons: split((c) => Math.min(c, 1)) },
    });
    if (count > 1) {
      create.push({
        ...plain,
        quantity: count - 1,
        addons: split((c) => Math.max(0, c - 1)),
      });
    }
  }

  return {
    keep,
    create,
    remove: drafts.filter((item) => !claimed.has(item.id)),
  };
}

type LabelFacts = {
  serviceId: string;
  width: string | null;
  length: string | null;
  area: string | null;
};

/**
 * Yorliqda YOZILGAN narsa o'zgardimi: buyum nomi, o'lchami, vazni. Qo'shimcha
 * ish va narx birinchi yorliqda yo'q — ular uchun qayta chiqarilmaydi.
 */
export function labelOutdated(before: LabelFacts, after: LabelFacts): boolean {
  const same = (a: string | null, b: string | null) =>
    (a == null ? null : Number(a)) === (b == null ? null : Number(b));
  return (
    before.serviceId !== after.serviceId ||
    !same(before.width, after.width) ||
    !same(before.length, after.length) ||
    !same(before.area, after.area)
  );
}

/**
 * Yangi buyum raqami shundan keyin boshlanadi. Soni emas, ENG KATTA raqam:
 * o'rtadagi buyum o'chsa (1-1, 1-3 qoladi), sanab berilgan 1-3 takrorlanardi.
 */
export function highestItemIndex(items: Array<{ shortId: string }>): number {
  let max = items.length;
  for (const { shortId } of items) {
    const n = Number(shortId.slice(shortId.lastIndexOf('-') + 1));
    if (Number.isInteger(n) && n > max) max = n;
  }
  return max;
}
