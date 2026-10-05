import { moneyPlaceLabel } from './place-label';
import type { PlaceMovement } from './types';

type Translate = (key: string, params?: Record<string, string | number>) => string;

/**
 * Kassa tarixidagi harakatni O'QILADIGAN matnga aylantiradi: sarlavha
 * («To'lov qabul qilindi») va tafsilot qatorlari («Buyurtma #12»,
 * «Mijoz: …»). Web va mobil shu BITTA funksiyani ishlatadi — aks holda
 * bitta harakat ikki platformada boshqacha o'qilardi. Sof fayl (UI yo'q).
 *
 * Ma'lumoti yo'q qism TUSHIB QOLADI — «Mijoz: —» kabi bo'sh yorliq
 * chiqmaydi.
 */
export function describeMovement(
  m: PlaceMovement,
  t: Translate,
  opts: { categoryLabel: (code: string) => string; formatDate: (iso: string) => string },
): { title: string; lines: string[] } {
  const d = m.detail;
  const place = (p: NonNullable<PlaceMovement['detail']['from']>) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };
  const lines: (string | null | undefined | false)[] = [];
  let title = t(`cashboxes.detail.type.${m.type}`);

  switch (m.type) {
    case 'payment':
    case 'refund':
      // Haydovchi (yoki boshqa xodim) yig'ib, kassada tasdiqlangan pul —
      // sarlavhaning o'zi «xodimdan qabul qilindi» deydi va kim topshirgani
      // BIRINCHI qator: kassir «bu pul qayerdan keldi?» degan savolga shu
      // yerdan javob topadi.
      if (m.type === 'payment' && d.fromStaff) {
        title = t('cashboxes.detail.type.payment_staff');
        const who = [d.collectedByRole && t(`roles.${d.collectedByRole}`), d.collectedByName]
          .filter(Boolean)
          .join(' ');
        lines.push(who && t('cashboxes.detail.handedBy', { who }));
      } else {
        lines.push(
          d.collectedByName &&
            d.collectedByName !== m.actorName &&
            t('cashboxes.detail.collectedBy', { name: d.collectedByName }),
        );
      }
      lines.push(
        d.orderNumber != null && t('cashboxes.detail.order', { number: d.orderNumber }),
        d.customerName && t('cashboxes.detail.customer', { name: d.customerName }),
      );
      break;
    case 'expense':
      if (d.category) title = `${title} — ${opts.categoryLabel(d.category)}`;
      lines.push(d.note);
      break;
    case 'salary':
      lines.push(d.workerName && t('cashboxes.detail.worker', { name: d.workerName }));
      break;
    case 'transfer_in':
      lines.push(d.from && t('cashboxes.detail.placeFrom', { place: place(d.from) }), d.note);
      break;
    case 'transfer_out':
      lines.push(d.to && t('cashboxes.detail.placeTo', { place: place(d.to) }), d.note);
      break;
    case 'cash_difference':
      title = t(
        Number(m.amount) > 0
          ? 'cashboxes.detail.type.cash_surplus'
          : 'cashboxes.detail.type.cash_shortage',
      );
      lines.push(
        d.businessDate && t('cashboxes.detail.closeDate', { date: opts.formatDate(d.businessDate) }),
      );
      break;
    case 'opening':
      // Bir martalik yozuv: tizimdan OLDIN kassada bo'lgan pul. Daromad
      // emas — buni qatorning o'zi aytsin, aks holda «kirim» bo'lib o'qiladi.
      lines.push(t('cashboxes.detail.openingNote'));
      break;
    case 'other':
      if (d.encashment) title = t('cashboxes.detail.type.encashment');
      lines.push(d.note);
      break;
    default:
      lines.push(d.note);
  }
  return { title, lines: lines.filter((x): x is string => !!x) };
}
