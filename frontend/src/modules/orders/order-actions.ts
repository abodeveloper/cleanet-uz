/**
 * Buyurtma ustidagi amallar QACHON mumkinligi — yagona manba.
 *
 * Bu shartlar ilgari web sahifasida qo'lda yozilgan edi, mobil esa o'zicha
 * («yopilmagan bo'lsa ko'rsat») hisoblardi. Natijada mobil yuvilmagan
 * buyurtmaga «yopish», qadoqlanmaganiga «yetkazuvchi tayinlash» taklif
 * qilaverardi va xodim serverdan xato olardi. Endi ikkala platforma shu
 * funksiyani chaqiradi.
 *
 * Sof mantiq: komponent ham, hook ham yo'q — shuning uchun mobil ham
 * o'zgarishsiz ishlatadi.
 */

import { liveItems } from '@/modules/orders/utils/terminal-item';

/** Buyum qadoqlangan (yoki undan keyingi) bosqichda. */
const PACKAGED_STATUSES = [
  'packaged',
  'pending_storage',
  'in_storage',
  'ready_for_delivery',
  'out_for_delivery',
  'completed',
];

export interface OrderActionInput {
  status: string;
  fulfillmentMode?: string | null;
  pickupMode?: string | null;
  deliveryMode?: string | null;
  items?: { itemStatus: string }[];
  payments?: { status: string }[];
}

export interface OrderActionRoles {
  /** Buyurtma tafsilotini tahrirlash huquqi (`canEditOrderDetails`). */
  canEditDetails: boolean;
  /** Operatsion oqim: haydovchi/yuvuvchi tayinlash, bo'lish (admin/operator). */
  canManageFlow: boolean;
  /** Buyurtmani to'lov bilan yopish (`canCloseOrder`). */
  canClose: boolean;
  /** Buyurtmani o'chirish huquqi (`canDeleteOrder`) — ixtiyoriy. */
  canDelete?: boolean;
  /**
   * Shoshilinchga olish huquqi — korxona sozlamasidan
   * (`canDoAction(role, 'order_mark_urgent', ...)`). Tahrir huquqidan
   * ALOHIDA: korxona uni kassirga ham berishi mumkin, tahrirni esa yo'q.
   */
  canMarkUrgent?: boolean;
  /** Buyumni buyurtmadan chiqarish (bekor / yo'qolgan) — sozlanadigan amal. */
  canRemoveItem?: boolean;
  /**
   * Yo'qotish ishini yuritish (`loss_resolve`). «Topildi» aynan shu
   * huquq ostida: buyumni CHIQARISH emas, oqimga QAYTARISH.
   */
  canResolveLoss?: boolean;
}

export interface OrderActions {
  editOrder: boolean;
  /** Shoshilinch bayrog'ini yoqish/o'chirish tugmasi ko'rinadimi. */
  markUrgent: boolean;
  /** Buyum menyusida «bekor qilish / yo'qolgan» bandlari ko'rinadimi. */
  removeItem: boolean;
  /** Yo'qolgan buyum menyusidagi «Topildi» ko'rinadimi. */
  markItemFound: boolean;
  cancel: boolean;
  addItems: boolean;
  customerDropOff: boolean;
  assignOnSiteWasher: boolean;
  assignPickupDriver: boolean;
  changePickupMode: boolean;
  assignDeliveryDriver: boolean;
  changeDeliveryMode: boolean;
  /** Mijoz o‘zi olib ketish — buyurtma sahifasida yo‘q; faqat Tayyor buyurtmalar. */
  customerCollect: boolean;
  split: boolean;
  closeOrder: boolean;
  /** Kassada tasdiq kutayotgan to'lov bor — yopish taqiqlanadi. */
  hasPendingPayments: boolean;
  /** Barcha buyumlar qadoqlangan — yetkazish bosqichi ochiladi. */
  allPackaged: boolean;
  /** Omborga qo'yish — mijoz hozir ololmasa. */
  storeInWarehouse: boolean;
  /** Joyida yuvishda qayta yuvish so'rovi. */
  onSiteRewash: boolean;
  /** O'chirish — server faqat to'lovsiz «kutilmoqda» buyurtmani o'chiradi. */
  deleteOrder: boolean;
  /** Umuman biror amal bormi — «boshqa amallar» tugmasi shu bo'yicha. */
  any: boolean;
}

