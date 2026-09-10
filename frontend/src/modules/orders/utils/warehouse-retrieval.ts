/**
 * OMBORDAN OLIB BERISH — AMALDAGI SANA.
 *
 * Ombor kartasida ikkita sana uchrashadi va ular teng emas:
 *
 * - `expectedRetrievalAt` — omborga qo'yishda kiritilgan TAXMIN («mijoz
 *   bir hafta ichida oladi»);
 * - `deliveryScheduledAt` — mijoz bilan KELISHILGAN aniq vaqt.
 *
 * Reja paydo bo'lganda taxmin o'chirilmaydi (u kiritilgan qaror, tarixda
 * qolishi kerak), shuning uchun kartada ikkita bir-biriga zid sana turib
 * qolardi: «12-sentabrda olinadi» yozuvi yonida haydovchi 10-sentabrga
 * rejalashtirilgan bo'lardi. Ombor xodimi qaysi biriga ishonishini
 * bilmasdi, muddat filtri va tartib esa eskirgan taxminga qarardi.
 *
 * Qaror BITTA joyda: reja bo'lsa — reja, aks holda taxmin. Backendda shu
 * qoidaning SQL aksi bor (`effectiveRetrievalSql`) — filtr, sonlar va
 * ro'yxat tartibi u bilan ishlaydi.
 */
export type RetrievalDateSource = 'scheduled' | 'expected';

export interface RetrievalDateSourceInput {
  /** Mijoz bilan kelishilgan yetkazish vaqti. */
  deliveryScheduledAt?: string | null;
  /** Omborga qo'yishda kiritilgan taxminiy olib berish vaqti. */
  expectedRetrievalAt?: string | null;
}

export interface ResolvedRetrievalDate {
  at: string;
  source: RetrievalDateSource;
  /**
   * Reja taxminni almashtirgan bo'lsa — eski taxmin. Karta uni SO'NIK iz
   * bo'lib ko'rsatadi (jismoniy joylar ro'yxatidagidek): sana o'zgargani
   * ko'rinib tursin, lekin amaldagi sana bilan teng huquqda turmasin.
   */
  supersededEstimate: string | null;
}

/** Reja bo'lsa reja, aks holda taxmin. Ikkalasi bo'sh bo'lsa — sana yo'q. */
export function resolveRetrievalDate(
  order: RetrievalDateSourceInput,
): ResolvedRetrievalDate | null {
  const scheduled = order.deliveryScheduledAt ?? null;
  const expected = order.expectedRetrievalAt ?? null;

  if (scheduled) {
    return {
      at: scheduled,
      source: 'scheduled',
      // Bir xil vaqtni ikki marta ko'rsatish ma'lumot bermaydi.
      supersededEstimate:
        expected && !isSameInstant(expected, scheduled) ? expected : null,
    };
  }

  if (expected) {
    return { at: expected, source: 'expected', supersededEstimate: null };
  }

  return null;
}

function isSameInstant(a: string, b: string) {
  const left = new Date(a).getTime();
  const right = new Date(b).getTime();
  if (Number.isNaN(left) || Number.isNaN(right)) return a === b;
  return left === right;
}
