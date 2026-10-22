import { ArrowLeft, Archive, Loader2, RotateCcw } from 'lucide-react';
import { useArchivedVehicles, useRestoreVehicle } from '@/modules/driver-tracking';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useFormatDate, useTranslation } from '@/i18n';

/**
 * Arxivdagi mashinalar (sotilgan, ishdan chiqqan). O'chirilmagan — yo'l va
 * haydovchilar tarixi qoladi; adashib arxivlangani qaytariladi.
 */
export function VehicleArchivePanel({ canEdit, onBack }: { canEdit: boolean; onBack: () => void }) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const { data = [], isLoading } = useArchivedVehicles(true);
  const restore = useRestoreVehicle();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border/60 px-2 py-2.5">
        <Button type="button" variant="ghost" size="icon" onClick={onBack} aria-label={t('common.actions.back')}>
          <ArrowLeft className="size-4" />
        </Button>
        <p className="font-semibold">{t('vehicles.archiveTitle')}</p>
      </div>
      {isLoading ? (
        <LoadingState bare />
      ) : data.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
          <Archive className="size-6 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{t('vehicles.archiveEmpty')}</p>
        </div>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-border/50 overflow-y-auto">
          {data.map((v) => (
            <li key={v.id} className="flex items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="truncate text-sm font-semibold">{v.name}</span>
                  {v.plateNumber ? (
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{v.plateNumber}</span>
                  ) : null}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {t('vehicles.archivedOn', { date: formatDateAbsolute(v.archivedAt!) })}
                </span>
              </span>
              {canEdit ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => restore.mutate(v.id)}
                  disabled={restore.isPending}
                >
                  {restore.isPending && restore.variables === v.id ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="size-3.5" />
                  )}
                  {t('vehicles.restore')}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
