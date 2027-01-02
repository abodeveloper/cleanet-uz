import type { DriverFlowStep } from '@/modules/orders/utils/driver-now';
import type { GuideScenario } from './types';

/**
 * Haydovchi uchun «Qanday ishlaydi?» — HOLAT bo'yicha, ekran bo'yicha emas
 * (rahbar bilan kelishilgan, 2027-01-02). Sof ma'lumot, matnlar
 * `driverGuide.*` da, tugma nomlari tugmalarning o'z kalitidan.
 *
 * Shu ro'yxat AI bilimiga ham beriladi: `npm run gen:guide`.
 */
export type DriverGuideId =
  | 'start'
  | 'load'
  | 'pickup'
  | 'deliver'
  | 'back'
  | 'end'
  | 'cash'
  | 'notHome'
  | 'waive'
  | 'cantGo'
  | 'pause'
  | 'broken';

const A = 'tasks.actions';
const D = 'dispatch';
const TRIP = 'tasks.driver.trip';

export const DRIVER_GUIDE: GuideScenario<DriverGuideId>[] = [
  {
    id: 'start',
    group: 'day',
    steps: [
      { key: 'step1', names: { page: 'nav.driverNow', start: `${D}.duty.start` } },
      { key: 'step2', names: { skip: `${D}.duty.skipStart` } },
      { key: 'step3', names: { take: 'vehicles.mine.take', request: 'vehicles.mine.requestBtn' } },
    ],
  },
  {
    id: 'load',
    group: 'day',
    steps: [
      { key: 'step1' },
      { key: 'step2', names: { received: `${A}.claimWorkshopRelease`, receive: `${A}.claimWorkshopReady` } },
      { key: 'step3', names: { notYet: `${A}.rejectStaffDispatch` } },
      { key: 'step4', names: { full: 'tasks.driver.nowScreen.vanFullBtn' } },
    ],
  },
  {
    id: 'pickup',
    group: 'day',
    steps: [
      { key: 'step1', names: { go: `${A}.markEnRoutePickup`, arrived: `${A}.markArrived` } },
      { key: 'step2', names: { add: 'tasks.pickup.addService' } },
      { key: 'step3' },
      { key: 'step4', names: { review: 'tasks.pickup.reviewAction', printer: 'itemLabels.printerFailed' } },
      { key: 'step5', names: { loaded: `${A}.loadPickupInVan` } },
    ],
  },
  {
    id: 'deliver',
    group: 'day',
    steps: [
      { key: 'step1', names: { go: `${A}.markEnRouteDelivery`, arrived: `${A}.markArrived` } },
      { key: 'step2', names: { pay: `${A}.collectPayment` } },
      { key: 'step3' },
      { key: 'step4' },
      { key: 'step5', names: { confirm: `${A}.confirmDelivery` } },
    ],
  },
  {
    id: 'back',
    group: 'day',
    steps: [
      { key: 'step1', names: { handover: `${TRIP}.handoverAll` } },
      { key: 'step2' },
      { key: 'step3', names: { undo: `${A}.undoCompletePickup` } },
    ],
  },
  {
    id: 'end',
    group: 'day',
    steps: [
      { key: 'step1', names: { last: `${D}.duty.lastOrders` } },
      {
        key: 'step2',
        names: { page: 'nav.myCash' },
        href: '/my-cash',
        hrefLabelKey: 'nav.myCash',
      },
      { key: 'step3', names: { end: `${D}.duty.end` } },
    ],
  },
  {
    // `/my-cash` da ham shu: joyida yuvuvchiga faqat bittasi (`MyCashGuideButton`).
    id: 'cash',
    group: 'day',
    steps: [
      {
        key: 'step1',
        names: { page: 'nav.myCash', handed: 'driverCash.claim.button' },
        href: '/my-cash',
        hrefLabelKey: 'nav.myCash',
      },
      { key: 'step2', names: { wrong: 'driverCash.short.dispute' } },
      { key: 'step3' },
    ],
  },
  {
    id: 'notHome',
    group: 'trouble',
    steps: [
      { key: 'step1' },
      { key: 'step2', names: { failed: `${D}.visitFailed.action` } },
      { key: 'step3', names: { toWorkshop: 'tasks.driver.returnSubmit' } },
    ],
  },
  {
    id: 'waive',
    group: 'trouble',
    steps: [
      { key: 'step1', names: { amount: 'payment.leftover.waiveAmountLabel' } },
      { key: 'step2' },
      { key: 'step3' },
    ],
  },
  {
    id: 'cantGo',
    group: 'trouble',
    steps: [
      { key: 'step1', names: { giveBack: `${D}.return.action` } },
      { key: 'step2', names: { otherTime: `${D}.returnReason.customer_time` } },
      { key: 'step3', names: { request: `${D}.return.actionRequest` } },
      { key: 'step4', names: { transfer: `${D}.transfer.action` } },
    ],
  },
  {
    id: 'pause',
    group: 'trouble',
    steps: [
      { key: 'step1', names: { pause: `${TRIP}.pause` } },
      { key: 'step2', names: { extend: `${TRIP}.extend` } },
      { key: 'step3', names: { resume: `${TRIP}.resume` } },
    ],
  },
  {
    id: 'broken',
    group: 'trouble',
    steps: [
      { key: 'step1', names: { broken: `${D}.breakdown.button` } },
      {
        key: 'step2',
        names: { self: `${D}.breakdown.choice.self.title`, stuck: `${D}.breakdown.choice.stuck.title` },
      },
      { key: 'step3', names: { unsafe: `${D}.breakdown.choice.unsafe.title` } },
      { key: 'step4' },
      { key: 'step5', names: { fixed: `${D}.breakdown.fixed` } },
    ],
  },
];

/**
 * Haydovchi HOZIR qaysi holatda — o'sha yo'riqnoma tepada va ochiq turadi.
 * Ma'lumot hali kelmagan bo'lsa `null`: taxmin qilinmaydi, ro'yxat yopiq.
 */
export function currentDriverGuide(state: {
  broken: boolean;
  paused: boolean;
  step: DriverFlowStep | null;
  /** Yo'ldagi mijoz yoki reysdagi birinchisi. */
  leg: 'pickup' | 'delivery' | null;
}): DriverGuideId | null {
  if (state.broken) return 'broken';
  if (state.paused) return 'pause';
  switch (state.step) {
    case 'off':
      return 'start';
    case 'load':
      return 'load';
    case 'route':
    case 'road':
      return state.leg === 'pickup' ? 'pickup' : state.leg === 'delivery' ? 'deliver' : null;
    case 'return':
      return 'back';
    case 'done':
      return 'end';
    default:
      return null;
  }
}
