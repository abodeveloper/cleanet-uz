import { useState } from 'react';
import { formatNumber } from '@/lib/number-format';
import { SceneIllustration, customerScene } from '@/components/illustrations';
import type { CustomerAppCatalogService } from '@/modules/customer-app';
import { money, useApp } from './shared';

/**
 * Mini App rasmlari — emoji EMAS (telefonda har xil va arzon chiqardi):
 * xizmat turi kod bilan chizilgan kichik rasm. Gilam GILAMGA o'xshaydi —
 * popuk, hoshiya, medalyon (foydalanuvchi talabi).
 */
export type ServiceKind = 'carpet' | 'quilt' | 'curtain' | 'sofa' | 'other';

const KINDS: [RegExp, ServiceKind][] = [
  [/gilam|ковер|ковр|palas|palos|палас|kovr/i, 'carpet'],
  [/parda|штор|tul|tyul/i, 'curtain'],
  [/divan|mebel|диван|мебел|kreslo|кресл/i, 'sofa'],
  [/ko.?rpa|odeyal|одеял|yostiq|подуш|matras|матрас/i, 'quilt'],
];

export function serviceKind(name: string): ServiceKind {
  return KINDS.find(([re]) => re.test(name))?.[1] ?? 'other';
}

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

/** Buyurtma bosqichining sahnasi — `customerScene` qaroriga ko'ra; mos sahna yo'q — hech narsa. */
export function StageScene({
  order,
  className,
}: {
  order: { status: string; fulfillmentMode: string; itemKind?: string | null };
  className?: string;
}) {
  const scene = customerScene(order);
  if (!scene) return null;
  // Ko'rpa yoki parda buyurtmasiga gilam chizilmasin; noma'lum — gilam.
  const item = order.itemKind === 'quilt' || order.itemKind === 'curtain' ? order.itemKind : 'carpet';
  return <SceneIllustration scene={scene} item={item} blob={false} className={className} />;
}

/** «3,4» / «3.4» → 3.4; bo'sh yoki noto'g'ri — `null`. */
export function parseSize(v: string): number | null {
  const n = Number(v.replace(',', '.').trim());
  return Number.isFinite(n) && n > 0 && n < 100 ? Math.round(n * 100) / 100 : null;
}
const fmt = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
export { fmt as fmtNumber };

/**
 * O'lcham maydoni — butun yoki o'nli son (3,4 · 5,2): gilam o'lchami
 * yarimga yaxlitlanmaydi (foydalanuvchi: «doim butun yoki yarim bo'lmaydi»).
 */
export function DecimalField({
  label,
  value,
  onChange,
  suffix,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
}) {
  return (
    <label className="block rounded-[12px] bg-(--card-2) px-3 py-2">
      <span className="block text-[11.5px] text-(--muted)">{label}</span>
      <span className="flex items-baseline gap-1">
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 5))}
          className="w-full bg-transparent text-[18px] font-extrabold tabular-nums outline-none"
        />
        {suffix ? <span className="text-[12px] text-(--muted)">{suffix}</span> : null}
      </span>
    </label>
  );
}

/**
 * Narx kalkulyatori — FAQAT taxmin: m² xizmatda eni × bo'yi, donada soni,
 * kg da og'irligi. Narx serverdan raqam bo'lib keladi (`rate`), formatlangan
 * matndan o'qilmaydi. Har doim «taxminiy» va sababi yoziladi (kelishilgan).
 */
export function PriceCalculator({ service }: { service: CustomerAppCatalogService }) {
  const { t } = useApp();
  const [w, setW] = useState('3');
  const [l, setL] = useState('4');
  const [n, setN] = useState('1');
  if (!service.rate) return null;
  const sqm = service.unit === 'sq_meter';
  const kg = service.unit === 'kg';
  const qty = sqm ? (parseSize(w) ?? 0) * (parseSize(l) ?? 0) : (parseSize(n) ?? 0);
  const total = Math.round(qty * service.rate);
  const unitText = sqm ? 'm²' : kg ? 'kg' : t('customerApp.calc.pieces');
  return (
    <div>
      {sqm ? (
        <div className="grid grid-cols-2 gap-2">
          <DecimalField label={t('customerApp.calc.width')} value={w} onChange={setW} suffix="m" />
          <DecimalField label={t('customerApp.calc.length')} value={l} onChange={setL} suffix="m" />
        </div>
      ) : (
        <DecimalField label={kg ? t('customerApp.calc.weight') : t('customerApp.calc.count')} value={n} onChange={setN} suffix={unitText} />
      )}
      <div className="mt-2.5 flex items-baseline justify-between gap-2 rounded-[12px] px-3.5 py-3" style={{ background: 'var(--accent-soft)' }}>
        <span className="min-w-0 text-[13px] text-(--muted)">
          {fmt(qty)} {unitText} × {formatNumber(service.rate)}
        </span>
        <span className="shrink-0 whitespace-nowrap text-[19px] font-extrabold tabular-nums text-(--accent)">≈ {money(t, total)}</span>
      </div>
      <p className="mt-2 px-1 text-[12px] leading-snug text-(--muted)">{t('customerApp.calc.note')}</p>
    </div>
  );
}
