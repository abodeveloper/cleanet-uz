/**
 * Yuz orqali kirish QARORLARI — chegaralar va hukm bitta joyda.
 *
 * Sof funksiyalar: model natijasi (raqamlar) kiradi, «o'tdi / sabab» chiqadi.
 * Shuning uchun har bir shox modelsiz test qilinadi (`face-rules.spec.ts`).
 */
import { cosine } from './face-geometry';

/**
 * SFace kosinus chegarasi. OpenCV tavsiyasi 0.363 — biroz qat'iyroq olindi:
 * bu yerda xato «begona odam kirdi» degani, rad etish esa faqat qayta urinish.
 */
export const FACE_MATCH_THRESHOLD = 0.4;
/** To'g'ri kadrning tiriklik bahosi (ikki MiniFASNet o'rtachasi, 1-sinf). */
export const FACE_LIVENESS_MIN = 0.7;
/** Shu kadrdan kichik yuz ishonchli solishtirilmaydi (piksel, kenglik). */
export const FACE_MIN_SIZE_PX = 80;
/** To'g'ri qaragan deb hisoblanadigan bosh burilishi (|yaw|). */
export const FACE_FRONT_MAX_YAW = 0.12;
/** Buyruq bajarilgan deb hisoblanadigan burilish (|yaw|). */
export const FACE_TURN_MIN_YAW = 0.22;
/** Ikki kadr bitta odamniki ekani (kadr almashtirib yuborilmasin). */
export const FACE_SAME_PERSON_MIN = 0.5;

/** Sinov amal qilish muddati va urinishlar soni. */
export const FACE_CHALLENGE_TTL_MS = 2 * 60_000;
export const FACE_CHALLENGE_MAX_ATTEMPTS = 3;

/**
 * Rad etilgan urinish kadrlari shuncha kun saqlanadi, keyin o'chiriladi.
 * Biometrik ma'lumot — abadiy yotmasin; 90 kun nizoni ko'rib chiqishga
 * yetadi (foydalanuvchi bilan kelishilgan).
 */
export const FACE_ATTEMPT_RETENTION_DAYS = 90;
/**
 * Bir akkaunt bo'yicha sutkada rasmli urinishlar chegarasi. Undan keyin
 * urinish rasmsiz yoziladi — iz qoladi, baza spam bilan to'lmaydi.
 */
export const FACE_ATTEMPT_PHOTOS_PER_DAY = 20;

/**
 * Bitta akkauntga shu oraliqdagi rad etishlar BITTA hodisa bo'ladi —
 * xodim qorong'ida uch marta urinsa rahbar uch qator va uch xabar emas,
 * bitta hodisa ko'radi.
 */
export const FACE_INCIDENT_GROUP_MS = 15 * 60_000;
/**
 * Rad etishdan keyin shu vaqt ichida YUZ BILAN muvaffaqiyatli kirilsa,
 * hodisa avtomatik «xodimning o'zi» bo'lib yopilishi mumkin (shartlari —
 * `attemptExplainedBySuccess`).
 */
export const FACE_INCIDENT_AUTO_CLOSE_MS = 30 * 60_000;

/** Hodisa sababi — eng shubhalisi ko'rsatiladi. */
const REASON_SEVERITY: Partial<Record<FaceRejectReason, number>> = {
  face_mismatch: 1,
  frames_mismatch: 2,
  spoof: 3,
};

export function moreSevereReason(a: string, b: string): string {
  const sa = REASON_SEVERITY[a as FaceRejectReason] ?? 0;
  const sb = REASON_SEVERITY[b as FaceRejectReason] ?? 0;
  return sb > sa ? b : a;
}

/** Rad etilgan urinishning solishtirishga yaraydigan izlari. */
export interface RejectedAttemptEvidence {
  reason: string;
  challengeId: string | null;
  /** Rad etilgan kadrlarning yuz izlari (yuz topilganlari). */
  embeddings: number[][];
}

/** Keyingi MUVAFFAQIYATLI yuz tekshiruvi. */
export interface PassedFaceCheck {
  challengeId: string;
  embedding: number[];
}

/**
 * Rad etilgan urinishni keyingi muvaffaqiyatli kirish «xodimning o'zi
 * edi» deb izohlaydimi. Bu TAXMIN emas — faqat ikki aniq fakt:
 *
 * 1. O'SHA sinov ichida o'tdi — bitta parol kiritishning ichida, kamera
 *    oldida turgan odam keyingi urinishda tasdiqlandi.
 * 2. Rad etilgan kadrdagi yuz keyin tasdiqlangan yuz bilan BIR ODAMniki
 *    (masalan qorong'ida rad etildi, yorug'da o'tdi).
 *
 * Qurilma yoki IP bo'yicha izohlanmaydi: sexda kompyuter va Wi-Fi umumiy —
 * hamkasb urinib, keyin xodim o'sha kompyuterdan kirsa hujum yashirinardi.
 *
 * TIRIKLIK sababida (`spoof`) 2-fakt ISHLAMAYDI: ekrandagi rasm aynan
 * xodimning yuzi, ya'ni u albatta «mos» chiqadi. U faqat 1-fakt bilan.
 */
