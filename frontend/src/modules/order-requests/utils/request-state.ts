import type { OrderRequest } from '../types/order-request.types';

/**
 * Murojaat HOZIR qayerda turibdi — o'ng ustun tepasidagi BITTA jumla
 * (2026-11-20, rahbar: «qayerda turibdi, nima qanaqa — javob olib
 * bo'lmaydi»). Qaror shu sof funksiyada, ekran faqat matnni chizadi.
 *
 * `late` — faqat kechikish (qayta qo'ng'iroq vaqti o'tgan yoki javob
 * muddati oshgan): rang faqat shu holatda.
 */
export type RequestStateKey =
  | 'callbackOverdue'
  | 'callbackLater'
  | 'aiStopped'
  | 'aiHandedOff'
  | 'waiting'
  | 'callUnrecorded'
  | 'missedCall'
  | 'aiTalking'
  | 'working';

export type RequestState = {
  key: RequestStateKey;
  /** Hisob boshlangan payt (qancha vaqtdan beri / qachon). */
  since: string;
  late: boolean;
};

export function requestState(
  r: Pick<
    OrderRequest,
    'status' | 'callbackAt' | 'stage' | 'createdAt' | 'firstContactAt' | 'instagram'
  > &
    Partial<Pick<OrderRequest, 'aiHandoffAt' | 'aiHandoffReason'>> & { source?: string },
  opts: {
    now: number;
    /** Ro'yxatdagi «javob kutmoqda» payti (server `waitingSince`). */
    waitingSince?: string | null;
    /** Javob muddati, daqiqa (`lead_response_minutes`); 0 — sozlanmagan. */
    slaMinutes?: number;
  },
): RequestState | null {
  if (r.status !== 'pending') return null;
  const { now } = opts;
  // Bot (Telegram) suhbatida ham — ilgari belgi faqat Instagram'da o'qilardi.
  const handoff = r.aiHandoffAt ?? r.instagram?.aiHandoffAt ?? null;
  const reason = r.aiHandoffReason ?? r.instagram?.aiHandoffReason ?? null;
  const waiting =
    opts.waitingSince ?? (r.firstContactAt ? null : r.stage === 'ai' ? null : r.createdAt);
  if (waiting) {
    const minutes = (now - new Date(waiting).getTime()) / 60_000;
    const late = (opts.slaMinutes ?? 0) > 0 && minutes >= (opts.slaMinutes ?? 0);
    if (handoff && (reason === 'limit' || reason === 'failed')) {
      return { key: 'aiStopped', since: waiting, late };
    }
    if (handoff) return { key: 'aiHandedOff', since: waiting, late };
    // Qo'ng'iroqda «mijoz javob kutmoqda» deyilmaydi (2026-11-21, rahbar
    // ko'rsatgan): gaplashilgan, natija yozilmagan yoki javob berilmagan.
    // Birinchi suhbatdan keyin esa u chatda yozgan — oddiy kutish.
    if (r.source === 'call' && !r.firstContactAt) return { key: 'callUnrecorded', since: waiting, late };
    if (r.source === 'missed_call' && !r.firstContactAt) return { key: 'missedCall', since: waiting, late };
    return { key: 'waiting', since: waiting, late };
  }
  // «Keyinroq» — faqat mijoz hozir javob kutmayotgan bo'lsa (2026-11-21):
  // qo'ng'iroq kelishilgandan keyin mijoz chatda o'zi yozsa, birinchi gap —
  // «javob kutmoqda», qayta qo'ng'iroq vaqti «Qachon» qatorida qoladi.
  if (r.callbackAt) {
    const due = new Date(r.callbackAt).getTime();
    return due <= now
      ? { key: 'callbackOverdue', since: r.callbackAt, late: true }
      : { key: 'callbackLater', since: r.callbackAt, late: false };
  }
  if (r.stage === 'ai') return { key: 'aiTalking', since: r.createdAt, late: false };
  return { key: 'working', since: r.firstContactAt ?? r.createdAt, late: false };
}
