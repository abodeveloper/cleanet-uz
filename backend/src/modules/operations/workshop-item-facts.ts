import {
  serviceBaseItemName,
  serviceGroupKey,
} from '../../common/settings/service-catalog';
import { itemPathOf } from '../../common/utils/item-path.util';
import { startOfItem } from '../../common/utils/item-start.query';
import type { LiveItem } from '../../common/utils/workshop-items.query';
import type { WorkshopPace } from '../../common/utils/workshop-pace.util';
import type { Order } from '../../entities/order.entity';
import type { OrderItem } from '../../entities/order-item.entity';
import { earliestReady } from './workshop-signals';

/** Buyumning yo'li; tsexda ishi tugagan bo'lsa — bo'sh. */
export const pathOfLive = (entry: LiveItem, now: Date) =>
  itemPathOf(
    entry.item,
    entry.required,
    entry.works,
    entry.item.service?.dryingMinutes,
    now.getTime(),
  );

/**
 * Bitta buyum haqida hisoblangan hamma narsa: boshlash vaqti, eng erta tayyor
 * bo'lishi, vaqti ma'lummi. «Umumiy» (buyurtma) va «Buyumlar» (buyum) shu yerdan
 * o'qiydi — bitta gilam bir sahifada «ulguradi», ikkinchisida «xavfda» chiqmasin.
 */
export function itemFactOf(
  item: OrderItem,
  entry: LiveItem | undefined,
  ctx: {
    order: Order;
    pace: WorkshopPace;
    now: Date;
    /** Boshlanishini kutayotganlar (`workshopStartsOf`). */
    waiting: { has(itemId: string): boolean };
  },
) {
  const { pace, now } = ctx;
  // «Shoshilinch» — alohida belgi; holat esa muddatdan, aks holda haftaga
  // va'da qilingani ham «bugun boshlansin» bo'lib qolardi.
  const byDate = { ...ctx.order, isUrgent: false } as Order;
  const kindKey = item.service ? serviceGroupKey(item.service) : '';
  const start = entry
    ? startOfItem({
        item: entry.item,
        order: byDate,
        service: entry.item.service,
        required: entry.required,
        works: entry.works,
        pace,
        now,
      })
    : null;
  const overrun = Boolean(entry?.delay?.stage === 'active' && entry.delay.late);
  return {
    item,
    entry,
    kindKey,
    kindName: item.service ? serviceBaseItemName(item.service) : '—',
    status: item.itemStatus,
    step: entry?.step ?? null,
    workName: entry?.work?.name ?? null,
    packagedAt: item.packagedAt,
    waiting: ctx.waiting.has(item.id),
    known: Boolean(start?.exact) && !overrun,
    start,
    readyBy: entry
      ? earliestReady({
          path: pathOfLive(entry, now),
          kind: kindKey,
          pace,
          delay: entry.delay,
          dryReadyAt: entry.item.dryReadyAt,
          dryingMinutes: entry.item.service?.dryingMinutes,
          now,
        })
      : null,
  };
}