export function attemptExplainedBySuccess(
  attempt: RejectedAttemptEvidence,
  passed: PassedFaceCheck,
): boolean {
  if (attempt.challengeId && attempt.challengeId === passed.challengeId) {
    return true;
  }
  if (attempt.reason === 'spoof') return false;
  if (attempt.embeddings.length === 0) return false;
  return attempt.embeddings.every(
    (e) => cosine(e, passed.embedding) >= FACE_MATCH_THRESHOLD,
  );
}

/** Hodisa faqat HAMMA urinishi izohlansa yopiladi. */
export function incidentExplainedBySuccess(
  attempts: RejectedAttemptEvidence[],
  passed: PassedFaceCheck,
): boolean {
  return (
    attempts.length > 0 &&
    attempts.every((a) => attemptExplainedBySuccess(a, passed))
  );
}

/** Model versiyasi — o'zgarsa eski yuz izlari solishtirilmaydi. */
export const FACE_MODEL_VERSION = 'sface-2021dec';

/**
 * Buyruq ODAMNING o'zi nuqtai nazaridan («chapga buring»). Tasodifiy
 * tanlanadi — oldindan yozib olingan video to'g'ri yo'nalishni bilmaydi.
 */
export const FACE_CHALLENGE_ACTIONS = ['turn_left', 'turn_right'] as const;
export type FaceChallengeAction = (typeof FACE_CHALLENGE_ACTIONS)[number];

/**
 * Odam O'Z chapiga burilsa, ko'zgulanmagan kamera kadrida burun RASMNING
 * o'ng tomoniga siljiydi (`yaw > 0`). Mijozlar ko'zgulangan ko'rinishni
 * ko'rsatsa ham serverga ko'zgulanmagan kadr yuborishi SHART.
 */
export function expectedYawSign(action: FaceChallengeAction): 1 | -1 {
  return action === 'turn_left' ? 1 : -1;
}

/** Bitta kadr tahlili — `FaceEngineService.analyze` natijasi. */
export interface FrameAnalysis {
  faceCount: number;
  /** Eng ishonchli yuzning kengligi (piksel). */
  faceSize: number;
  liveness: number;
  embedding: number[];
  yaw: number;
}

/**
 * Rad etish sababi. Birinchi to'rttasi — SIFAT (qayta urinish, signal yo'q);
 * qolganlari — XAVFSIZLIK (parol to'g'ri, lekin yuz emas: signal beriladi).
 */
export type FaceRejectReason =
  | 'no_face'
  | 'multiple_faces'
  | 'face_too_small'
  | 'not_frontal'
  | 'action_not_done'
  | 'frames_mismatch'
  | 'spoof'
  | 'face_mismatch';

const SECURITY_REASONS: ReadonlySet<FaceRejectReason> = new Set([
  'frames_mismatch',
  'spoof',
  'face_mismatch',
]);

export function isSecurityReject(reason: FaceRejectReason): boolean {
  return SECURITY_REASONS.has(reason);
}

export type FaceVerdict =
  | { ok: true; similarity: number }
  | { ok: false; reason: FaceRejectReason; similarity?: number };

function frameQuality(f: FrameAnalysis): FaceRejectReason | null {
  if (f.faceCount === 0) return 'no_face';
  if (f.faceCount > 1) return 'multiple_faces';
  if (f.faceSize < FACE_MIN_SIZE_PX) return 'face_too_small';
  return null;
}

/**
 * Kirish sinovi hukmi. Tartib ATAYLAB shunday: avval sifat (odamning aybi
 * emas, signal yo'q), keyin buyruq, so'ng tiriklik va yuz — xavfsizlik
 * sabablari faqat kadr yaroqli bo'lganda aytiladi, aks holda qorong'i xonada
 * turgan haqiqiy xodim «begona yuz» deb rahbarga xabar qilinardi.
 */
