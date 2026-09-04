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
}

export interface OrderActions {
  editOrder: boolean;
  /** Shoshilinch bayrog'ini yoqish/o'chirish tugmasi ko'rinadimi. */
  markUrgent: boolean;
  cancel: boolean;
  addItems: boolean;
  customerDropOff: boolean;
  assignOnSiteWasher: boolean;
  assignPickupDriver: boolean;
  changePickupMode: boolean;
  assignDeliveryDriver: boolean;
  changeDeliveryMode: boolean;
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
  const allPackaged =
    items.length > 0 &&
    items.every((item) => PACKAGED_STATUSES.includes(item.itemStatus));

  // «Hali sexga chiqmagan» — haydovchi tayinlash/rejimni almashtirish oynasi.
  const beforeWorkshop =
    order.status === 'pending' ||
    (order.status === 'in_transit' && items.length === 0);

  const customerDropOff =
    roles.canManageFlow &&
    !isOnSite &&
    pickupMode === 'customer' &&
    order.status === 'pending' &&
    items.length === 0;

  const editOrder = roles.canEditDetails && order.status !== 'completed';

  const actions: OrderActions = {
    editOrder,
    // Yopilgan/bekor qilingan buyurtmada navbat degan narsa qolmaydi.
    markUrgent:
      Boolean(roles.canMarkUrgent) &&
      order.status !== 'completed' &&
      order.status !== 'cancelled',
    cancel:
      roles.canEditDetails &&
      order.status !== 'completed' &&
      order.status !== 'cancelled',
    // Mijoz o'zi olib kelayotgan bo'lsa buyumlar «qabul qilish» oqimida
    // yoziladi — bu yerda ikkinchi yo'l ochilmaydi.
    addItems: editOrder && !customerDropOff,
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
    customerCollect:
      roles.canManageFlow &&
      !isOnSite &&
      deliveryMode === 'customer' &&
      (order.status === 'packaged' || order.status === 'ready_for_delivery') &&
      allPackaged,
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

  return {
    edit: editable,
    remove: editable && itemCount > 1,
    manageWashers: editable && item.itemStatus === 'washing',
    managePackagers:
      !isOnSite && editable && item.itemStatus === 'packaging',
    rewash:
      editable &&
      roles.canManageFlow &&
      REWASHABLE_ITEM_STATUSES.includes(item.itemStatus),
  };
}
