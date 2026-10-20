import { In, type EntityManager } from 'typeorm';
import { WaiverRequestStatus } from '../../common/enums';
import type { Order } from '../../entities/order.entity';
import { WaiverRequest } from '../../entities/waiver-request.entity';

/**
 * MIJOZ ko'radigan buyurtma — kutilayotgan kechish ham hisobga olingan.
 *
 * Xodim yopishda limitdan oshgan kechish qilsa u rahbar tasdig'iga ketadi
 * va `waived_amount` ga hali yozilmaydi. Server esa qarzni ham, Click
 * havolasini ham uni AYIRIB hisoblaydi (`orderRemainingBalance`,
 * `PENDING_WAIVER_SUM_SQL`). Mijoz ekrani faqat `waived_amount` ga
 * qarasa, bitta buyurtma ikki xil qoldiq ko'rsatardi: bosh sahifada qarz
 * 260 000, buyurtma ichida 268 000, va havola «qisman» deb o'ylanib
 * ortiqcha «Hammasini to'lash» tugmasi chiqardi.
 *
 * Shuning uchun mijozga ko'rsatishdan OLDIN buyurtma nusxasining
 * `waivedAmount` iga kutilayotgan kechish qo'shiladi — chek, qoldiq va
 * to'lov qarori server bilan bir raqamni oladi. Mijozga «tasdiq
 * kutilmoqda» deyilmaydi: bu kelishuvni u xodimdan eshitgan, rahbar rad
 * etsa server qarzni qayta hisoblaydi va ekran o'zi o'zgaradi.
 *
 * Asl obyektlar O'ZGARTIRILMAYDI (nusxa qaytadi) — saqlanib qolsa
 * kechish ikki marta yozilardi.
 */
export async function withPendingWaivers<T extends Pick<Order, 'id' | 'waivedAmount'>>(
  manager: EntityManager,
  orders: T[],
): Promise<T[]> {
  if (!orders.length) return orders;
  const rows = await manager
    .getRepository(WaiverRequest)
    .createQueryBuilder('wr')
    .select('wr.order_id', 'orderId')
    .addSelect('COALESCE(SUM(CAST(wr.amount AS DECIMAL)), 0)', 'total')
    .where({ orderId: In(orders.map((o) => o.id)), status: WaiverRequestStatus.PENDING })
    .groupBy('wr.order_id')
    .getRawMany<{ orderId: string; total: string }>();
  const pending = new Map(rows.map((r) => [r.orderId, Number(r.total) || 0]));
  return orders.map((o) => {
    const extra = pending.get(o.id) ?? 0;
    if (extra <= 0) return o;
    const copy = Object.assign(Object.create(Object.getPrototypeOf(o) as object) as T, o);
    copy.waivedAmount = ((Number(o.waivedAmount) || 0) + extra).toFixed(2);
    return copy;
  });
}

export async function withPendingWaiver<T extends Pick<Order, 'id' | 'waivedAmount'>>(
  manager: EntityManager,
  order: T,
): Promise<T> {
  return (await withPendingWaivers(manager, [order]))[0];
}
