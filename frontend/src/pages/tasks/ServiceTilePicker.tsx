import { useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  groupServiceTiles,
  pickAvailable,
  pickOfService,
  serviceForPick,
  serviceTitle,
  tileOfService,
  type ServiceTile,
  type TilePick,
} from './service-tiles';

const EMPTY: TilePick = { size: '', type: '' };

/**
 * Haydovchining xizmat tanlovi: buyum plitkasi → o'lcham → turi. Tanlangach
 * ixcham qatorga yig'iladi («Gilam · Oddiy» + «O'zgartirish»). Plitka —
 * xizmat sozlamalaridagi `ItemKindPicker` bilan bir xil; tugmalar — sana
 * filtridagi `DateRangeChips` bilan bir xil (yangi UI qism yo'q).
 */
export function ServiceTilePicker({
  services,
  value,
  onChange,
  priceLabel,
  disabled,
}: {
  services: OrderFormService[];
  value: string;
  onChange: (serviceId: string) => void;
  /** Ixcham qatordagi narx, masalan «15 000 so'm / m²». */
  priceLabel?: string | null;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const tiles = useMemo(() => groupServiceTiles(services), [services]);
  const chosen = services.find((s) => s.id === value);
  const [open, setOpen] = useState(!chosen);
  const [tileKey, setTileKey] = useState(() => (value ? tileOfService(tiles, value)?.key : undefined));
  const [pick, setPick] = useState<TilePick>(() => (chosen ? pickOfService(chosen) : EMPTY));
  const tile = tiles.find((x) => x.key === tileKey);

  const finish = (next: ServiceTile, nextPick: TilePick) => {
    const service = serviceForPick(next, nextPick);
    if (!service) return;
    onChange(service.id);
    setOpen(false);
  };

  const chooseTile = (next: ServiceTile) => {
    setTileKey(next.key);
    setPick(EMPTY);
    finish(next, EMPTY);
  };

  const choose = (axis: keyof TilePick, v: string) => {
    if (!tile) return;
    const nextPick = { ...pick, [axis]: v };
    // Boshqa o'qdagi tanlov bu bilan mos kelmasa — o'sha tanlov tozalanadi.
    const otherAxis = axis === 'size' ? 'type' : 'size';
    if (nextPick[otherAxis] && !pickAvailable(tile, otherAxis, nextPick[otherAxis], nextPick)) {
      nextPick[otherAxis] = '';
    }
    setPick(nextPick);
    finish(tile, nextPick);
  };

  if (chosen && !open) {
    const chosenTile = tileOfService(tiles, chosen.id);
    return (
      <div className="flex min-w-0 items-center gap-3">
        <ServiceArt flat name={chosenTile?.name ?? chosen.name} kind={chosen.itemKind} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium break-words">{serviceTitle(chosen)}</p>
          {priceLabel ? <p className="text-xs text-muted-foreground">{priceLabel}</p> : null}
        </div>
        {/* Faqat belgi: haydovchi kartasi tor — yozuv nomni ikki qatorga bo'lib yuborardi. */}
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-9 shrink-0"
          disabled={disabled}
          onClick={() => setOpen(true)}
          aria-label={t('tasks.pickup.changeService')}
          title={t('tasks.pickup.changeService')}
        >
          <Pencil />
        </Button>
      </div>
    );
  }

  const chipRow = (axis: keyof TilePick, label: string, options: string[]) =>
    options.length ? (
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label className="text-xs">{label}</Label>
        <div className="flex flex-wrap gap-2">
          {options.map((o) => (
            <Button
              key={o}
              type="button"
              size="sm"
              variant={pick[axis] === o ? 'default' : 'outline'}
              aria-pressed={pick[axis] === o}
              // Faqat turi o'chadi (o'lchamga yo'q tur). O'lcham doim bosiladi —
              // mos kelmagan tur `choose`da tozalanadi.
              disabled={
                disabled ||
                (axis === 'type' && !!pick.size && !pickAvailable(tile!, axis, o, pick))
              }
              onClick={() => choose(axis, o)}
            >
              {o}
            </Button>
          ))}
        </div>
      </div>
    ) : null;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label className="text-xs">{t('tasks.pickup.pickItem')}</Label>
        {/* Telefonda 3 ustun: 4 tasida «Yumshoq o'yinchoq» so'z o'rtasidan bo'linardi. */}
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {tiles.map((x) => {
            const on = x.key === tileKey;
            return (
              <button
                key={x.key}
                type="button"
                aria-pressed={on}
                disabled={disabled}
                onClick={() => chooseTile(x)}
                className={cn(
                  'flex min-w-0 flex-col items-center gap-1 rounded-lg border p-1.5 text-center transition-colors',
                  on ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:bg-muted/50',
                )}
              >
                <ServiceArt flat name={x.name} kind={x.kind} size={44} />
                <span className="w-full text-xs leading-tight text-foreground [overflow-wrap:normal]">
                  {x.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {tile && tile.services.length > 1 ? (
        <>
          {chipRow('size', t('tasks.pickup.pickSize'), tile.sizes)}
          {chipRow('type', t('tasks.pickup.pickType'), tile.types)}
        </>
      ) : null}
    </div>
  );
}
