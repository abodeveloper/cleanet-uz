import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
} from '../../../common/enums';
import { businessDateTimeLabel } from '../../../common/utils/business-time.util';
import { hoursText } from '../health/business-health-rules';
import { extractOrderRef } from '../tools/assistant-message.util';
import { foldText } from './action-text.util';

/**
 * «№ 12 holati», «12-buyurtma qayerda» — eng ko'p beriladigan savol. Javob
 * bazadan, modelsiz: darhol chiqadi, kunlik chegara yoki provayder hisobi
 * tugaganda ham ishlaydi (2026-12-25). Faqat holat so'ralganda: «nega
 * kechikyapti», «mijozga nima deyman» — tahlil, u modelda qoladi. Sof.
 */
const STATUS_WORDS =
  /(?<![a-z])(buyurtma\S*|zakaz\S*|gilam\S*|holat\S*|qay ahvolda|qaysi (?:bosqich|holat)\S*|qayer\S*|qaerda|qani|qanday|nima boldi|nima bolyapti|tayyor(?:mi|mikan|ligi|landimi)?|qachon tayyor(?: boladi)?|hozir|endi|ayt\S*|korsat\S*|ber|menga|bormi|kelgan|chi|nchi|ni|ning|da|esa|haqida|malumot|raqamli)(?![a-z])/g;
const ASKED =
  /(?<![a-z])(holat|ahvol|bosqich|qayer|qaerda|qani|tayyormi|tayyorlandimi|qachon tayyor|nima boldi|nima bolyapti)/;

export function parseOrderStatusAsk(message: string): string | null {
  const ref = extractOrderRef(message);
  if (!ref || !/^\d+$/.test(ref)) return null;
  const said = foldText(message);
  if (said.split(/\s+/).length > 7 || !ASKED.test(said)) return null;
  // Raqam va holat so'zlaridan boshqa gap bo'lsa — savol kengroq.
  const rest = said
    .replace(/№|#|\d+/g, ' ')
    .replace(STATUS_WORDS, ' ')
    .replace(/[^a-z]+/g, '');
  return rest ? null : ref;
}

/** «Mijoz so'rayapti, ismi Jasur, gilami qachon tayyor» — ismdan boshqa so'zlar. */
const NOT_NAME_WORD =
  /^(mijoz\S*|sorayapti|soradi|ismi|degan|buyurtma\S*|zakaz\S*|gilam\S*|holat\S*|qay|qaysi|ahvol\S*|bosqich\S*|qayer\S*|qaerda|qani|qanday|nima|boldi|bolyapti|boladi|tayyor\S*|qachon|hozir|ayt\S*|korsat\S*|ber|menga|haqida)$/;

/**
 * «Sardor To'rayevning buyurtmasi qayerda» — ism qismi. «Buyurtma/gilam» so'zi
 * SHART: «Bekzod qayerda» xodim haqida ham bo'lishi mumkin.
 */
export function parseNamedStatusAsk(message: string): string | null {
  const said = foldText(message);
  if (
    /\d/.test(said) ||
    !ASKED.test(said) ||
    !/(?<![a-z])(buyurtma|zakaz|gilam)/.test(said)
  ) {
    return null;
  }
  const name = message
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}]+|[^\p{L}‘'`’ʻ]+$/gu, ''))
    .filter((w) => w && !NOT_NAME_WORD.test(foldText(w)));
  return name.length > 0 && name.length <= 3 ? name.join(' ') : null;
}

