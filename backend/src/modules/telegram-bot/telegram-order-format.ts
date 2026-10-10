import {
  ruleThreshold,
  type ServicePriceRule,
} from '../../common/utils/price-rules.util';
import {
  OrderDiscountType,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderType,
  ServiceUnitType,
  isTerminalItemStatus,
} from '../../common/enums';
import {
  computeItemLineTotal,
  computeOrderDiscountBreakdown,
  resolveItemUnitPrice,
  resolveOrderDiscountInputs,
} from '../../common/utils/order-pricing.util';
import { businessDateTimeLabel } from '../../common/utils/business-time.util';
import type { Order } from '../../entities/order.entity';
import type { OrderItem } from '../../entities/order-item.entity';
import {
  esc,
  iconBullet,
  iconLine,
  muted,
  sectionPad,
  title,
} from './telegram-copy';

/** Xodim / ichki bot — qisqa holat nomlari. */
export const ORDER_STATUS_LABEL: Record<string, string> = {
  [OrderLifecycleStatus.PENDING]: 'Olib kelish kutilmoqda',
  [OrderLifecycleStatus.IN_TRANSIT]: "Yo'lda",
  [OrderLifecycleStatus.QUEUED]: 'Yuvilishi kerak',
  [OrderLifecycleStatus.WASHING]: 'Yuvilmoqda',
  [OrderLifecycleStatus.WASHED]: 'Yuvildi',
  [OrderLifecycleStatus.PACKAGING]: 'Qadoqlanmoqda',
  [OrderLifecycleStatus.PACKAGED]: 'Qadoqlandi',
  [OrderLifecycleStatus.PENDING_INTAKE]: 'Qabul qilinishi kutilmoqda',
  [OrderLifecycleStatus.PENDING_STORAGE]: "Omborga qo'yilmoqda",
  [OrderLifecycleStatus.IN_STORAGE]: 'Omborda',
  [OrderLifecycleStatus.READY_FOR_DELIVERY]: 'Yetkazishga tayyor',
  [OrderLifecycleStatus.OUT_FOR_DELIVERY]: 'Yetkazilmoqda',
  [OrderLifecycleStatus.COMPLETED]: 'Yetkazildi',
  [OrderLifecycleStatus.CANCELLED]: 'Bekor qilingan',
};

export type CustomerStatusView = {
  emoji: string;
  /** Qisqa, mijoz tilida sarlavha. */
  title: string;
  /** Nima bo‘layotganini oddiy gap bilan. */
  hint: string;
};

/**
 * Platforma statusini mijoz tushunadigan tilga o‘giradi.
 * «Yo‘lda», «queued» kabi ichki atamalar mijozga chiqmaydi.
 */
