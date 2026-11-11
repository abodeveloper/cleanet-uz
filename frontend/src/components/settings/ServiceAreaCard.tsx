import { MapPinned } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ChoiceRow, InfoCallout, SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import {
  SERVICE_AREA_OUTSIDE_MODES,
  SERVICE_AREA_RADIUS_KM,
  type ServiceAreaForm,
} from '@/modules/customers/service-area';

/**
 * Xizmat hududi — sex atrofidagi doira. Radius kiritilmaguncha hudud YO'Q
 * (tekshiruv ham, ogohlantirish ham). Xodimni to'smaydi: hududdan
 * tashqaridagi buyurtma ochilaveradi, tizim faqat aytadi. Mijoz kanali
 * (bot, Kabinet) uchun rejim shu yerda tanlanadi.
 */
export function ServiceAreaCard({
  value,
  onChange,
  hasWorkshopPoint,
}: {
  value: ServiceAreaForm | undefined;
  onChange: (next: ServiceAreaForm) => void;
  hasWorkshopPoint: boolean;
}) {
  const { t } = useTranslation();
  if (!value) return null;
  const K = 'settings.company.serviceArea';
  const on = value.radiusKm.trim() !== '' && Number(value.radiusKm) > 0;

  return (
    <Card>
      <SectionHeader icon={MapPinned} title={t(`${K}.title`)} description={t(`${K}.description`)} />
      <CardContent className="space-y-4">
        {!hasWorkshopPoint ? (
          <InfoCallout tone="warning">
            {t(`${K}.noWorkshop`)}{' '}
            <Link
              to="/settings?tab=company"
              className="font-medium underline underline-offset-2"
            >
              {t(`${K}.noWorkshopLink`)}
            </Link>
          </InfoCallout>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold">{t(`${K}.radius`)}</p>
            <p className="text-xs text-muted-foreground">
              {on ? t(`${K}.radiusOn`) : t(`${K}.radiusOff`)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              inputMode="numeric"
              min={SERVICE_AREA_RADIUS_KM.min}
              max={SERVICE_AREA_RADIUS_KM.max}
              step={1}
              placeholder="—"
              aria-label={t(`${K}.radius`)}
              className="h-10 w-24 text-right tabular-nums"
              value={value.radiusKm}
              onChange={(e) => onChange({ ...value, radiusKm: e.target.value })}
            />
            <span className="text-sm text-muted-foreground">km</span>
          </div>
        </div>

        {on ? (
          <div className="space-y-2">
            <p className="text-sm font-semibold">{t(`${K}.outsideTitle`)}</p>
            <div role="radiogroup" className="space-y-2">
              {SERVICE_AREA_OUTSIDE_MODES.map((mode) => (
                <ChoiceRow
                  key={mode}
                  checked={value.outside === mode}
                  title={t(`${K}.outside.${mode}`)}
                  hint={t(`${K}.outsideHint.${mode}`)}
                  onSelect={() => onChange({ ...value, outside: mode })}
                />
              ))}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
