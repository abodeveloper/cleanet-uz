/** Yo'riqnoma bo'limi: kun tartibidagi ish yoki kutilmagan holat. */
export type GuideGroup = 'day' | 'trouble';

/**
 * Holat (yoki bitta qadam) kimga tegishli: tsex xodimi faqat O'Z ishini va
 * ruxsati bor sahifani ko'radi. Yozilmagan bo'lsa — hammaga.
 */
export type GuideNeed = 'wash' | 'pack' | 'work' | 'intake' | 'dispatch';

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
  needs?: GuideNeed[];
}

export interface GuideScenario<Id extends string = string> {
  id: Id;
  group: GuideGroup;
  steps: GuideStep[];
  needs?: GuideNeed[];
}

/**
 * Odam ocha olmaydigan sahifaga olib boradigan holat unga ko'rsatilmaydi: menejerga
 * «Topilmagan buyumlar» faqat rahbar huquq bergan korxonada ochiladi, aks holda
 * yo'riqnomadagi tugma uni bosh sahifaga qaytarardi.
 */
export function guideForRoutes<S extends GuideScenario>(scenarios: S[], canOpen: (path: string) => boolean): S[] {
  return scenarios.filter((s) => s.steps.every((step) => !step.href || canOpen(step.href.split('?')[0])));
}
