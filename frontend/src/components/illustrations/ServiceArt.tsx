/**
 * Xizmat (buyum) rasmi — Kabinet va xodimning «Xizmatlar» sahifasi ulashadi.
 * Mini App rasmlari — emoji EMAS (telefonda har xil va arzon chiqardi):
 * xizmat turi kod bilan chizilgan kichik rasm. Gilam GILAMGA o'xshaydi —
 * popuk, hoshiya, medalyon (foydalanuvchi talabi).
 */
import { serviceKindOf, type ServiceKind } from './service-kind';

const BG: Record<ServiceKind, string> = {
  carpet: '#f7e8e3',
  quilt: '#e6f4ec',
  curtain: '#e6f0fa',
  sofa: '#f0e9fa',
  pillow: '#e9eefb',
  blanket: '#fbeee2',
  mattress: '#e8f1f3',
  car_seat: '#eceef1',
  toy: '#faf0df',
  other: '#eef3f7',
};

/** Xizmat rasmi — och fon ustida (qorong'ida ham shu fon: rasm ranglari unga mo'ljallangan). */
export function ServiceArt({
  name,
  kind: own,
  size = 52,
  flat = false,
}: {
  name: string;
  kind?: string | null;
  size?: number;
  /** Xodim ekranlari: burchagi tizimdagi kartalardek; Kabinetda — yumaloqroq. */
  flat?: boolean;
}) {
  const kind = serviceKindOf(own, name);
  return (
    <span
      className="flex shrink-0 items-center justify-center"
      style={{ width: size, height: size, borderRadius: flat ? 6 : Math.round(size * 0.26), background: BG[kind] }}
      aria-hidden
    >
      <svg width={size * 0.78} height={size * 0.62} viewBox="0 0 64 48">
        {kind === 'carpet' ? (
          <>
            <path d="M3 8 V40 M61 8 V40" stroke="#d8c7a4" strokeWidth="4" strokeDasharray="1.5 1.8" />
            <rect x="5" y="6" width="54" height="36" rx="2" fill="#a8322b" />
            <rect x="8.5" y="9.5" width="47" height="29" fill="none" stroke="#1f3552" strokeWidth="4" />
            <rect x="8.5" y="9.5" width="47" height="29" fill="none" stroke="#e2b354" strokeWidth="1.2" strokeDasharray="2 3" />
            <path d="M32 13 l10 11 -10 11 -10 -11z" fill="#1f3552" />
            <path d="M32 17 l6 7 -6 7 -6 -7z" fill="#e2b354" />
            <circle cx="32" cy="24" r="2" fill="#f1e4c4" />
          </>
        ) : kind === 'quilt' ? (
          <>
            <rect x="8" y="8" width="48" height="32" rx="10" fill="#6fb592" />
            <path d="M14 18 q18 8 36 0 M14 28 q18 8 36 0" stroke="#d6efe2" strokeWidth="2.5" fill="none" />
            <rect x="8" y="8" width="48" height="12" rx="6" fill="#ffffff" opacity=".18" />
          </>
        ) : kind === 'curtain' ? (
          <>
            <path d="M8 6 h48" stroke="#5b6b7a" strokeWidth="3" strokeLinecap="round" />
            <path d="M12 8 q4 16 0 34 h18 q-4 -18 0 -34z M34 8 q4 16 0 34 h18 q-4 -18 0 -34z" fill="#7fa8d6" />
            <path d="M18 10 v30 M40 10 v30" stroke="#b9d0ea" strokeWidth="2" />
          </>
        ) : kind === 'sofa' ? (
          <>
            <rect x="12" y="10" width="40" height="14" rx="5" fill="#b496dc" />
            <rect x="6" y="18" width="52" height="18" rx="6" fill="#9a78cc" />
            <rect x="8" y="36" width="5" height="6" rx="1" fill="#5b6b7a" />
            <rect x="51" y="36" width="5" height="6" rx="1" fill="#5b6b7a" />
          </>
        ) : kind === 'pillow' ? (
          <>
            <path d="M9 14 C16 18 48 18 55 14 C60 11 62 15 59 19 C56 24 56 31 59 37 C62 41 60 45 55 42 C48 38 16 38 9 42 C4 45 2 41 5 37 C8 31 8 24 5 19 C2 15 4 11 9 14z" fill="#7f97d4" />
            <path d="M11 8 C18 12 46 12 53 8 C58 5 60 9 57 13 C54 18 54 25 57 31 C60 35 58 39 53 36 C46 32 18 32 11 36 C6 39 4 35 7 31 C10 25 10 18 7 13 C4 9 6 5 11 8z" fill="#c3d0f2" />
            <path d="M15 14 q4 3 8 3 M49 14 q-4 3 -8 3 M15 30 q4 -3 8 -3 M49 30 q-4 -3 -8 -3" stroke="#93a8de" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          </>
        ) : kind === 'blanket' ? (
          <>
            <rect x="9" y="27" width="46" height="13" rx="6.5" fill="#c9773f" />
            <rect x="9" y="17" width="46" height="13" rx="6.5" fill="#dd9057" />
            <rect x="9" y="7" width="46" height="13" rx="6.5" fill="#eeab78" />
            <path d="M44 7 v13 M49 7 v13" stroke="#fbe3cd" strokeWidth="2.4" />
            <path d="M14 41 v4 M20 41 v4 M26 41 v4 M32 41 v4 M38 41 v4 M44 41 v4 M50 41 v4" stroke="#c9773f" strokeWidth="2" strokeLinecap="round" />
          </>
        ) : kind === 'mattress' ? (
          <>
            <path d="M15 7 h34 q2 0 3 2 l8 15 h-56 l8 -15 q1 -2 3 -2z" fill="#d5e7eb" />
            <path d="M8 18 h48 M11 12 h42 M24 7 l-5 17 M32 7 v17 M40 7 l5 17" stroke="#a9c9d1" strokeWidth="1.5" />
            <rect x="3" y="23" width="58" height="17" rx="5" fill="#5f93a0" />
            <rect x="3" y="23" width="58" height="6" rx="3" fill="#8db6c0" />
            <path d="M8 35 h48" stroke="#8db6c0" strokeWidth="1.8" strokeDasharray="4 3" />
          </>
        ) : kind === 'car_seat' ? (
          <>
            <rect x="25" y="0" width="16" height="10" rx="4.5" fill="#4d5868" />
            <path d="M29 9 v5 M37 9 v5" stroke="#98a3b1" strokeWidth="2" />
            <path d="M22 12 h22 q5 0 4.5 5 l-2.5 17 h-26 l-2.5 -17 q-.5 -5 4.5 -5z" fill="#5f6c7e" />
            <path d="M27 15 h12 l-1.2 18 h-9.600z" fill="#d0655c" />
            <path d="M28 21 h10 M28.4 27 h9.2" stroke="#e9a19b" strokeWidth="1.4" />
            <path d="M13 33 h40 q4 0 4 5 q0 6 -5 6 h-38 q-5 0 -5 -6 q0 -5 4 -5z" fill="#4d5868" />
            <path d="M25 36 h16 v5 h-16z" fill="#d0655c" />
          </>
        ) : kind === 'toy' ? (
          <>
            <circle cx="21" cy="9" r="5.5" fill="#b9824d" />
            <circle cx="43" cy="9" r="5.5" fill="#b9824d" />
            <ellipse cx="17" cy="33" rx="6" ry="4.5" fill="#b9824d" />
            <ellipse cx="47" cy="33" rx="6" ry="4.5" fill="#b9824d" />
            <ellipse cx="32" cy="36" rx="14" ry="11" fill="#cf9a63" />
            <ellipse cx="32" cy="37" rx="8" ry="7" fill="#eccfa6" />
            <circle cx="32" cy="16" r="13" fill="#cf9a63" />
            <ellipse cx="32" cy="20.5" rx="6" ry="4.6" fill="#eccfa6" />
            <circle cx="27" cy="13.5" r="1.7" fill="#3c2b1c" />
            <circle cx="37" cy="13.5" r="1.7" fill="#3c2b1c" />
            <ellipse cx="32" cy="18.6" rx="2.2" ry="1.6" fill="#3c2b1c" />
          </>
        ) : (
          <>
            <circle cx="24" cy="26" r="10" fill="#8fc8ea" />
            <circle cx="38" cy="20" r="7" fill="#b9dcf2" />
            <circle cx="40" cy="33" r="5" fill="#cfe7f6" />
          </>
        )}
      </svg>
    </span>
  );
}

