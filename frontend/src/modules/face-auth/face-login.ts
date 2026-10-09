/**
 * Yuz orqali kirish — web va mobil ulashadigan SOF qatlam (UI import yo'q).
 *
 * Qaror SERVERDA: bu yerda faqat shartnoma tiplari va sinovni «yana urinsa
 * bo'ladimi» degan savolga javob (server baribir o'zi sanaydi — bu faqat
 * odamni behuda suratga tushirmaslik uchun).
 */
import type { AuthUser } from '@/stores/auth-store';

export type FaceChallengeAction = 'turn_left' | 'turn_right';

export interface FaceChallenge {
  id: string;
  action: FaceChallengeAction;
  expiresAt: string;
}

export interface LoginTokenResponse {
  accessToken: string;
  user: AuthUser;
}

/** Parol to'g'ri, lekin korxonada yuz majburiy — token o'rniga sinov. */
export interface LoginFaceRequired {
  faceRequired: true;
  challenge: FaceChallenge;
}

export type LoginResponse = LoginTokenResponse | LoginFaceRequired;

export function isFaceRequired(r: LoginResponse): r is LoginFaceRequired {
  return 'faceRequired' in r && r.faceRequired === true;
}

/** Backenddagi `FACE_CHALLENGE_MAX_ATTEMPTS` bilan bir xil. */
export const FACE_CHALLENGE_MAX_ATTEMPTS = 3;

export function faceAttemptsLeft(failed: number): number {
  return Math.max(0, FACE_CHALLENGE_MAX_ATTEMPTS - failed);
}

/** Sinov hali ishlatsa bo'ladimi: muddati o'tmagan va urinish qolgan. */
export function isChallengeUsable(
  challenge: FaceChallenge,
  failed: number,
  now: number = Date.now(),
): boolean {
  return (
    faceAttemptsLeft(failed) > 0 &&
    new Date(challenge.expiresAt).getTime() > now
  );
}

/** Buyruq matni kaliti — ODAMNING o'zi nuqtai nazaridan. */
export const FACE_ACTION_KEY: Record<FaceChallengeAction, string> = {
  turn_left: 'faceLogin.challenge.turnLeft',
  turn_right: 'faceLogin.challenge.turnRight',
};

/** Rahbar ko'radigan holat (`GET /face-auth/status`). */
/**
 * Yuz tasdiqlanmagan kirish HODISASI — bitta akkauntga qisqa oraliqdagi
 * rad etishlar birlashgan (`GET /face-auth/incidents`).
 */
export interface FaceIncident {
  id: string;
  /** Kimning akkauntiga kirishga urinildi. */
  userId: string;
  userName: string | null;
  /** `open` — qaroringizni kutmoqda; `employee` / `intruder` — hal qilingan. */
  status: 'open' | 'employee' | 'intruder';
  /**
   * `passed_same_challenge` / `passed_later` — keyin yuz bilan kirildi va
   * kadrdagi odam o'sha (tizim yopdi); `manual` — rahbar qarori.
   */
  resolution: 'passed_same_challenge' | 'passed_later' | 'manual' | null;
  /** Eng shubhali sabab: `spoof` | `frames_mismatch` | `face_mismatch`. */
  reason: string;
  /**
   * Xavf bahosi — HUKM EMAS: qarorni rahbar beradi. Sabablar
   * (`face_unlike`, `photo_of_employee`, `many_accounts`, `unknown_device`)
   * bazadagi faktlar, ekranda so'z bilan chiqadi.
   */
  riskLevel: 'high' | 'normal';
  riskReasons: string[];
  attemptCount: number;
  firstAt: string;
  lastAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  /** «Xodimning o'zi» bo'lsa kadrlar o'chirilgan — `false`. */
  hasPhotos: boolean;
  resolvedAt: string | null;
  resolvedByName: string | null;
}

export interface FaceIncidentDetail extends FaceIncident {
  attempts: {
    id: string;
    reason: string;
    hasPhotos: boolean;
    createdAt: string;
  }[];
}

export type FaceIncidentView = 'open' | 'closed';

export interface FaceIncidentList {
  counts: { open: number; closed: number };
  items: FaceIncident[];
}

export type FaceAttemptFrame = 'front' | 'action';

export interface FaceAuthStatus {
  /** Model serverda o'rnatilganmi — yo'q bo'lsa yoqib bo'lmaydi. */
  engineReady: boolean;
  required: boolean;
  profiles: {
    userId: string;
    enrolledAt: string;
    consentAt: string;
    /** Rasm saqlanganmi (rasm saqlash kiritilishidan oldingi izlarda yo'q). */
    hasPhoto: boolean;
  }[];
}
