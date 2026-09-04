/** Sifat qo'ng'irog'i — buyurtma yakunlangan vaqt matni (o'qim / joyida). */
export function qualityCompletionLabelKey(
  fulfillmentMode?: 'workshop' | 'on_site' | null,
): 'followUps.quality.deliveredAt' | 'followUps.quality.completedAt' {
  return fulfillmentMode === 'on_site'
    ? 'followUps.quality.completedAt'
    : 'followUps.quality.deliveredAt';
}
