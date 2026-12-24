import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
} from '../../../common/enums';
import { foldText } from './action-text.util';
import { parseWindow, readEither, type SpokenWindow } from './action-when';

/**
 * «№ 12 ni ertaga soat 15 ga ko'chir», «№ 12 yetkazishini Bekzodga ber» —
 * qaysi BOSQICH haqida ekani va aytilgan vaqt. Modelsiz: sana va buyurtma
 * xodimning o'z so'zidan. Sof.
 */
export type OrderLeg = 'pickup' | 'delivery' | 'visit';

export const LEG_UZ: Record<OrderLeg, string> = {
  pickup: 'olib kelish',
  delivery: 'yetkazish',
  visit: 'tashrif',
};

const MOVE =
  /kochir|(?<!\p{L})sur(ib|ing|gin)?(?!\p{L})|vaqti(ni)?\S*.{0,40}(ozgartir|belgila|qoy|otkaz|qil)|qayta (rejala|belgila)|перенес|перенести|измени\S* время|reschedule|(?<!\p{L})move/u;
/** Vaqt aytilsa kifoya: «№ 12 ni ertaga soat 15 ga o'tkaz». */
const SOFT =
  /(?<!\p{L})(otkaz|belgila|qoy|rejala|qoldir|borilsin|borsin|kelsin|keling)|назнач|поставь/u;
const NOT_THIS =
  /muddat|(?<!\p{L})srok|eslat|izoh|shoshilinch|qongiroq|напомн|звон|remind|call/u;

const PICKUP = /olib (kel|ket)|забор|забрать|pick ?up/u;
const DELIVERY = /yetkaz|достав|deliver/u;

export function legWord(message: string): 'pickup' | 'delivery' | null {
  for (const text of [foldText(message), message.toLowerCase()]) {
    if (DELIVERY.test(text)) return 'delivery';
    if (PICKUP.test(text)) return 'pickup';
  }
  return null;
}

/** Buyurtma raqami vaqt deb o'qilmasin: «№ 12 ga», «12-buyurtmani». */
export const ORDER_REF =
  /(?:buyurtma|заказ\S*|order)?\s*[#№]\s*\d+\s*(?:-?\s*buyurtma\S*|ning|ni|ga)?|\d+\s*-?\s*(?:chi|raqamli)?\s*(?:buyurtma\S*|заказ\S*)|(?:buyurtma\S*|заказ\S*|order)\s*\d+\s*(?:ning|ni|ga)?/giu;

export type RescheduleRequest = {
  /** `null` — qachonga ekani aytilmagan. */
  window: SpokenWindow | null;
  past: boolean;
  leg: 'pickup' | 'delivery' | null;
};

export function parseReschedule(
  message: string,
  now = new Date(),
): RescheduleRequest | null {
  const folded = foldText(message);
  const lower = message.toLowerCase();
  const has = (re: RegExp) => re.test(folded) || re.test(lower);
  if (has(NOT_THIS)) return null;
  const strong = has(MOVE);
  if (!strong && !has(SOFT)) return null;
  const read = (text: string) =>
    parseWindow(
      text
        .replace(ORDER_REF, ' ')
        // «Ertaga 15 ga», «15:30 ga» — ko'chirishda soat «ga» bilan aytiladi.
        .replace(
          /(?<![\d:.])(?:soat\s*)?(\d{1,2}(?::\d{2})?)\s*(?:ga|lar\s*ga)(?!\p{L})/gu,
          'soat $1 da',
        ),
      now,
    );
  const r = readEither(message, read);
  if (!strong && !r.window) return null;
  return { window: r.window, past: r.past, leg: legWord(message) };
}

/**
 * Mijozning gapi: «Aziza telefon qildi, ertaga emas shanba kuni kelinglar
 * deyapti». «Ko'chir» so'zi yo'q, lekin ma'nosi shu. Vaqt aniq aytilgan bo'lsin.
 */
export function parseCustomerMove(
  message: string,
  now = new Date(),
): RescheduleRequest | null {
  const folded = foldText(message);
  const lower = message.toLowerCase();
  const ru =
    /(просит|попросил|сказал|говорит|хочет)/u.test(lower) &&
    /(приех|забра|привез|достав|перенес|подъех)/u.test(lower);
  if (NOT_THIS.test(folded) || NOT_THIS.test(lower)) {
    return null;
  }
  if (
    !ru &&
    (!/(?<!\p{L})(deyapti|dedi|deb ayt\S*|sorayapti|soradi|iltimos qil\S*)(?!\p{L})/u.test(
      folded,
    ) ||
      !/(?<!\p{L})(kel|bor|olib ket|olib kel|kochir)(ing|inglar|sin|ishsin|aylik|ishimizni|ishni)?(?!\p{L})/u.test(
        folded,
      ))
  ) {
    return null;
  }
  const r = readEither(message, (text) =>
    parseWindow(text.replace(ORDER_REF, ' '), now),
  );
  return r.window && r.daySaid !== false
    ? { window: r.window, past: r.past, leg: null }
    : null;
}

const S = OrderLifecycleStatus;
const BEFORE_PICKUP: string[] = [S.PENDING, S.IN_TRANSIT];
const READY: string[] = [
  S.PACKAGED,
  S.PENDING_STORAGE,
  S.IN_STORAGE,
  S.READY_FOR_DELIVERY,
];

/**
 * Buyurtma HOZIR qaysi bosqichni kutyapti. Matn — sabab: karta chiqmaydi.
 * Chegaralar servislarniki bilan bir xil (`assignDriver`,
 * `assignDeliveryDriver`), aks holda karta bosilganda xato chiqardi.
 */
export function legOf(
  order: { status: string; fulfillmentMode: string },
  said: 'pickup' | 'delivery' | null,
): OrderLeg | { reason: string } {
  if (order.status === (S.COMPLETED as string)) {
    return { reason: 'buyurtma yopilgan' };
  }
  if (order.status === (S.CANCELLED as string)) {
    return { reason: 'buyurtma bekor qilingan' };
  }
  if (order.fulfillmentMode === (OrderFulfillmentMode.ON_SITE as string)) {
    return order.status === (S.PENDING as string)
      ? 'visit'
      : { reason: 'joyida yuvish allaqachon boshlangan' };
  }
  const now: 'pickup' | 'delivery' | null = BEFORE_PICKUP.includes(order.status)
    ? 'pickup'
    : READY.includes(order.status)
      ? 'delivery'
      : null;
  if (order.status === (S.OUT_FOR_DELIVERY as string)) {
    return { reason: 'haydovchi mijozga yo‘lda, endi o‘zgartirib bo‘lmaydi' };
  }
  if (said === 'pickup' && now !== 'pickup') {
    return { reason: 'buyum allaqachon olib kelingan' };
  }
  if (now === null || (said === 'delivery' && now === 'pickup')) {
    return {
      reason:
        'buyum hali tayyor emas, yetkazish qadoqlangandan keyin rejalashtiriladi',
    };
  }
  return now;
}