export function customerFacingStatus(
  status: string,
  fulfillmentMode?: string | null,
): CustomerStatusView {
  const onSite = fulfillmentMode === OrderFulfillmentMode.ON_SITE;

  switch (status) {
    case OrderLifecycleStatus.PENDING:
      return onSite
        ? {
            emoji: '📅',
            title: 'Tashrif rejalashtirilgan',
            hint: 'Yuvuvchi kelishgan vaqtda manzilingizga boradi.',
          }
        : {
            emoji: '📝',
            title: 'Buyurtma qabul qilindi',
            hint: 'Tez orada buyurtmangizni olib ketishadi.',
          };
    case OrderLifecycleStatus.IN_TRANSIT:
      return {
        emoji: '🚚',
        title: 'Buyurtmangiz olinmoqda',
        hint: 'Haydovchi manzilingizga yo‘lda yoki buyurtmangizni olib ketmoqda.',
      };
    case OrderLifecycleStatus.PENDING_INTAKE:
      return {
        emoji: '🏭',
        title: 'Sexga yetib keldi',
        hint: 'Buyurtmangiz qabul qilinmoqda — tez orada ish boshlanadi.',
      };
    case OrderLifecycleStatus.QUEUED:
      return onSite
        ? {
            emoji: '⏳',
            title: 'Ish navbatida',
            hint: 'Yuvuvchi tez orada ishni boshlaydi.',
          }
        : {
            emoji: '⏳',
            title: 'Yuvish navbatida',
            hint: 'Buyurtmangiz navbatda — tez orada yuviladi.',
          };
    case OrderLifecycleStatus.WASHING:
      return {
        emoji: '💧',
        title: 'Hozir yuvilmoqda',
        hint: 'Buyurtmangiz sexda yuvilmoqda.',
      };
    case OrderLifecycleStatus.WASHED:
      return {
        emoji: '✨',
        title: 'Yuvildi',
        hint: 'Keyingi qadam — quritish va qadoqlash.',
      };
    case OrderLifecycleStatus.PACKAGING:
      return {
        emoji: '🎀',
        title: 'Qadoqlanmoqda',
        hint: 'Buyurtmangiz qadoqlanmoqda — tez orada tayyor bo‘ladi.',
      };
    case OrderLifecycleStatus.PACKAGED:
      return {
        emoji: '✅',
        title: 'Tayyor',
        hint: 'Yetkazish yoki olib ketish rejalashtiriladi.',
      };
    case OrderLifecycleStatus.PENDING_STORAGE:
      return {
        emoji: '📦',
        title: 'Saqlashga qo‘yilmoqda',
        hint: 'Buyurtmangiz vaqtincha saqlash joyiga joylashtirilmoqda.',
      };
    case OrderLifecycleStatus.IN_STORAGE:
      return {
        emoji: '🏢',
        title: 'Saqlashda',
        hint: 'Buyurtmangiz saqlanmoqda — so‘raganingizda yetkazamiz.',
      };
    case OrderLifecycleStatus.READY_FOR_DELIVERY:
      return {
        emoji: '📅',
        title: 'Yetkazish rejalashtirilgan',
        hint: 'Kelishilgan vaqtda buyurtmangizni sizga yetkazib beramiz.',
      };
    case OrderLifecycleStatus.OUT_FOR_DELIVERY:
      return {
        emoji: '🛵',
        title: 'Yetkazib berilmoqda',
        hint: 'Haydovchi buyurtmangizni sizga yetkazib bermoqda.',
      };
    case OrderLifecycleStatus.COMPLETED:
      return onSite
        ? {
            emoji: '🎉',
            title: 'Ish yakunlandi',
            hint: 'Rahmat! Xizmatimizdan foydalanganingiz uchun.',
          }
        : {
            emoji: '🎉',
            title: 'Topshirildi',
            hint: 'Buyurtmangiz sizga topshirildi. Rahmat!',
          };
    case OrderLifecycleStatus.CANCELLED:
      return {
        emoji: '🚫',
        title: 'Bekor qilingan',
        hint: 'Bu buyurtma bekor qilingan. Savol bo‘lsa, biz bilan bog‘laning.',
      };
    default:
      return {
        emoji: '📦',
        title: 'Buyurtma jarayonda',
        hint: 'Holat yangilanmoqda.',
      };
  }
}

export function formatSom(value: string | number | null | undefined): string {
  const n = Math.round(Number(value ?? 0) || 0);
  return `${formatMoneyAmount(n)} so‘m`;
}

