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
