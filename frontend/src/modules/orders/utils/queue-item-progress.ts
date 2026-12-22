/**
 * Sex navbatidagi buyurtma progressi — backend
 * `buildOrderItemStageProgress` bilan bir xil shakl.
 */
export type OrderItemStageProgress = {
  total: number;
  washing: number;
  washed: number;
  packaging: number;
  packaged: number;
  /** Yuvilgan, lekin quriyapti / qo'shimcha ishda. Yo'q — eski javob. */
  drying?: number;
  inWork?: number;
};

export type QueueLaborSide = 'wash' | 'pack';

/** Kartada chiziladigan tayyor ko‘rinish (matn UI’da). */
export type QueueOrderProgressView = {
  side: QueueLaborSide;
  total: number;
  /** Bosqichdan o‘tgan. */
  done: number;
  /** Hozir ishlanayotgan (`washing` / `packaging`). */
  active: number;
  /**
   * Yuvish: hali navbatda.
   * Qadoqlash: `ready + upstream` (eski «kutmoqda» jami).
   */
  waiting: number;
  /**
   * Qadoqlash: `washed` holatida — qadoqlashga tayyor.
   * Yuvishda 0.
   */
  ready: number;
  /**
   * Qadoqlash: hali yuvishdan o‘tmagan.
   * Yuvishda 0.
   */
  upstream: number;
  /** Qadoqlash: yuvilgan, quriyapti — hali tayyor emas. Yuvishda 0. */
  drying: number;
  /** Qadoqlash: qo'shimcha ish («Dazmol») kutyapti yoki ishda. Yuvishda 0. */
  inWork: number;
  /** 0..1 — tayyor qismi. */
  doneRatio: number;
  /** 0..1 — tayyor + jarayondagi. */
  progressedRatio: number;
};

/**
 * Yuvuvchi/qadoqlovchi kartasida qaysi progress ko'rsatilishi.
 * `laborRole` berilmasa — buyum holatidan taxmin qilinadi.
 */
export function resolveQueueLaborSide(
  itemStatus: string,
  laborRole?: 'washer' | 'packager',
): QueueLaborSide {
  if (laborRole === 'washer') return 'wash';
  if (laborRole === 'packager') return 'pack';
  if (itemStatus === 'queued' || itemStatus === 'washing') return 'wash';
  return 'pack';
}

/**
 * Kartada chiziladigan progress. Bitta buyumli buyurtmada `null`
 * («1/1» shovqin).
 *
 * Qadoqlovchida «kutmoqda» ikkiga bo‘linadi: qadoqlashga tayyor
 * (`washed`) va hali yuvilmagan — aks holda ikkalasi
 * bir xil «kutmoqda» bo‘lib qolardi.
 */
export function resolveQueueOrderProgressView(
  progress: OrderItemStageProgress | null | undefined,
  side: QueueLaborSide,
): QueueOrderProgressView | null {
  if (!progress || progress.total <= 1) return null;

  const total = progress.total;
  const packaging = progress.packaging ?? 0;
  const washed = progress.washed ?? 0;
  const packaged = progress.packaged ?? 0;

  if (side === 'wash') {
    const done = washed;
    const active = progress.washing ?? 0;
    const waiting = Math.max(0, total - done - active);
    return {
      side,
      total,
      done,
      active,
      waiting,
      ready: 0,
      upstream: 0,
      drying: 0,
      inWork: 0,
      doneRatio: done / total,
      progressedRatio: Math.min(1, (done + active) / total),
    };
  }

  // Qadoqlash: washed (kumulativ) − packaging − packaged = aniq `washed`.
  const done = packaged;
  const active = packaging;
  // Undan quriyotgan va dazmol kutayotgani ayriladi: ular tayyor emas.
  const drying = progress.drying ?? 0;
  const inWork = progress.inWork ?? 0;
  const ready = Math.max(0, washed - packaging - packaged - drying - inWork);
  const upstream = Math.max(0, total - washed);
  const waiting = ready + upstream + drying + inWork;

  return {
    side,
    total,
    done,
    active,
    waiting,
    ready,
    upstream,
    drying,
    inWork,
    doneRatio: done / total,
    progressedRatio: Math.min(1, (done + active) / total),
  };
}
