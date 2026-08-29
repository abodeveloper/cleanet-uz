import { MapPin, Navigation, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import {
  buildMapLink,
  buildNavigationLink,
  parseMapCoordinate,
} from '@/lib/map-utils';
import { cn } from '@/lib/utils';
import { mobileActionRowClass } from '@/components/common/mobile-actions';

function buildAddressMapLink(address: string): string {
  return `https://maps.google.com/?q=${encodeURIComponent(address.trim())}`;
}

type CustomerLocationLinksProps = {
  address?: string | null;
  locationLat?: string | number | null;
  locationLng?: string | number | null;
  /** Haydovchi kartalarida navigatsiya tugmasini ajratib ko'rsatish */
  prominent?: boolean;
  /** Manzilni tahrirlash — navigatsiya qatori bilan birga */
  onEditLocation?: () => void;
  editLocationPending?: boolean;
};

export function CustomerLocationLinks({
  address,
  locationLat,
  locationLng,
  prominent = false,
  onEditLocation,
  editLocationPending = false,
}: CustomerLocationLinksProps) {
  const { t } = useTranslation();
  const lat = parseMapCoordinate(locationLat);
  const lng = parseMapCoordinate(locationLng);
  const hasCoords = lat != null && lng != null;
  const hasAddress = Boolean(address?.trim());
  const hasActions = hasCoords || hasAddress || onEditLocation;

  if (!hasAddress && !hasActions) return null;

  return (
    <div className="space-y-2.5 rounded-xl border border-border/60 bg-muted/20 p-3">
      {hasAddress ? (
        <div className="flex items-start gap-2 text-sm text-foreground/90">
          <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <span className="leading-snug">{address}</span>
        </div>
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
              <a href={buildNavigationLink(lat, lng)} target="_blank" rel="noreferrer">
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
                    ? buildMapLink(lat, lng)
                    : buildAddressMapLink(address!)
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
