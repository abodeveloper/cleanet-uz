/**
 * Xizmat (buyum) rasmi — Kabinet va xodimning «Xizmatlar» sahifasi ulashadi.
 * Mini App rasmlari — emoji EMAS (telefonda har xil va arzon chiqardi):
 * xizmat turi kod bilan chizilgan kichik rasm. Gilam GILAMGA o'xshaydi —
 * popuk, hoshiya, medalyon (foydalanuvchi talabi).
 */
import { serviceKind, type ServiceKind } from './service-kind';

const BG: Record<ServiceKind, string> = {
  carpet: '#f7e8e3',
  quilt: '#e6f4ec',
  curtain: '#e6f0fa',
  sofa: '#f0e9fa',
  other: '#eef3f7',
};

/** Xizmat rasmi — och fon ustida (qorong'ida ham shu fon: rasm ranglari unga mo'ljallangan). */
export function ServiceArt({ name, kind: own, size = 52 }: { name: string; kind?: string | null; size?: number }) {
  // Xizmatning O'Z turi ustun; nomdan taxmin — eski server uchun.
  const kind: ServiceKind =
    own === 'carpet' || own === 'quilt' || own === 'curtain' || own === 'sofa' || own === 'other'
      ? own
      : serviceKind(name);
  return (
    <span
      className="flex shrink-0 items-center justify-center"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.26), background: BG[kind] }}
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