export function judgeChallenge(input: {
  front: FrameAnalysis;
  action: FrameAnalysis;
  challenge: FaceChallengeAction;
  enrolled: readonly number[];
}): FaceVerdict {
  const { front, action, challenge, enrolled } = input;

  const q = frameQuality(front) ?? frameQuality(action);
  if (q) return { ok: false, reason: q };

  if (Math.abs(front.yaw) > FACE_FRONT_MAX_YAW) {
    return { ok: false, reason: 'not_frontal' };
  }
  if (action.yaw * expectedYawSign(challenge) < FACE_TURN_MIN_YAW) {
    return { ok: false, reason: 'action_not_done' };
  }

  if (cosine(front.embedding, action.embedding) < FACE_SAME_PERSON_MIN) {
    return { ok: false, reason: 'frames_mismatch' };
  }
  if (front.liveness < FACE_LIVENESS_MIN) {
    return { ok: false, reason: 'spoof' };
  }

  const similarity = cosine(front.embedding, enrolled);
  if (similarity < FACE_MATCH_THRESHOLD) {
    return { ok: false, reason: 'face_mismatch', similarity };
  }
  return { ok: true, similarity };
}

/**
 * Yuzni KIRITISH hukmi (rahbar xodimning yuzini saqlaydi). Tiriklik bu yerda
 * so'ralmaydi: kirituvchi — rahbar, rasm yuklash ham ruxsat etilgan yo'l, va
 * oddiy fotosurat sust tekshiruvda ba'zan «rasm» bo'lib chiqadi.
 */
export function judgeEnrollment(
  f: FrameAnalysis,
): { ok: true } | { ok: false; reason: FaceRejectReason } {
  const q = frameQuality(f);
  if (q) return { ok: false, reason: q };
  if (Math.abs(f.yaw) > FACE_FRONT_MAX_YAW) {
    return { ok: false, reason: 'not_frontal' };
  }
  return { ok: true };
}

// ── Davomat qurilmasi (kiosk): bitta kadr ──────────────────────────────

/**
 * Qurilmada bosh burish buyrug'i YO'Q (ertalab navbatda turgan o'n kishining
 * har biri bosh burishi sekin), shuning uchun burchak chegarasi kirishdagidan
 * yumshoqroq: odam ekranga qaraydi, kameraga emas.
 */
export const FACE_PRESENCE_MAX_YAW = 0.25;
/**
 * KIM ekanini bir nechta xodim ichidan topish (1:N) — bittani tasdiqlashdan
 * qat'iyroq: nomzodlar ko'p bo'lgani sari tasodifiy o'xshashlik ehtimoli
 * oshadi, xato esa «boshqa odamga davomat yozildi» degani.
 */
export const FACE_IDENTIFY_THRESHOLD = 0.5;
/** Birinchi va ikkinchi nomzod orasidagi eng kam farq (aka-uka, o'xshashlar). */
export const FACE_IDENTIFY_MARGIN = 0.08;

export type FacePresenceReject = FaceRejectReason | 'unknown' | 'ambiguous';

function presenceQuality(f: FrameAnalysis): FaceRejectReason | null {
  const q = frameQuality(f);
  if (q) return q;
  if (Math.abs(f.yaw) > FACE_PRESENCE_MAX_YAW) return 'not_frontal';
  if (f.liveness < FACE_LIVENESS_MIN) return 'spoof';
  return null;
}

/** Bitta kadr — aynan SHU xodimmi (qurilmada ismini o'zi tanlaganda). */
export function judgePresence(
  frame: FrameAnalysis,
  enrolled: readonly number[],
): FaceVerdict {
  const q = presenceQuality(frame);
  if (q) return { ok: false, reason: q };
  const similarity = cosine(frame.embedding, enrolled);
  if (similarity < FACE_MATCH_THRESHOLD) {
    return { ok: false, reason: 'face_mismatch', similarity };
  }
  return { ok: true, similarity };
}

/**
 * Kadrdagi odam korxona xodimlaridan QAYSI BIRI. Topilmasa (`unknown`) yoki
 * ikki nomzod bir-biriga yaqin bo'lsa (`ambiguous`) tizim taxmin qilmaydi —
 * xodim ismini o'zi tanlaydi va yuz o'sha odam bilan solishtiriladi.
 */
export function identifyFace(
  frame: FrameAnalysis,
  candidates: readonly { userId: string; embedding: readonly number[] }[],
):
  | { ok: true; userId: string; similarity: number }
  | { ok: false; reason: FacePresenceReject } {
  const q = presenceQuality(frame);
  if (q) return { ok: false, reason: q };

  let best: { userId: string; similarity: number } | null = null;
  let second = -1;
  for (const c of candidates) {
    const similarity = cosine(frame.embedding, c.embedding);
    if (!best || similarity > best.similarity) {
      if (best) second = best.similarity;
      best = { userId: c.userId, similarity };
    } else if (similarity > second) {
      second = similarity;
    }
  }
  if (!best || best.similarity < FACE_IDENTIFY_THRESHOLD) {
    return { ok: false, reason: 'unknown' };
  }
  if (best.similarity - second < FACE_IDENTIFY_MARGIN) {
    return { ok: false, reason: 'ambiguous' };
  }
  return { ok: true, ...best };
}

