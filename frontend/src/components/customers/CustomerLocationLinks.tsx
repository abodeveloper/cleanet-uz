import { MapPin, Navigation } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import {
  buildMapLink,
  buildNavigationLink,
  parseMapCoordinate,
} from '@/lib/map-utils';

type CustomerLocationLinksProps = {
  address?: string | null;
  locationLat?: string | number | null;
  locationLng?: string | number | null;
  /** Haydovchi kartalarida navigatsiya tugmasini ajratib ko'rsatish */
  prominent?: boolean;
};

export function CustomerLocationLinks({
  address,
  locationLat,
  locationLng,
  prominent = false,
}: CustomerLocationLinksProps) {
  const { t } = useTranslation();
  const lat = parseMapCoordinate(locationLat);
  const lng = parseMapCoordinate(locationLng);
  const hasCoords = lat != null && lng != null;

  if (!address?.trim() && !hasCoords) return null;

  return (
    <div className="space-y-2">
      {address?.trim() ? (
        <div className="flex items-start gap-2 text-sm text-muted-foreground">
          <MapPin className="mt-0.5 size-3.5 shrink-0" />
          <span>{address}</span>
        </div>
      ) : null}

      {hasCoords ? (
        <div className="flex flex-wrap gap-2">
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
          <Button type="button" size="sm" variant="outline" asChild>
            <a href={buildMapLink(lat, lng)} target="_blank" rel="noreferrer">
              {t('customers.location.openInMaps')}
            </a>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
