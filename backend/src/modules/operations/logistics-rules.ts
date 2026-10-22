import {
  OrderFulfillmentMode,
  OrderIntakeReason,
  OrderLifecycleStatus,
  OrderLogisticsMode,
} from '../../common/enums';

/**
 * Logistika taxtasining qoidalari — sof funksiyalar.
 *
 * BOSQICH haydovchi vazifalari ro'yxati bilan AYNAN bir xil
 * (`OrderQueryService.applyDriverTasksPhaseFilter`): taxtada «Mashinada»
 * turgan buyurtma haydovchining o'z ekranida ham «Mashinada» bo'lishi
 * kerak. Ilgari taxta bosqichni faqat statusdan olardi — «Menda» va
 * «Mashinada» bitta «Tayinlangan» bo'lib qo'shilardi, sexga topshirilib
 * qabul kutayotgan va qaytarilgan buyurtma esa taxtadan yo'qolardi.
 * Filtr o'zgarsa SHU faylni ham yangila (guard: `logistics-rules.spec.ts`).
 */

export type PickupStep =
  | 'pool'
  | 'assigned'
  | 'en_route'
  | 'in_van'
  /** Sexga topshirdi — qabul tasdiqlanmagan, gilam hali haydovchida. */
  | 'handed_over';

export type DeliveryStep =
  | 'pool'
  /** «Menda» — sexdan hali olinmagan. */
  | 'assigned'
  /** «Mashinada» — sexdan olingan, yo'lga chiqmagan. */
  | 'in_van'
  | 'en_route'
  /** Qaytardi — sex tasdiqlashi kutilmoqda, gilam hali haydovchida. */
  | 'returning';

export type DriverTaskStep =
  | { phase: 'pickup'; step: PickupStep; driverId: string | null }
  | { phase: 'delivery'; step: DeliveryStep; driverId: string | null };

export type LogisticsOrderFacts = {
  status: OrderLifecycleStatus;
  fulfillmentMode: OrderFulfillmentMode;
  pickupMode: OrderLogisticsMode;
  deliveryMode: OrderLogisticsMode;
  driverId: string | null;
  deliveryDriverId: string | null;
  pickupInVanAt: Date | null;
  intakeReason: OrderIntakeReason | null;
  workshopReleasedAt: Date | null;
  returnHandedAt: Date | null;
  /** Buyumlardan birortasi hozir mijozga ketyaptimi (`out_for_delivery`). */
  hasItemOutForDelivery: boolean;
};

/**
 * Buyurtma haydovchi ishining qaysi qadamida — yoki umuman haydovchi
 * ishi emasmi (`null`). Mijoz o'zi olib keladigan / o'zi oladigan
 * buyurtma haydovchi navbatiga TUSHMAYDI.
 */
export function driverTaskStep(o: LogisticsOrderFacts): DriverTaskStep | null {
  if (o.fulfillmentMode !== OrderFulfillmentMode.WORKSHOP) return null;

  if (o.pickupMode === OrderLogisticsMode.DRIVER) {
    const driverId = o.driverId;
    if (o.status === OrderLifecycleStatus.PENDING) {
      return {
        phase: 'pickup',
        step: driverId ? 'assigned' : 'pool',
        driverId,
      };
    }
    if (o.status === OrderLifecycleStatus.IN_TRANSIT) {
      return {
        phase: 'pickup',
        step: o.pickupInVanAt ? 'in_van' : 'en_route',
        driverId,
      };
    }
    if (
      o.status === OrderLifecycleStatus.PENDING_INTAKE &&
      o.intakeReason === OrderIntakeReason.PICKUP &&
      driverId
    ) {
      return { phase: 'pickup', step: 'handed_over', driverId };
    }
  }

  if (o.deliveryMode === OrderLogisticsMode.DRIVER) {
    const driverId = o.deliveryDriverId;
    if (o.returnHandedAt && driverId) {
      return { phase: 'delivery', step: 'returning', driverId };
    }
    if (o.status === OrderLifecycleStatus.READY_FOR_DELIVERY) {
      if (!driverId) return { phase: 'delivery', step: 'pool', driverId };
      return {
        phase: 'delivery',
        step: o.workshopReleasedAt ? 'in_van' : 'assigned',
        driverId,
      };
    }
    if (
      o.status === OrderLifecycleStatus.OUT_FOR_DELIVERY &&
      o.hasItemOutForDelivery
    ) {
      return { phase: 'delivery', step: 'en_route', driverId };
    }
  }
  return null;
}

/**
 * Eski mijozlar (o'rnatilgan mobil ilova) uchun uch bosqichli shakl.
 * Yangi ekran `step` ni o'qiydi.
 */
export function legacyStage(
  t: DriverTaskStep,
): 'pool' | 'assigned' | 'en_route' {
  if (t.step === 'pool') return 'pool';
  if (t.step === 'assigned') return 'assigned';
  if (t.phase === 'delivery' && t.step === 'in_van') return 'assigned';
  return 'en_route';
}

/** Gilam JISMONAN haydovchida — qadam uning qo'lida, mashinada yoki yo'lda. */
export function isOnHand(t: DriverTaskStep): boolean {
  return t.step !== 'pool' && t.step !== 'assigned';
}

export type DriverPresence = 'working' | 'left' | 'off';
export type PresenceSource = 'attendance' | 'vehicle' | 'activity' | 'orders';

/**
 * Haydovchi BUGUN ishdami. Taxmin emas — faqat bazadagi fakt:
 *  1. qo'lida gilam bor (mashinada / yo'lda) — har doim ishda;
 *  2. davomatda kelgan, ketmagan — ishda; ketgan — «ketdi»;
 *  3. ochiq mashina navbati — ishda;
 *  4. bugun biror amal qilgan — ishda (davomatda belgilamagan bo'lsa ham).
 * Faqat tayinlangan buyurtma (ertangi olib kelish ham bo'lishi mumkin)
 * odamni «ishda» qilmaydi.
 */
export function driverPresence(input: {
  checkedInAt: Date | null;
  checkedOutAt: Date | null;
  vehicleOpen: boolean;
  activityToday: boolean;
  onHand: number;
}): { presence: DriverPresence; source: PresenceSource | null } {
  if (input.onHand > 0) return { presence: 'working', source: 'orders' };
  if (input.checkedInAt && input.checkedOutAt) {
    return { presence: 'left', source: 'attendance' };
  }
  if (input.checkedInAt) return { presence: 'working', source: 'attendance' };
  if (input.vehicleOpen) return { presence: 'working', source: 'vehicle' };
  if (input.activityToday) return { presence: 'working', source: 'activity' };
  return { presence: 'off', source: null };
}
