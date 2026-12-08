import { useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { ServiceArt } from './art';
import { priceOf, type OrderType } from './order-type';
import { groupSizes, variantLabel, type ServiceGroup } from './service-groups';
import { useApp } from './shared';
import { BottomSheet, PrimaryButton, SheetHeader } from './ui';

/**
 * Buyumning turlari. `selected` berilsa — bir nechtasi belgilanadi (forma:
 * bitta 1 kishilik va bitta qalin ko'rpa); aks holda bosish formani ochadi
 * («Xizmatlar»). O'lcham × tur bo'lsa avval o'lchami: olti qatordan
 * qidirilmasin. `onPick` yo'q — faqat narx ko'riladi (qabul yopiq).
 */
export function VariantSheet({
  group,
  orderType = 'standard',
  selected,
  onPick,
  onClose,
}: {
  group: ServiceGroup;
  orderType?: OrderType;
  selected?: string[];
  onPick?: (id: string) => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  const sizes = groupSizes(group);
  const [size, setSize] = useState(() => group.services.find((s) => selected?.includes(s.id))?.sizeName ?? sizes[0]);
  const shown = sizes.length ? group.services.filter((s) => s.sizeName === size) : group.services;
  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-center gap-2">
        <ServiceArt name={group.name} kind={group.kind} size={44} />
        <div className="min-w-0 flex-1">
          <SheetHeader
            title={group.name}
            text={selected ? t('customerApp.newOrder.servicesMulti') : undefined}
            onClose={onClose}
          />
        </div>
      </div>
      {sizes.length ? (
        <div className="pt-3">
          <p className="mb-2 text-[13px] font-semibold text-(--muted)">{t('customerApp.newOrder.variantSize')}</p>
          <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${sizes.length === 2 ? 2 : 3}, minmax(0, 1fr))` }}>
            {sizes.map((x) => {
              const count = group.services.filter((s) => s.sizeName === x && selected?.includes(s.id)).length;
              return (
                <button
                  key={x}
                  type="button"
                  aria-pressed={x === size}
                  onClick={() => setSize(x)}
                  className="ca-press flex min-h-12 items-center justify-center gap-1.5 rounded-[12px] bg-(--card-2) px-2 py-2 text-[14px] font-semibold leading-tight"
                  style={x === size ? { boxShadow: '0 0 0 2px var(--accent)' } : undefined}
                >
                  {x}
                  {/* Boshqa o'lchamda belgilangani ham esdan chiqmasin. */}
                  {count ? <Check className="size-4 shrink-0 text-(--accent)" strokeWidth={3} /> : null}
                </button>
              );
            })}
          </div>
          <p className="mb-1 mt-4 text-[13px] font-semibold text-(--muted)">{t('customerApp.newOrder.variantType')}</p>
        </div>
      ) : null}
      <div className="max-h-[60dvh] space-y-2 overflow-y-auto p-0.5 pt-2">
        {shown.map((s) => {
          const on = selected?.includes(s.id) ?? false;
          const body = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold leading-snug">{sizes.length ? s.typeName : variantLabel(s)}</span>
                {s.description ? (
                  <span className="mt-0.5 line-clamp-3 text-[12.5px] leading-snug text-(--muted)">{s.description}</span>
                ) : null}
                <span className="mt-1 block text-[14px] font-semibold tabular-nums">
                  {priceOf(s, orderType) ?? t('customerApp.prices.byAgreement')}
                </span>
                {!selected && s.expressPrice ? (
                  <span className="block text-[12.5px] text-(--muted)">
                    {t('customerApp.prices.express', { price: s.expressPrice })}
                  </span>
                ) : null}
              </span>
              {selected ? (
                <span
                  className="flex size-6 shrink-0 items-center justify-center rounded-full text-white"
                  style={on ? { background: 'var(--accent)' } : { boxShadow: 'inset 0 0 0 2px var(--line)' }}
                >
                  {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                </span>
              ) : onPick ? (
                <ChevronRight className="size-5 shrink-0 text-(--muted)" />
              ) : null}
            </>
          );
          const cls = 'flex w-full items-center gap-3 rounded-[16px] bg-(--card-2) px-3.5 py-3 text-left';
          return onPick ? (
            <button
              key={s.id}
              type="button"
              aria-pressed={selected ? on : undefined}
              onClick={() => onPick(s.id)}
              className={`ca-press ${cls}`}
              style={on ? { boxShadow: '0 0 0 2px var(--accent)' } : undefined}
            >
              {body}
            </button>
          ) : (
            <div key={s.id} className={cls}>
              {body}
            </div>
          );
        })}
      </div>
      {selected ? (
        <PrimaryButton className="mt-3" onClick={onClose}>
          {t('customerApp.newOrder.variantsDone')}
        </PrimaryButton>
      ) : null}
    </BottomSheet>
  );
}