/** Foydalanuvchiga ko'rinadigan matn — rad etish sababi bo'yicha. */
export const FACE_REJECT_MESSAGES: Record<FaceRejectReason, string> = {
  no_face: 'Yuz topilmadi. Kameraga to‘g‘ri qarang va yorug‘roq joyga o‘ting.',
  multiple_faces: 'Kadrda bir nechta yuz bor. Faqat o‘zingiz qoling.',
  face_too_small: 'Yuz juda kichik. Kameraga yaqinroq keling.',
  not_frontal: 'Kameraga to‘g‘ri qarang.',
  action_not_done:
    'Buyruq bajarilmadi. Boshingizni ko‘rsatilgan tomonga buring.',
  frames_mismatch: 'Yuz tasdiqlanmadi. Qaytadan urinib ko‘ring.',
  spoof: 'Yuz tasdiqlanmadi. Qaytadan urinib ko‘ring.',
  face_mismatch: 'Yuz tasdiqlanmadi. Qaytadan urinib ko‘ring.',
};

// ── Hodisa XAVF darajasi ───────────────────────────────────────────────

/**
 * Shundan past o'xshashlik — qorong'i yoki burchak emas, deyarli aniq
 * BOSHQA odam. SFace'da bir odam odatda 0.5+, yomon yorug'likda ham
 * ~0.3 atrofida; begonalar esa 0 — 0.2 oralig'ida.
 */
export const FACE_STRANGER_SIMILARITY = 0.2;
/** Shu oraliqda bir IP'dan BOSHQA akkauntlarga urinish — `many_accounts`. */
export const FACE_MULTI_ACCOUNT_WINDOW_MS = 10 * 60_000;

/**
 * Xavf sababi — har biri bazadagi FAKT, taxmin emas:
 * - `face_unlike` — kadrdagi yuz kiritilgan yuzga umuman o'xshamaydi;
 * - `photo_of_employee` — yuz xodimniki, lekin tirik emas: kimdir uning
 *   rasmini ekrandan ko'rsatgan (ataylab aldash);
 * - `many_accounts` — shu IP'dan qisqa vaqtda boshqa akkauntlarga ham
 *   urinildi (parollar ro'yxati bilan urinib ko'rish belgisi);
 * - `unknown_device` — bu akkauntga shu qurilma va shu IP'dan hech qachon
 *   kirilmagan (kirish tarixi bo'lmasa — aytilmaydi).
 */
export type FaceRiskReason =
  | 'face_unlike'
  | 'photo_of_employee'
  | 'many_accounts'
  | 'unknown_device';

export interface IncidentRiskSignals {
  attempts: { reason: string; similarity: number | null }[];
  /** Shu IP'dan oxirgi daqiqalarda urinilgan BOSHQA akkauntlar soni. */
  otherAccountsFromIp: number;
  /** `null` — akkauntda kirish tarixi yo'q, ya'ni solishtirib bo'lmaydi. */
  deviceSeenBefore: boolean | null;
}

export interface IncidentRisk {
  level: 'high' | 'normal';
  reasons: FaceRiskReason[];
}

/** Bu sabablarning BITTASI ham yuqori xavf uchun yetarli. */
const STRONG_RISK: ReadonlySet<FaceRiskReason> = new Set([
  'face_unlike',
  'photo_of_employee',
  'many_accounts',
]);

/**
 * Xavf darajasi — HUKM EMAS. «Begona» deyishni tizim o'zi qilmaydi: yuz
 * mos kelmagani faqat «model tanimadi» degani (qorong'i, burchak). Baho
 * navbat tartibi va xabar ohangini belgilaydi, qarorni rahbar beradi.
 *
 * `unknown_device` YOLG'IZ yuqori xavf emas — xodim telefonini
 * almashtirgan bo'lishi mumkin; u faqat sabab sifatida ko'rsatiladi.
 */
export function assessIncidentRisk(s: IncidentRiskSignals): IncidentRisk {
  const reasons: FaceRiskReason[] = [];
  const has = (r: (a: IncidentRiskSignals['attempts'][number]) => boolean) =>
    s.attempts.some(r);

  if (
    has(
      (a) =>
        a.reason !== 'spoof' &&
        a.similarity !== null &&
        a.similarity < FACE_STRANGER_SIMILARITY,
    )
  ) {
    reasons.push('face_unlike');
  }
  if (
    has(
      (a) =>
        a.reason === 'spoof' &&
        a.similarity !== null &&
        a.similarity >= FACE_MATCH_THRESHOLD,
    )
  ) {
    reasons.push('photo_of_employee');
  }
  if (s.otherAccountsFromIp > 0) reasons.push('many_accounts');
  if (s.deviceSeenBefore === false) reasons.push('unknown_device');

  return {
    level: reasons.some((r) => STRONG_RISK.has(r)) ? 'high' : 'normal',
    reasons,
  };
}
