/**
 * Kabinet bosqich rasmining kalitlari. Qaysi biri — SERVER hal qiladi
 * (`customerStageScene`, backend `customer-app-view.ts`): olib ketish turi
 * va gilam mashinaga olingani faqat unda bor. Ro'yxat ikki tomonda bir xil
 * (guard: `customer-stage-scene.spec.ts`).
 */
export const CUSTOMER_STAGE_SCENES = [
  'pickupWait',
  'dropOffWait',
  'driverComing',
  'pickedUp',
  'washing',
  'ready',
  'delivering',
  'delivered',
  'visitWait',
  'washerComing',
  'onSiteWorking',
  'onSiteDone',
] as const;

export type CustomerStageSceneKey = (typeof CUSTOMER_STAGE_SCENES)[number];

export function isCustomerStageScene(v: unknown): v is CustomerStageSceneKey {
  return typeof v === 'string' && (CUSTOMER_STAGE_SCENES as readonly string[]).includes(v);
}