/** Hamma holat — yangi kod qo'shilsa shu yer kompilyatsiyada yiqiladi. */
const VERDICT: Record<OrderLifecycleStatus, string> = {
  [OrderLifecycleStatus.PENDING]: 'olib kelish kutilmoqda',
  [OrderLifecycleStatus.IN_TRANSIT]: 'haydovchi olib kelyapti',
  [OrderLifecycleStatus.PENDING_INTAKE]: 'tsexga qabul qilish kutilmoqda',
  [OrderLifecycleStatus.QUEUED]: 'yuvish navbatida turibdi',
  [OrderLifecycleStatus.WASHING]: 'yuvilmoqda',
  [OrderLifecycleStatus.WASHED]: 'yuvilgan, qadoqlash kutilmoqda',
  [OrderLifecycleStatus.PACKAGING]: 'qadoqlanmoqda',
  [OrderLifecycleStatus.PACKAGED]: 'qadoqlangan',
  [OrderLifecycleStatus.PENDING_STORAGE]: 'omborga joylashtirilishi kutilmoqda',
  [OrderLifecycleStatus.IN_STORAGE]: 'tayyor, omborda turibdi',
  [OrderLifecycleStatus.READY_FOR_DELIVERY]: 'tayyor, yetkazish kutilmoqda',
  [OrderLifecycleStatus.OUT_FOR_DELIVERY]: 'yetkazilmoqda',
  [OrderLifecycleStatus.COMPLETED]: 'yakunlangan',
  [OrderLifecycleStatus.CANCELLED]: 'bekor qilingan',
  [OrderLifecycleStatus.LOST]: 'yo‘qolgan deb belgilangan',
};

export type OrderStatusFacts = {
  orderNumber: number;
  status: OrderLifecycleStatus;
  fulfillmentMode: OrderFulfillmentMode;
  isUrgent: boolean;
  customerName: string | null;
  totalAmount: string;
  paidAmount: string;
  waivedAmount: string;
  remainingAmount: string;
  promisedAt: Date | string | null;
  readyAt: Date | string | null;
  completedAt: Date | string | null;
  cancelledAt: Date | string | null;
  cancelReason: string | null;
  stageElapsedMinutes: number | null;
  isDeliveryLate: boolean;
  /** Kelishilgan vaqt so'z bilan: «Ertaga, 14:00–16:00». */
  pickupWhen: string | null;
  deliveryWhen: string | null;
  pickupDriver: string | null;
  deliveryDriver: string | null;
};

const som = (v: string | number) =>
  `${Math.round(Number(v)).toLocaleString('ru-RU').replace(/\s/g, ' ')} so‘m`;
const at = (v: Date | string) => businessDateTimeLabel(new Date(v));

/** `null` — joyida yuvish: bosqichlari boshqa, javobni model yozadi. */
export function orderStatusText(
  o: OrderStatusFacts,
  opts: { money: boolean; now?: Date },
): string | null {
  if (o.fulfillmentMode === OrderFulfillmentMode.ON_SITE) return null;
  const now = opts.now ?? new Date();
  const closed =
    o.status === OrderLifecycleStatus.COMPLETED ||
    o.status === OrderLifecycleStatus.CANCELLED ||
    o.status === OrderLifecycleStatus.LOST;
  const hours = (o.stageElapsedMinutes ?? 0) / 60;
  const lines: string[] = [];
  const head = `**№ ${o.orderNumber}: ${VERDICT[o.status]}**${
    !closed && hours >= 1 ? `, shu holatda ${hoursText(hours)}` : ''
  }.${!closed && o.isUrgent ? ' Shoshilinch.' : ''}`;

  if (o.customerName) lines.push(`Mijoz: ${o.customerName}`);
  if (o.status === OrderLifecycleStatus.PENDING) {
    lines.push(`Olib kelish vaqti: ${o.pickupWhen ?? 'kelishilmagan'}`);
    lines.push(`Haydovchi: ${o.pickupDriver ?? 'biriktirilmagan'}`);
  } else if (o.status === OrderLifecycleStatus.IN_TRANSIT && o.pickupDriver) {
    lines.push(`Haydovchi: ${o.pickupDriver}`);
  }
  // Hali olib kelinmagan buyurtmada muddat yo'qligi — oddiy hol, aytilmaydi.
  if (
    !closed &&
    !o.readyAt &&
    (o.promisedAt || o.status !== OrderLifecycleStatus.PENDING)
  ) {
    const late = o.promisedAt
      ? (now.getTime() - new Date(o.promisedAt).getTime()) / 3_600_000
      : 0;
    lines.push(
      o.promisedAt
        ? late > 0
          ? `Tayyor bo‘lish muddati o‘tgan: ${at(o.promisedAt)} edi, ${hoursText(late)} oldin`
          : `Tayyor bo‘lish muddati: ${at(o.promisedAt)}`
        : 'Tayyor bo‘lish muddati belgilanmagan',
    );
  }
  if (!closed && o.readyAt) {
    lines.push(`Tayyor bo‘lgan: ${at(o.readyAt)}`);
    lines.push(
      o.isDeliveryLate && o.deliveryWhen
        ? `Yetkazish vaqti o‘tgan: ${o.deliveryWhen} edi`
        : `Yetkazish vaqti: ${o.deliveryWhen ?? 'kelishilmagan'}`,
    );
    if (o.deliveryDriver) lines.push(`Haydovchi: ${o.deliveryDriver}`);
  }
  if (o.completedAt) lines.push(`Yakunlangan: ${at(o.completedAt)}`);
  if (o.cancelledAt) {
    lines.push(`Bekor qilingan: ${at(o.cancelledAt)}`);
    if (o.cancelReason?.trim()) lines.push(`Sabab: ${o.cancelReason.trim()}`);
  }
  if (opts.money && o.status !== OrderLifecycleStatus.CANCELLED) {
    // O'lchanmagan buyurtmada 0 so'm — «to'langan» emas.
    lines.push(
      Number(o.totalAmount) <= 0
        ? 'Summa: hali hisoblanmagan'
        : Number(o.paidAmount) <= 0 && Number(o.waivedAmount) <= 0
          ? `To‘lov: ${som(o.totalAmount)}, hali to‘lanmagan`
          : Number(o.remainingAmount) > 0 || Number(o.waivedAmount) > 0
            ? `To‘lov: jami ${som(o.totalAmount)}, to‘langan ${som(o.paidAmount)}${
                Number(o.waivedAmount) > 0
                  ? `, kechilgan ${som(o.waivedAmount)}`
                  : ''
              }, qoladi ${som(o.remainingAmount)}`
            : `To‘lov: ${som(o.totalAmount)}, to‘liq to‘langan`,
    );
  }
  return [head, ...lines.map((l) => `- ${l}`)].join('\n');
}

