import { savedNote } from '@/modules/text/join-text';
import { moneyPlaceLabel } from './place-label';
import type { PlaceMovement } from './types';

/** To'lov turi → harakat sarlavhasi (`PaymentType` kodlari). */
const PAYMENT_TITLE: Record<string, string> = {
  order: 'cashboxes.detail.type.payment_order',
  advance: 'cashboxes.detail.type.payment_advance',
  debt_repayment: 'cashboxes.detail.type.payment_debt',
};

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
  const note = d.note ? savedNote(d.note) : d.note;
  const place = (p: NonNullable<PlaceMovement['detail']['from']>) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };
  const lines: (string | null | undefined | false)[] = [];
  let title = t(`cashboxes.detail.type.${m.type}`);

  switch (m.type) {
    case 'payment':
    case 'refund':
      // Sarlavha — pul NIMA uchun kelgani (to'lov turi): buyurtma uchun,
      // avans yoki eski qarzni to'lash. Ilgari hammasi bir xil «To'lov
      // qabul qilindi» edi va qarz to'lovini buyum olib ketishdagi to'lovdan
      // ajratib bo'lmasdi.
      if (m.type === 'payment' && d.paymentType && PAYMENT_TITLE[d.paymentType]) {
        title = t(PAYMENT_TITLE[d.paymentType]);
      }
      // Haydovchi (yoki boshqa xodim) yig'ib, kassada tasdiqlangan pul — kim
      // topshirgani BIRINCHI qator: «bu pul qayerdan keldi?» degan javob.
      if (m.type === 'payment' && d.fromStaff) {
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
      lines.push(note);
      break;
    case 'salary':
      lines.push(d.workerName && t('cashboxes.detail.worker', { name: d.workerName }));
      break;
    case 'transfer_in':
      lines.push(d.from && t('cashboxes.detail.placeFrom', { place: place(d.from) }), note);
      break;
    case 'transfer_out':
      lines.push(d.to && t('cashboxes.detail.placeTo', { place: place(d.to) }), note);
      break;
    case 'cash_difference':
      title = t(
        Number(m.amount) > 0
          ? 'cashboxes.detail.type.cash_surplus'
          : 'cashboxes.detail.type.cash_shortage',
      );
      lines.push(
        d.shift ? t('cashboxes.detail.shiftDiff') : null,
        d.businessDate && t('cashboxes.detail.closeDate', { date: opts.formatDate(d.businessDate) }),
        d.shift ? note : null,
      );
      break;
    case 'opening':
      // Bir martalik yozuv: tizimdan OLDIN kassada bo'lgan pul. Daromad
      // emas — buni qatorning o'zi aytsin, aks holda «kirim» bo'lib o'qiladi.
      lines.push(t('cashboxes.detail.openingNote'));
      break;
    case 'other':
      if (d.encashment) title = t('cashboxes.detail.type.encashment');
      lines.push(note);
      break;
    default:
      lines.push(note);
  }
  return { title, lines: lines.filter((x): x is string => !!x) };
}
