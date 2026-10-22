import { useState } from 'react';
import { Archive, ArrowLeft, Loader2 } from 'lucide-react';
import {
  useArchiveVehicle,
  useSaveVehicle,
  type Vehicle,
} from '@/modules/driver-tracking';
import { ConfirmDialog } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslation } from '@/i18n';

/**
 * O'ng panel — mashina qo'shish / tahrirlash. Haydovchi bu yerda YO'Q:
 * u mashinaning xususiyati emas, kun ichida almashadi — mashina panelidagi
 * «Almashtirish» bilan jurnalga yoziladi.
 * Panel mashina tanlangandan
 * KEYIN ochiladi (`key` bilan qayta yaratiladi), shuning uchun maydonlar
 * har doim o'sha mashina bilan to'ladi.
 */
export function VehicleFormPanel({
  vehicle,
  onCancel,
  onSaved,
  onArchived,
}: {
  vehicle: Vehicle | null;
  onCancel: () => void;
  onSaved: (vehicle: Vehicle) => void;
  onArchived: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveVehicle();
  const archive = useArchiveVehicle();
  const [name, setName] = useState(vehicle?.name ?? '');
  const [plate, setPlate] = useState(vehicle?.plateNumber ?? '');
  const [trackerId, setTrackerId] = useState(vehicle?.tracker?.uniqueId ?? '');
  const [simPhone, setSimPhone] = useState(vehicle?.tracker?.simPhone ?? '');
  const [confirmArchive, setConfirmArchive] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    save.mutate(
      {
        id: vehicle?.id ?? null,
        input: {
          name: name.trim(),
          plateNumber: plate.trim() || null,
          trackerId: trackerId.trim() || null,
          simPhone: trackerId.trim() ? simPhone.trim() || null : null,
        },
      },
      { onSuccess: onSaved },
    );
  };

  return (
    <form onSubmit={submit} className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border/60 px-2 py-2.5">
        <Button type="button" variant="ghost" size="icon" onClick={onCancel} aria-label={t('common.actions.back')}>
          <ArrowLeft className="size-4" />
        </Button>
        <p className="font-semibold">{vehicle ? t('vehicles.editTitle') : t('vehicles.add')}</p>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <Field label={t('vehicles.name')}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('vehicles.namePlaceholder')}
            maxLength={80}
            autoFocus
          />
        </Field>
        <Field label={t('vehicles.plate')}>
          <Input
            value={plate}
            onChange={(e) => setPlate(e.target.value.toUpperCase())}
            placeholder={t('vehicles.platePlaceholder')}
            maxLength={20}
            className="font-mono"
          />
        </Field>

        {/* Tracker IXTIYORIY — trackersiz mashina oddiy holat. */}
        <div className="space-y-4 rounded-xl border border-border/60 p-3.5">
          <div>
            <p className="text-sm font-semibold">{t('vehicles.trackerSection')}</p>
            <p className="text-xs text-muted-foreground">{t('vehicles.trackerSectionHint')}</p>
          </div>
          <Field label={t('vehicles.trackerId')} hint={t('vehicles.trackerIdHint')}>
            <Input
              value={trackerId}
              onChange={(e) => setTrackerId(e.target.value)}
              placeholder={t('vehicles.trackerIdPlaceholder')}
              maxLength={40}
              inputMode="numeric"
              className="font-mono"
            />
          </Field>
          {trackerId.trim() ? (
            <Field label={t('vehicles.simPhone')} hint={t('vehicles.simPhoneHint')}>
              <Input
                value={simPhone}
                onChange={(e) => setSimPhone(e.target.value)}
                placeholder="+998 90 123 45 67"
                maxLength={30}
                inputMode="tel"
                className="font-mono"
              />
            </Field>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-border/60 p-3">
        {vehicle ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setConfirmArchive(true)}
            aria-label={t('vehicles.archive')}
            title={t('vehicles.archive')}
          >
            <Archive className="size-4" />
          </Button>
        ) : null}
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="outline" onClick={onCancel} disabled={save.isPending}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="submit" disabled={!name.trim() || save.isPending}>
            {save.isPending && <Loader2 className="size-4 animate-spin" />}
            {t('common.actions.save')}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmArchive}
        onOpenChange={setConfirmArchive}
        title={t('vehicles.archiveConfirm.title', { name: vehicle?.name ?? '' })}
        description={t('vehicles.archiveConfirm.description')}
        isLoading={archive.isPending}
        confirmLabel={t('vehicles.archive')}
        confirmVariant="default"
        onConfirm={() =>
          vehicle &&
          archive.mutate(vehicle.id, {
            onSuccess: () => {
              setConfirmArchive(false);
              onArchived();
            },
          })
        }
      />
    </form>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
