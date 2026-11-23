import { useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { hasMapCoordinates, parseMapCoordinate } from '@/lib/map-utils';
import { addressHeadline, osmTileOf } from '@/modules/customers/address-details';
import type { TrackerFix } from '@/modules/customers/here-position';
import { MapPickDialog } from './MapPickDialog';

type PinForm = { address?: string; locationLat?: number; locationLng?: number };

/**
 * Haydovchi mijoz eshigida aniq joyni belgilaydi — «Buyurtma ochish» bilan
 * BIR XIL xarita oynasi (markazdagi nuqta), ichida «Shu yerda turibman»
 * (telefon + mashina trackeri, `pickHerePosition`). Ilgari bu yerda eski
 * kichik xarita turardi.
 */
export function DriverPinField({
  hereLabel,
  hereHint,
  vehiclePosition,
}: {
  hereLabel: string;
  hereHint: string;
  vehiclePosition?: () => Promise<TrackerFix | null>;
}) {
  const { t } = useTranslation();
  const form = useFormContext<PinForm>();
  const address = (useWatch({ control: form.control, name: 'address' }) as string | undefined) ?? '';
  const lat = parseMapCoordinate(useWatch({ control: form.control, name: 'locationLat' }) as number | undefined);
  const lng = parseMapCoordinate(useWatch({ control: form.control, name: 'locationLng' }) as number | undefined);
  const hasPin = hasMapCoordinates(lat, lng);
  const [open, setOpen] = useState(false);
  const tile = hasPin ? osmTileOf(lat!, lng!) : null;
  const head = addressHeadline(address);

  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3.5 rounded-2xl border border-border/70 bg-muted/25 p-3 text-left transition-colors hover:bg-muted/40"
      >
        <span className="relative h-[72px] w-24 shrink-0 overflow-hidden rounded-xl bg-[#e3ebe1]">
          {tile ? (
            <img
              src={tile.url}
              alt=""
              className="pointer-events-none absolute max-w-none"
              style={{ width: 256, height: 256, left: 48 - tile.dx, top: 36 - tile.dy }}
            />
          ) : (
            <MapPin className="absolute left-1/2 top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 text-muted-foreground" />
          )}
          {tile ? (
            <span className="absolute left-1/2 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-primary shadow" />
          ) : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-[15px] font-bold', !head.title && 'text-muted-foreground')}>
            {head.title || t('operatorCall.addr.noText')}
          </span>
          {head.sub ? <span className="block truncate text-sm text-muted-foreground">{head.sub}</span> : null}
          {hasPin ? null : (
            <span className="mt-1 block text-xs text-muted-foreground">{t('operatorCall.addr.noPin')}</span>
          )}
        </span>
      </button>
      <Button type="button" className="h-11 w-full" onClick={() => setOpen(true)}>
        <MapPin className="size-4" />
        {hasPin ? t('operatorCall.addr.changeOnMap') : t('operatorCall.addr.pickOnMap')}
      </Button>
      {open ? (
        <MapPickDialog
          initial={hasPin ? { lat: lat!, lng: lng! } : null}
          here={{ label: hereLabel, hint: hereHint, vehiclePosition }}
          onClose={() => setOpen(false)}
          onPick={(p) => {
            form.setValue('locationLat', p.lat, { shouldDirty: true });
            form.setValue('locationLng', p.lng, { shouldDirty: true });
            if (p.address) form.setValue('address', p.address, { shouldDirty: true });
            setOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
