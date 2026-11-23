import { useState } from 'react';
import { formatNumber } from '@/lib/number-format';
import {
  CustomerStageArt,
  SceneIllustration,
  customerScene,
  isCustomerStageScene,
  type CustomerStageSceneKey,
} from '@/components/illustrations';
import type { CustomerAppCatalogService } from '@/modules/customer-app';
import { money, useApp } from './shared';
import { isNonCarpet } from './stage-scene';

export { ServiceArt } from '@/components/illustrations/ServiceArt';

/**
 * Buyurtma bosqichining sahnasi. Yangi realistik rasm (`CustomerStageArt`)
 * — server bergan `stageScene` bo'yicha; u gilam chizadi, shuning uchun
 * ko'rpa/parda buyurtmasida eski (buyum turiga mos) sahna qoladi. Eski
 * serverda `stageScene` yo'q — eski sahna.
 */
export function StageScene({
  order,
  scene,
  className,
}: {
  order: { status: string; fulfillmentMode: string; itemKind?: string | null; stageScene?: string | null; statusTitle?: string };
  /** Aniq sahna (masalan «Biz qanday ishlaymiz»). */
  scene?: CustomerStageSceneKey;
  className?: string;
}) {
  const nonCarpet = isNonCarpet(order);
  const key = scene ?? (isCustomerStageScene(order.stageScene) ? order.stageScene : null);
  if (key && !nonCarpet) {
    return <CustomerStageArt scene={key} label={order.statusTitle} className={className} />;
  }
  const old = customerScene(order);
  if (!old) return null;
  const item = nonCarpet ? (order.itemKind as 'quilt' | 'curtain') : 'carpet';
  return <SceneIllustration scene={old} item={item} blob={false} className={className} />;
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
  const unitText = sqm ? t('customerApp.calc.sqm') : kg ? t('customerApp.calc.kgUnit') : t('customerApp.calc.pieces');
  return (
    <div>
      {sqm ? (
        <div className="grid grid-cols-2 gap-2">
          <DecimalField label={t('customerApp.calc.width')} value={w} onChange={setW} suffix={t('customerApp.calc.meter')} />
          <DecimalField label={t('customerApp.calc.length')} value={l} onChange={setL} suffix={t('customerApp.calc.meter')} />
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
