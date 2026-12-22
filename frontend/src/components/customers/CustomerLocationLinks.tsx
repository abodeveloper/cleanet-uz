import { MapPin, Navigation, Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import {
  buildAddressSearchLink,
  buildPlaceLink,
  buildRouteLink,
  hasMapCoordinates,
  parseMapCoordinate,
} from '@/lib/map-utils';
import { useNavigationApp } from '@/modules/companies';
import { addressText } from '@/modules/customers/address-details';
import { pinNoteKey } from '@/modules/customers/pin-source';
import { cn } from '@/lib/utils';
import { mobileActionRowClass } from '@/components/common/mobile-actions';

type CustomerLocationLinksProps = {
  address?: string | null;
  addressDetails?: string | null;
  locationLat?: string | number | null;
  locationLng?: string | number | null;
  /**
   * Nuqta manbasi (`pin-source.ts`): qidiruvdan olingan nuqta TAXMINIY —
   * karta buni aytadi, aks holda haydovchi ko'cha o'rtasini uy deb borardi.
   */
  locationSource?: string | null;
  /** Haydovchi kartalarida navigatsiya tugmasini ajratib ko'rsatish */
  prominent?: boolean;
  /** Manzilni tahrirlash — navigatsiya qatori bilan birga */
  onEditLocation?: () => void;
  editLocationPending?: boolean;
  /**
   * Faqat manzil matni (sex qabuli, ombor): koordinata bu kartaga kelmaydi va
   * bu xodim mijozga bormaydi — «Koordinatasiz» ogohlantirishi yolg'on bo'lardi.
   */
  addressOnly?: boolean;
};

export function CustomerLocationLinks({
  address,
  addressDetails,
  locationLat,
  locationLng,
  locationSource,
  prominent = false,
  onEditLocation,
  editLocationPending = false,
  addressOnly = false,
}: CustomerLocationLinksProps) {
  const { t } = useTranslation();
  const app = useNavigationApp();
  const lat = parseMapCoordinate(locationLat);
  const lng = parseMapCoordinate(locationLng);
  // `lat/lng` torayishi uchun shu yerda tekshiramiz (hasMapCoordinates bilan bir xil).
  const hasCoords = lat != null && lng != null && hasMapCoordinates(locationLat, locationLng);
  const warnNoCoords = !hasCoords && !addressOnly;
  const hasAddress = Boolean(address?.trim());
  const hasActions = hasCoords || hasAddress || onEditLocation;
  const pinNote = pinNoteKey(locationSource, hasCoords);

  if (!hasAddress && !hasActions) return null;

  return (
    <div
      className={cn(
        'space-y-2.5 rounded-xl border p-3',
        !warnNoCoords
          ? 'border-border/60 bg-muted/20'
          : 'border-amber-300/70 bg-amber-50/40 dark:border-amber-800/50 dark:bg-amber-400/8',
      )}
    >
      {warnNoCoords ? (
        <Badge variant="warning">{t('customers.location.missingCoords')}</Badge>
      ) : null}
      {hasAddress ? (
        <div className="flex items-start gap-2 text-sm text-foreground/90">
          <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <span className="leading-snug">{addressText([address])}</span>
        </div>
      ) : null}
      {addressDetails?.trim() ? (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground/80">
            {t('customers.fields.addressDetails')}:
          </span>{' '}
          {addressText([addressDetails])}
        </p>
      ) : null}
      {warnNoCoords ? (
        <p className="text-xs text-amber-800 dark:text-amber-300">
          {t('customers.location.missingCoordsHint')}
        </p>
      ) : null}
      {pinNote ? (
        <p
          className={cn(
            'flex items-start gap-1.5 text-xs leading-snug',
            pinNote.tone === 'warn'
              ? 'font-medium text-amber-800 dark:text-amber-300'
              : 'text-muted-foreground',
          )}
        >
          <span
            aria-hidden
            className={cn(
              'mt-1 size-1.5 shrink-0 rounded-full',
              pinNote.tone === 'warn' ? 'bg-amber-500' : 'bg-emerald-500',
            )}
          />
          {t(pinNote.key)}
        </p>
      ) : null}

      {hasActions ? (
        <div className={cn(mobileActionRowClass, !hasAddress && 'pt-0')}>
          {hasCoords ? (
            <Button
              type="button"
              size="sm"
              variant={prominent ? 'default' : 'outline'}
              asChild
            >
              <a href={buildRouteLink(lat, lng, app)} target="_blank" rel="noreferrer">
                <Navigation className="size-4" />
                {t('customers.location.navigate')}
              </a>
            </Button>
          ) : null}
          {hasCoords || hasAddress ? (
            <Button type="button" size="sm" variant="outline" asChild>
              <a
                href={
                  hasCoords
                    ? buildPlaceLink(lat, lng, app)
                    : buildAddressSearchLink(address!, app)
                }
                target="_blank"
                rel="noreferrer"
              >
                {t('customers.location.openInMaps')}
              </a>
            </Button>
          ) : null}
          {onEditLocation ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={editLocationPending}
              onClick={onEditLocation}
            >
              <Pencil className="size-4" />
              {t('customers.location.edit')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