function formatMoneyAmount(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Birlik narxi: «11 000 so‘m/m²». */
export function formatUnitRate(
  price: number,
  unitType?: string | null,
): string {
  const suffix =
    unitType === ServiceUnitType.SQ_METER
      ? 'so‘m/m²'
      : unitType === ServiceUnitType.KG
        ? 'so‘m/kg'
        : unitType === ServiceUnitType.PIECE
          ? 'so‘m/dona'
          : 'so‘m';
  return `${formatMoneyAmount(price)} ${suffix}`;
}

/** Xodimlar uchun qisqa holat (ichki bot). */
export function statusLabel(status: string): string {
  return ORDER_STATUS_LABEL[status] ?? status;
}

function formatMeasure(item: OrderItem): string {
  const unit = item.service?.unitType;
  if (unit === ServiceUnitType.SQ_METER) {
    const w = item.width != null ? Number(item.width) : null;
    const l = item.length != null ? Number(item.length) : null;
    const area = item.area != null ? Number(item.area) : null;
    if (w != null && l != null && Number.isFinite(w) && Number.isFinite(l)) {
      const areaPart =
        area != null && Number.isFinite(area) ? ` (${trimNum(area)} m²)` : '';
      return `${trimNum(w)}×${trimNum(l)} m${areaPart}`;
    }
    if (area != null && Number.isFinite(area)) return `${trimNum(area)} m²`;
    return 'o‘lcham kutilmoqda';
  }
  if (unit === ServiceUnitType.KG) {
    const kg = item.area != null ? Number(item.area) : null;
    if (kg != null && Number.isFinite(kg)) return `${trimNum(kg)} kg`;
    return 'vazn kutilmoqda';
  }
  if (unit === ServiceUnitType.PIECE) {
    return `${Math.max(1, item.quantity ?? 1)} dona`;
  }
  return '—';
}

function trimNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

function itemLineTotal(order: Order, item: OrderItem): number {
  if (!item.service) return 0;
  return computeItemLineTotal(
    item,
    item.service,
    order.servicePriceOverrides,
    item.serviceId,
    order.fulfillmentMode,
  );
}

/** Katalog yoki kelishilgan birlik narxi — o‘lcham bo‘lmasa ham. */
function itemUnitRate(order: Order, item: OrderItem): string | null {
  if (!item.service) return null;
  const price = resolveItemUnitPrice(
    item,
    item.service,
    order.servicePriceOverrides,
    item.serviceId,
    order.fulfillmentMode,
  );
  if (!Number.isFinite(price) || price <= 0) return null;
  return formatUnitRate(price, item.service.unitType);
}

function formatBusinessDate(
  d: Date | string | null | undefined,
): string | null {
  if (!d) return null;
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return null;
  // Server UTC bo‘lsa ham Tashkent (UTC+5) — bildirishnomalar bilan bir xil.
  return businessDateTimeLabel(dt);
}

/**
 * Yopilgan buyurtmada reja emas, HAQIQIY yetkazilgan vaqt.
 * Aks holda «Ertaga» deb o‘tib ketgan reja ko‘rinib qolardi.
 */
function appendScheduleLines(lines: string[], order: Order): void {
  const completed = order.status === OrderLifecycleStatus.COMPLETED;
  const deliveredAt = formatBusinessDate(order.deliveredAt);
  const deliveryAt = formatBusinessDate(order.deliveryScheduledAt);
  const promisedAt = formatBusinessDate(order.promisedAt);
  const visitAt = formatBusinessDate(order.onSiteScheduledAt);
  const onSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;

  if (completed && deliveredAt) {
    lines.push('', iconLine('📅', 'Yetkazilgan vaqt', deliveredAt));
    return;
  }
  // Yopilgan, lekin deliveredAt yo‘q — eskirgan reja «Ertaga» deb yolg‘on.
  if (completed) return;

  if (onSite && visitAt) {
    lines.push('', iconLine('📅', 'Tashrif vaqti', visitAt));
  } else if (deliveryAt) {
    lines.push('', iconLine('📅', 'Yetkazish vaqti', deliveryAt));
  } else if (promisedAt) {
    lines.push('', iconLine('📅', 'Va’da muddati', promisedAt));
  }
}

function agreedRules(order: Order): ServicePriceRule[] {
  // Qoida (shartli bo'lishi mumkin) — eski buyurtmada faqat amaldagi narx bor.
  return order.servicePriceRules ?? order.servicePriceOverrides ?? [];
}

function hasAgreedTerms(order: Order): boolean {
  const { percent, amount } = resolveOrderDiscountInputs(order);
  if (percent > 0 || amount > 0) return true;
  return agreedRules(order).length > 0;
}

const UNIT_SHORT: Record<string, string> = {
  [ServiceUnitType.SQ_METER]: 'm²',
  [ServiceUnitType.KG]: 'kg',
  [ServiceUnitType.PIECE]: 'dona',
};

/**
 * O‘lcham hali yo‘q, lekin yaratishda kelishilgan chegirma / narx bor.
 * Yakuniy summa 0 bo‘lsa ham shartlar yashirilmasin. Shartli narx
 * («50 m² dan») shartining o'zi bilan aytiladi — mijoz nimaga kelishganini
 * bilsin.
 */
function appendAgreedTerms(lines: string[], order: Order): void {
  lines.push(muted('Kelishilgan shartlar — yakuniy summa o‘lchovdan keyin:'));

  const { percent, amount } = resolveOrderDiscountInputs(order);
  if (percent > 0) {
    lines.push(iconLine('🏷', 'Chegirma', `${trimNum(percent)}%`));
  }
  if (amount > 0) {
    lines.push(iconLine('🏷', 'Chegirma', formatSom(amount)));
  }

  const serviceById = new Map(
    (order.items ?? [])
      .filter((item) => item.service)
      .map((item) => [item.serviceId, item.service]),
  );
  for (const rule of agreedRules(order)) {
    if (!rule.serviceId) continue;
    const agreed = Number(rule.unitPrice);
    if (!Number.isFinite(agreed) || agreed <= 0) continue;
    const service = serviceById.get(rule.serviceId);
    const name = service?.name ?? 'Kelishilgan narx';
    const threshold = ruleThreshold(rule);
    const condition =
      threshold > 0
        ? `, ${trimNum(threshold)} ${UNIT_SHORT[service?.unitType ?? ''] ?? ''} dan`.trimEnd()
        : '';
    lines.push(
      iconLine(
        '📌',
        `${name} (kelishilgan${condition})`,
        formatUnitRate(agreed, service?.unitType),
      ),
    );
  }
}

function appendBilling(lines: string[], order: Order): void {
  const subtotal = Number(order.subtotalAmount) || 0;
  const total = Number(order.totalAmount) || 0;
  const paid = Number(order.paidAmount) || 0;
  const waived = Number(order.waivedAmount) || 0;
  // Web bilan bir xil: qarz = jami − to‘langan − kechish.
  const remaining = Math.max(0, total - paid - waived);
  const { percent, amount } = resolveOrderDiscountInputs(order);
  const { percentDeduction, amountDeduction } = computeOrderDiscountBreakdown(
    subtotal,
    percent,
    amount,
  );

  // Bo‘limlar orasida ishonchli joy (Telegram `\n\n` ni yutadi).
  // Sarlavha teparoqda, hisob qatorlari pastroqda.
  lines.push('', sectionPad(), title('💳', 'Hisob'), '');

  // O‘lcham yo‘q → jami 0, lekin chegirma/narx kelishilgan bo‘lishi mumkin.
  if (subtotal < 0.5 && total < 0.5) {
    if (hasAgreedTerms(order)) {
      appendAgreedTerms(lines, order);
    } else {
      lines.push(
        muted(
          'Narx hali hisoblanmagan — buyumlar o‘lchanib, xizmat tanlangach chiqadi.',
        ),
      );
    }
    if (paid > 0.5) {
      lines.push(iconLine('✅', 'To‘langan (avans)', formatSom(paid)));
    }
    return;
  }

  if (subtotal > 0.5) {
    lines.push(iconLine('🧾', 'Xizmatlar jami', formatSom(subtotal)));
  }

  if (percentDeduction > 0.5) {
    const pctLabel =
      percent > 0 ? `Chegirma (${trimNum(percent)}%)` : 'Chegirma';
    lines.push(iconLine('🏷', pctLabel, `−${formatSom(percentDeduction)}`));
  } else if (percent > 0) {
    lines.push(iconLine('🏷', 'Chegirma', `${trimNum(percent)}%`));
  }
  if (amountDeduction > 0.5) {
    lines.push(iconLine('🏷', 'Chegirma', `−${formatSom(amountDeduction)}`));
  } else if (amount > 0) {
    lines.push(iconLine('🏷', 'Chegirma', formatSom(amount)));
  }
  // Fallback: maydonlar bo‘sh, lekin jami oraliqdan kichik.
  if (
    percentDeduction < 0.5 &&
    amountDeduction < 0.5 &&
    percent < 0.01 &&
    amount < 0.5 &&
    subtotal > 0.5 &&
    total + waived < subtotal - 0.5
  ) {
    const rawDiscount = Math.max(0, subtotal - total - waived);
    if (rawDiscount > 0.5) {
      lines.push(iconLine('🏷', 'Chegirma', `−${formatSom(rawDiscount)}`));
    }
  }

  if (waived > 0.5) {
    lines.push(iconLine('✋', 'Kechish', `−${formatSom(waived)}`));
  }

  lines.push(iconLine('💰', 'Yakuniy summa', formatSom(total)));
  lines.push(iconLine('✅', 'To‘langan', formatSom(paid)));

  if (remaining > 0.5) {
    lines.push(iconLine('⚠️', 'Qarz', formatSom(remaining)));
    const debtDue = formatBusinessDate(order.customer?.debtDueAt);
    if (debtDue) {
      lines.push(iconLine('📆', 'Qarz muddati', debtDue));
    }
    lines.push(
      '',
      sectionPad(),
      muted(
        'Iltimos, qarzingizni muddatidan kechiktirmay to‘lang — bu bizga ishonchingizni saqlashga yordam beradi.',
      ),
    );
  } else if (total > 0.5) {
    lines.push(iconBullet('✔️', 'To‘lov to‘liq qilingan'));
  }
}

/** Ro‘yxat qatori — mijoz tilida. */
export function formatOrderListLine(order: Order): string {
  const st = customerFacingStatus(order.status, order.fulfillmentMode);
  const total = Number(order.totalAmount) || 0;
  const money = total > 0.5 ? ` · ${formatSom(total)}` : '';
  return `#${order.orderNumber} · ${st.title}${money}`;
}

/** Inline tugma matni (64 belgi). */
export function formatCustomerOrderButton(order: Order): string {
  const st = customerFacingStatus(order.status, order.fulfillmentMode);
  return `#${order.orderNumber} · ${st.title}`.slice(0, 64);
}

/** Mijoz uchun to‘liq buyurtma kartasi. */
export function formatCustomerOrderDetail(order: Order): string {
  const items = [...(order.items ?? [])].sort((a, b) =>
    a.shortId.localeCompare(b.shortId),
  );
  const live = items.filter((i) => !isTerminalItemStatus(i.itemStatus));
  const st = customerFacingStatus(order.status, order.fulfillmentMode);

  const lines: string[] = [title('📦', `Buyurtma #${order.orderNumber}`)];

  // Tezkor/shoshilinch — raqamdan keyin, lekin yopishmasin.
  if (order.isUrgent || order.orderType === OrderType.EXPRESS) {
    lines.push('');
  }
  if (order.isUrgent) {
    lines.push(iconBullet('⚡', 'Shoshilinch — birinchi navbatda bajariladi'));
  }
  if (order.orderType === OrderType.EXPRESS) {
    lines.push(iconBullet('🚀', 'Tezkor xizmat'));
  }

  lines.push('', `${st.emoji} <b>${esc(st.title)}</b>`, muted(st.hint));

  appendScheduleLines(lines, order);

  // Progress sarlavhada — pastki qator Hisobga yopishib qolmasin.
  let itemsTitle = 'Buyumlar';
  if (live.length > 1) {
    const done = live.filter((i) =>
      [
        OrderLifecycleStatus.WASHED,
        OrderLifecycleStatus.PACKAGING,
        OrderLifecycleStatus.PACKAGED,
        OrderLifecycleStatus.READY_FOR_DELIVERY,
        OrderLifecycleStatus.OUT_FOR_DELIVERY,
        OrderLifecycleStatus.COMPLETED,
        OrderLifecycleStatus.IN_STORAGE,
        OrderLifecycleStatus.PENDING_STORAGE,
      ].includes(i.itemStatus),
    ).length;
    itemsTitle = `Buyumlar · ${done}/${live.length} yuvildi`;
  }

  // Sarlavha tepada, ro‘yxat pastroqda (Hisob bilan bir xil).
  lines.push('', sectionPad(), title('🧺', itemsTitle), '');

  if (items.length === 0) {
    lines.push(
      muted(
        'Hali ro‘yxatga kiritilmagan. Buyumlar olingach o‘lcham va narx shu yerda chiqadi.',
      ),
    );
  } else {
    for (const item of items) {
      const name = item.service?.name ?? 'Xizmat';
      const measure = formatMeasure(item);
      const terminal = isTerminalItemStatus(item.itemStatus);
      if (terminal) {
        const lost =
          item.itemStatus === OrderLifecycleStatus.CANCELLED
            ? 'Bekor'
            : 'Hisobga kirmaydi';
        lines.push(iconBullet('▫️', `${name} — ${measure} (${lost})`));
        continue;
      }
      const rate = itemUnitRate(order, item);
      const ratePart = rate ? ` · ${rate}` : '';
      const sum = itemLineTotal(order, item);
      // Ko‘paytma natijasi — `=` (narx × o‘lcham = summa).
      const sumPart = sum > 0.5 ? ` = ${formatSom(sum)}` : '';
      lines.push(iconBullet('🔹', `${name} — ${measure}${ratePart}${sumPart}`));
    }
  }

  appendBilling(lines, order);

  return lines.join('\n');
}