/** Qarz va ochiq buyurtma puli ARALASHTIRILMAYDI — kassada ikki xil qabul. */
export function debtText(
  name: string,
  debt: number,
  open: Array<{ orderNumber: number; due: number }>,
): string {
  const head =
    debt > 0
      ? `**${name}ning qarzi: ${som(debt)}.**`
      : `**${name}ning qarzi yo‘q.**`;
  if (!open.length) return head;
  return [
    head,
    `${debt > 0 ? 'Bundan tashqari, ochiq' : 'Ochiq'} buyurtmalarida hali to‘lanmagan pul bor (bu qarz emas, buyurtma sahifasida qabul qilinadi):`,
    ...open.slice(0, 5).map((o) => `- № ${o.orderNumber}: ${som(o.due)}`),
    ...(open.length > 5 ? [`- yana ${open.length - 5} ta buyurtma`] : []),
  ].join('\n');
}

export function collectText(
  orders: Array<{
    orderNumber: number;
    name: string | null;
    total: number;
    due: number;
  }>,
): string {
  const owed = orders.filter((o) => o.due > 0);
  const unknown = orders.filter((o) => o.total <= 0);
  const line = (o: (typeof orders)[number], tail: string) =>
    `- № ${o.orderNumber}${o.name ? `, ${o.name}` : ''}: ${tail}`;
  if (!owed.length && !unknown.length) {
    return orders.length
      ? '**Yo‘q.** Sizga biriktirilgan yetkazish va tashriflarda hammasi to‘langan.'
      : 'Hozir sizga biriktirilgan yetkazish yoki tashrif yo‘q, shuning uchun olinadigan pul ham yo‘q.';
  }
  const sum = owed.reduce((s, o) => s + o.due, 0);
  return [
    owed.length
      ? `**Ha, jami ${som(sum)} olasiz.**`
      : '**Summa hali hisoblanmagan**, u o‘lchangandan keyin chiqadi.',
    ...owed.slice(0, 10).map((o) => line(o, som(o.due))),
    ...unknown.slice(0, 5).map((o) => line(o, 'summa hali hisoblanmagan')),
    'Olgan pulingizni darhol o‘sha buyurtmada yozing, keyin kassirga topshiring.',
  ].join('\n');
}
