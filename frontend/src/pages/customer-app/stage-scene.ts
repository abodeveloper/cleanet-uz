import { customerScene, isCustomerStageScene } from '@/components/illustrations';

type SceneOrder = { status: string; fulfillmentMode: string; itemKind?: string | null; stageScene?: string | null };

/** Ko'rpa/parda — yangi rasm gilam chizadi, ularda eski (buyum turiga mos) sahna qoladi. */
export const isNonCarpet = (o: SceneOrder) => o.itemKind === 'quilt' || o.itemKind === 'curtain';

/** Sahna bormi — sahna kartasini chizish yoki chizmaslik uchun (`StageScene` bilan bir qoida). */
export function hasStageScene(o: SceneOrder): boolean {
  return (!isNonCarpet(o) && isCustomerStageScene(o.stageScene)) || customerScene(o) != null;
}