export function resolveOrderActions(
  order: OrderActionInput & { paidAmount?: string | number | null },
  roles: OrderActionRoles,
): OrderActions {
  const items = order.items ?? [];
  const isOnSite = (order.fulfillmentMode ?? 'workshop') === 'on_site';
  const pickupMode = order.pickupMode ?? 'driver';
  const deliveryMode = order.deliveryMode ?? 'driver';

  const hasPendingPayments = (order.payments ?? []).some(
    (payment) => payment.status === 'pending',
  );
  // Bo'sh massivda every() true — yetkazishni buyumsiz buyurtmada ochib
  // yubormaslik uchun avval buyum borligini tekshiramiz.
  //
  // Sanoq TIRIK buyumlar bo'yicha: chiqib ketgan buyum (bekor qilingan /
  // yo'qolgan) qadoqlanmaydi va yetkazilmaydi. Ilgari u ham sanalar va
  // bitta bekor qilingan buyum «Yetkazishni rejalashtirish» ni butunlay
  // to'sib qo'yardi — server ham xuddi shu qoida bilan rad etardi.
  const livePackagedItems = liveItems(items);
  const allPackaged =
    livePackagedItems.length > 0 &&
    livePackagedItems.every((item) =>
      PACKAGED_STATUSES.includes(item.itemStatus),
    );

  // «Hali sexga chiqmagan» — haydovchi tayinlash/rejimni almashtirish oynasi.
  const beforeWorkshop =
    order.status === 'pending' ||
    (order.status === 'in_transit' && items.length === 0);

  const customerDropOff = false;

  const editOrder = roles.canEditDetails && order.status !== 'completed';

  const actions: OrderActions = {
    editOrder,
    // Yopilgan/bekor qilingan buyurtmada navbat degan narsa qolmaydi.
    // Joyida yuvishda shoshilinch umuman YO'Q — navbat emas, tashrif
    // jadvali (server ham rad etadi). Qoida shu yerda, ekranda emas:
    // aks holda mobil uni bilmasdi.
    markUrgent:
      Boolean(roles.canMarkUrgent) &&
      !isOnSite &&
      order.status !== 'completed' &&
      order.status !== 'cancelled',
    cancel:
      roles.canEditDetails &&
      order.status !== 'completed' &&
      order.status !== 'cancelled',
    // Server `ORDER_ITEM_REMOVE` amalini talab qiladi (default: faqat
    // rahbar). Bu yerda ham tekshiramiz — aks holda operator ishlamaydigan
    // tugmani bosib, 403 olardi.
    removeItem:
      Boolean(roles.canRemoveItem) &&
      order.status !== 'completed' &&
      order.status !== 'cancelled',
    // Server `LOSS_RESOLVE` ni talab qiladi. Chiqarish huquqidan ALOHIDA:
    // buyumni izlayotgan odamda «bu qatorni o'chirish» huquqi bo'lmasligi
    // mumkin, topilganini esa aynan u qayd etadi. Yopilgan buyurtmada ham
    // mumkin — gilam topilishi mumkin; ogohlantirish dialogda.
    markItemFound: Boolean(roles.canResolveLoss),
    // Mijoz o‘zi olib keladigan buyurtma — faqat /intake da qabul qilinadi.
    addItems: editOrder && !(pickupMode === 'customer' && order.status === 'pending'),
    customerDropOff,
    assignOnSiteWasher: roles.canManageFlow && isOnSite && beforeWorkshop,
    assignPickupDriver:
      roles.canManageFlow && !isOnSite && pickupMode === 'driver' && beforeWorkshop,
    changePickupMode: roles.canManageFlow && !isOnSite && beforeWorkshop,
    assignDeliveryDriver:
      roles.canManageFlow &&
      !isOnSite &&
      deliveryMode === 'driver' &&
      allPackaged &&
      order.status !== 'completed' &&
      order.status !== 'cancelled',
    changeDeliveryMode:
      roles.canManageFlow &&
      !isOnSite &&
      order.status !== 'completed' &&
      order.status !== 'cancelled' &&
      order.status !== 'out_for_delivery',
    // Mijoz o‘zi olib ketish — faqat «Tayyor buyurtmalar»da sex berishi +
    // to‘lov bilan. Buyurtma sahifasida oddiy tasdiq yo‘q (pulsiz yopilmasin).
    customerCollect: false,
    split: roles.canManageFlow && items.length > 1 && order.status !== 'completed' && order.status !== 'cancelled',
    // Yopish — yetkazishga chiqqanda va kassada osilgan to'lov bo'lmasa.
    closeOrder:
      roles.canClose &&
      order.status === 'out_for_delivery' &&
      !hasPendingPayments,
    storeInWarehouse: roles.canManageFlow && order.status === 'packaged',
    onSiteRewash:
      roles.canManageFlow && isOnSite && order.status === 'completed',
    deleteOrder:
      Boolean(roles.canDelete) &&
      order.status === 'pending' &&
      Number(order.paidAmount ?? 0) === 0,
    hasPendingPayments,
    allPackaged,
    any: false,
  };

  /*
   * «Boshqa amallar» tugmasi bo'sh varaq ochmasin: yopilgan buyurtmada
   * hamma amal taqiqlangan bo'lishi mumkin.
   */
  actions.any =
    actions.markUrgent ||
    actions.editOrder ||
    actions.cancel ||
    actions.addItems ||
    actions.customerDropOff ||
    actions.assignOnSiteWasher ||
    actions.assignPickupDriver ||
    actions.changePickupMode ||
    actions.assignDeliveryDriver ||
    actions.changeDeliveryMode ||
    actions.customerCollect ||
    actions.split ||
    actions.storeInWarehouse ||
    actions.onSiteRewash ||
    actions.deleteOrder;

  return actions;
}

