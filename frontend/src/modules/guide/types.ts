/** Yo'riqnoma bo'limi: kun tartibidagi ish yoki kutilmagan holat. */
export type GuideGroup = 'day' | 'trouble';

export interface GuideStep {
  /** `<root>.scenarios.<id>.<key>` */
  key: string;
  /**
   * Matndagi `{{nom}}` → shu TUGMA (yoki sahifa) ning o'z tarjima kaliti. Tugma nomi
   * yo'riqnomaga qo'lda yozilmaydi: nomi o'zgarsa, matn ham o'zi o'zgaradi
   * (eski `docs/manual` aynan shu tufayli eskirib qolgan edi).
   */
  names?: Record<string, string>;
  /** Shu qadam boshqa sahifada qilinsa — o'sha sahifa va uning nomi. */
  href?: string;
  hrefLabelKey?: string;
}

export interface GuideScenario<Id extends string = string> {
  id: Id;
  group: GuideGroup;
  steps: GuideStep[];
}
