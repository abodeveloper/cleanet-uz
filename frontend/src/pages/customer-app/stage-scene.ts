import { customerScene, isCustomerStageScene, type CustomerStageItem } from '@/components/illustrations';

type SceneOrder = { status: string; fulfillmentMode: string; itemKind?: string | null; stageScene?: string | null };

/** Rasmdagi buyum — ko'rpa yoki parda buyurtmasiga gilam chizilmasin; noma'lum — gilam. */
export const stageItemOf = (o: SceneOrder): CustomerStageItem =>
  o.itemKind === 'quilt' || o.itemKind === 'curtain' ? o.itemKind : 'carpet';

/** Sahna bormi — sahna kartasini chizish yoki chizmaslik uchun (`StageScene` bilan bir qoida). */
export function hasStageScene(o: SceneOrder): boolean {
  return isCustomerStageScene(o.stageScene) || customerScene(o) != null;
}