/** Buyum ustidagi amallar — jadval qatoridagi tugmalar shu bo'yicha. */
export interface OrderItemActions {
  /** O'lcham / birlik narxini tuzatish. Nuqson va javon alohida. */
  edit: boolean;
  /** Nuqson rasmi/izohi — olib kelishdan qadoqlashgacha. */
  defect: boolean;
  /**
   * Javon raqami — faqat qadoqlashdan boshlab.
   * Qabul/yuvishda chiqmasin (erta yozuv chalkashtiradi).
   */
  rack: boolean;
  /** O'chirish — oxirgi buyumni o'chirib bo'lmaydi (backend ham rad etadi). */
  remove: boolean;
  /** Yuvuvchilar jamoasi — faqat yuvish bosqichida. */
  manageWashers: boolean;
  /** Qadoqlovchilar jamoasi — faqat qadoqlash bosqichida. */
  managePackagers: boolean;
  /** Qayta yuvishga qaytarish — yuvib bo'lingandan yetkazishgacha. */
  rewash: boolean;
}

/** Qayta yuvish mantiqiy bo'lgan bosqichlar. */
const REWASHABLE_ITEM_STATUSES = ['washed', 'packaging', 'packaged'];

/**
 * Javon — qadoqlashda kiritiladi, keyin tuzatiladi.
 * `physical-locations` dagi RACK_RELEVANT + `packaging` (yozish payti).
 */
const RACK_EDITABLE_ITEM_STATUSES = [
  'packaging',
  'packaged',
  'pending_storage',
  'in_storage',
  'ready_for_delivery',
  'out_for_delivery',
];

/** Oqimdan chiqqan — o'lcham/nuqson tahriri ma'nosiz. */
const ITEM_CORRECTION_BLOCKED = new Set(['completed', 'cancelled', 'lost']);

export function resolveOrderItemActions(
  order: OrderActionInput,
  item: { itemStatus: string },
  roles: Pick<OrderActionRoles, 'canEditDetails' | 'canManageFlow'>,
): OrderItemActions {
  // Backend: «Yopilgan buyurtmani tahrirlab bo'lmaydi» — barcha buyum
  // amallari shu shartdan boshlanadi.
  const editable = roles.canEditDetails && order.status !== 'completed';
  const itemCount = (order.items ?? []).length;
  const isOnSite = (order.fulfillmentMode ?? 'workshop') === 'on_site';
  const status = item.itemStatus;
  const canCorrectFields =
    editable && !ITEM_CORRECTION_BLOCKED.has(status);

  return {
    edit: canCorrectFields,
    defect: canCorrectFields,
    rack:
      canCorrectFields &&
      !isOnSite &&
      RACK_EDITABLE_ITEM_STATUSES.includes(status),
    remove: editable && itemCount > 1 && status !== 'cancelled',
    manageWashers: editable && status === 'washing',
    managePackagers: !isOnSite && editable && status === 'packaging',
    rewash:
      editable &&
      roles.canManageFlow &&
      REWASHABLE_ITEM_STATUSES.includes(status),
  };
}
