import { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { formatNumber } from '@/lib/number-format';
import type { CustomerAppCatalogService } from '@/modules/customer-app';
import { DecimalField, ServiceArt, fmtNumber, parseSize } from './art';
import { putCalcDraft } from './calc-draft';
import { spreadServices } from './service-groups';
import { haptic, money, useApp } from './shared';
import { Card, PrimaryButton } from './ui';

type Size = { w: string; l: string };
const DEFAULT_SIZE: Size = { w: '3', l: '4' };
const MAX_PIECES = 10;

/**
 * Bir nechta buyum birdan — «2 ta gilam, 1 ta ko'rpacha»: har xizmatda
 * soni (−/+), gilamda har biriga o'lcham, kg da og'irlik. Pastda har buyum
 * qatori va jami TAXMIN (narx serverdan raqam — `rate`). Ilgari bitta
 * xizmat tanlanib, bittasi hisoblanardi (foydalanuvchi: «shunchaki
 * ro'yxat emas, sanoq bilan»).
 */
export function BasketCalculator({
  services,
  canOrder,
}: {
  services: CustomerAppCatalogService[];
  canOrder: boolean;
}) {
  const { t, go, webApp } = useApp();
  const priced = spreadServices([...new Map(services.filter((s) => s.rate).map((s) => [s.id, s])).values()], 6);
  const [sizes, setSizes] = useState<Record<string, Size[]>>(() =>
    priced[0] && priced[0].unit === 'sq_meter' ? { [priced[0].id]: [DEFAULT_SIZE] } : {},
  );
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    priced[0] && priced[0].unit !== 'sq_meter' ? { [priced[0].id]: 1 } : {},
  );
  const [weights, setWeights] = useState<Record<string, string>>({});
  if (!priced.length) return null;

  const pieces = (s: CustomerAppCatalogService) =>
    s.unit === 'sq_meter' ? (sizes[s.id]?.length ?? 0) : s.unit === 'kg' ? (weights[s.id] !== undefined ? 1 : 0) : (counts[s.id] ?? 0);
  const qty = (s: CustomerAppCatalogService) =>
    s.unit === 'sq_meter'
      ? (sizes[s.id] ?? []).reduce((a, z) => a + (parseSize(z.w) ?? 0) * (parseSize(z.l) ?? 0), 0)
      : s.unit === 'kg'
        ? (parseSize(weights[s.id] ?? '') ?? 0)
        : (counts[s.id] ?? 0);
  const step = (s: CustomerAppCatalogService, d: 1 | -1) => {
    haptic(webApp, 'select');
    if (s.unit === 'sq_meter') {
      setSizes((m) => {
        const list = m[s.id] ?? [];
        const next = d > 0 ? [...list, DEFAULT_SIZE].slice(0, MAX_PIECES) : list.slice(0, -1);
        return { ...m, [s.id]: next };
      });
    } else if (s.unit === 'kg') {
      setWeights((m) => {
        const copy = { ...m };
        if (d > 0) copy[s.id] = copy[s.id] ?? '2';
        else delete copy[s.id];
        return copy;
      });
    } else {
      setCounts((m) => ({ ...m, [s.id]: Math.max(0, Math.min(MAX_PIECES, (m[s.id] ?? 0) + d)) }));
    }
  };
  const chosen = priced.filter((s) => pieces(s) > 0);
  const total = chosen.reduce((a, s) => a + Math.round(qty(s) * (s.rate ?? 0)), 0);
  const unitOf = (s: CustomerAppCatalogService) =>
    s.unit === 'sq_meter' ? t('customerApp.calc.sqm') : s.unit === 'kg' ? t('customerApp.calc.kgUnit') : t('customerApp.calc.pieces');

  const order = () => {
    putCalcDraft({
      serviceIds: chosen.map((s) => s.id),
      sizes: Object.fromEntries(
        chosen.filter((s) => s.unit === 'sq_meter').map((s) => [s.id, sizes[s.id] ?? []]),
      ),
      counts: Object.fromEntries(
        chosen
          .filter((s) => s.unit !== 'sq_meter')
          .map((s) => [s.id, s.unit === 'kg' ? (weights[s.id] ?? '') : String(counts[s.id] ?? '')]),
      ),
    });
    haptic(webApp, 'tap');
    go('new?from_calc=1');
  };

  return (
    <Card className="p-4">
      <p className="text-[17px] font-extrabold">{t('customerApp.calc.title')}</p>
      <p className="mt-0.5 text-[13px] text-(--muted)">{t('customerApp.calc.lead')}</p>
      <div className="mt-3 space-y-2">
        {priced.map((s) => {
          const n = pieces(s);
          return (
            <div
              key={s.id}
              className="rounded-[16px] p-2.5 transition-colors"
              style={{ background: n ? 'var(--accent-soft)' : 'var(--card-2)' }}
            >
              <div className="flex items-center gap-3">
                <ServiceArt name={s.name} kind={s.kind} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold">{s.name}</span>
                  <span className="block text-[12.5px] text-(--muted)">{s.price}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  {n ? (
                    <>
                      <StepButton label="−" onClick={() => step(s, -1)} icon={<Minus className="size-4" />} />
                      <span className="w-6 text-center text-[16px] font-extrabold tabular-nums">
                        {s.unit === 'kg' ? '✓' : n}
                      </span>
                    </>
                  ) : null}
                  {s.unit === 'kg' && n ? null : (
                    <StepButton label="+" onClick={() => step(s, 1)} icon={<Plus className="size-4" />} accent />
                  )}
                </span>
              </div>
              {s.unit === 'sq_meter' && n ? (
                <div className="mt-2.5 space-y-1.5">
                  {(sizes[s.id] ?? []).map((z, i) => (
                    <div key={i} className="grid grid-cols-[auto_1fr_auto_1fr_auto] items-center gap-1.5">
                      <span className="w-5 text-center text-[12px] font-bold text-(--muted)">{i + 1}</span>
                      <DecimalField
                        label={t('customerApp.calc.width')}
                        value={z.w}
                        onChange={(v) => setSizes((m) => ({ ...m, [s.id]: (m[s.id] ?? []).map((x, k) => (k === i ? { ...x, w: v } : x)) }))}
                      />
                      <span className="text-(--muted)">×</span>
                      <DecimalField
                        label={t('customerApp.calc.length')}
                        value={z.l}
                        onChange={(v) => setSizes((m) => ({ ...m, [s.id]: (m[s.id] ?? []).map((x, k) => (k === i ? { ...x, l: v } : x)) }))}
                      />
                      <button
                        type="button"
                        aria-label={t('customerApp.calc.remove')}
                        onClick={() => setSizes((m) => ({ ...m, [s.id]: (m[s.id] ?? []).filter((_, k) => k !== i) }))}
                        className="ca-press flex size-9 items-center justify-center rounded-[10px] text-(--muted)"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
              {s.unit === 'kg' && n ? (
                <div className="mt-2.5 flex items-center gap-2">
                  <div className="flex-1">
                    <DecimalField
                      label={t('customerApp.calc.weight')}
                      value={weights[s.id] ?? ''}
                      onChange={(v) => setWeights((m) => ({ ...m, [s.id]: v }))}
                      suffix={t('customerApp.calc.kgUnit')}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label={t('customerApp.calc.remove')}
                    onClick={() => step(s, -1)}
                    className="ca-press flex size-9 items-center justify-center rounded-[10px] text-(--muted)"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {chosen.length ? (
        <div className="mt-3 rounded-[16px] border border-dashed p-3.5" style={{ borderColor: 'var(--line)' }}>
          {chosen.map((s) => (
            <div key={s.id} className="flex items-baseline justify-between gap-3 py-0.5 text-[13.5px]">
              <span className="min-w-0">
                <b>{s.name}</b>
                {s.unit !== 'kg' ? ` ×\u00a0${pieces(s)}` : ''}
                <span className="block text-(--muted)">
                  {fmtNumber(qty(s))} {unitOf(s)} × {formatNumber(s.rate ?? 0)}
                </span>
              </span>
              <span className="shrink-0 font-bold tabular-nums">{money(t, Math.round(qty(s) * (s.rate ?? 0)))}</span>
            </div>
          ))}
          <div className="mt-2 flex items-baseline justify-between gap-3 border-t pt-2.5" style={{ borderColor: 'var(--line)' }}>
            <span className="text-[14px] font-semibold">{t('customerApp.calc.total')}</span>
            <span className="whitespace-nowrap text-[22px] font-extrabold tabular-nums text-(--accent)">≈ {money(t, total)}</span>
          </div>
        </div>
      ) : null}
      <p className="mt-2 px-1 text-[12px] leading-snug text-(--muted)">{t('customerApp.calc.note')}</p>
      {canOrder && chosen.length ? (
        <PrimaryButton className="mt-3 h-12" onClick={order}>
          {t('customerApp.calc.order')}
        </PrimaryButton>
      ) : null}
    </Card>
  );
}

function StepButton({
  label,
  onClick,
  icon,
  accent,
}: {
  label: string;
  onClick: () => void;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="ca-press flex size-9 items-center justify-center rounded-full"
      style={accent ? { background: 'var(--accent)', color: '#fff' } : { background: 'var(--card)', color: 'var(--text)' }}
    >
      {icon}
    </button>
  );
}
