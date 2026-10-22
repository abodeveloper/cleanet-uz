import { useState } from 'react';
import { ArrowLeft, Car, Check, Copy, Loader2, Pencil, Radio } from 'lucide-react';
import {
  minutesSince,
  sinoTrackCommands,
  useVehicleTrackerSetup,
  vehicleSpeedKmh,
  type Vehicle,
  type VehicleDayHistory,
} from '@/modules/driver-tracking';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { appToast } from '@/lib/app-toast';
import { cn } from '@/lib/utils';
import { useFormatDate, useTranslation } from '@/i18n';
import { VehicleDriverSection } from './VehicleDriverSection';
import { VEHICLE_BG } from './vehicle-marker';
import { agoText, vehicleStatus } from './vehicle-status';

const timeFmt = new Intl.DateTimeFormat('uz-UZ', {
  timeZone: 'Asia/Tashkent',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * O'ng panel — bitta mashina. Signal kelmagan bo'lsa panelning asosiy
 * ishi — trackerni ulash (qadamlar shu yerda, tepada). Signal kelgach:
 * holat bitta jumla, to'rtta raqam, haydovchi va qurilma.
 */
export function VehicleDetailPanel({
  vehicle,
  now,
  history,
  canEdit,
  canAssign,
  onBack,
  onEdit,
}: {
  vehicle: Vehicle;
  now: number;
  history: VehicleDayHistory | undefined;
  canEdit: boolean;
  /** Haydovchini almashtirish — mashinani ko'radigan hamma (operator ham). */
  canAssign: boolean;
  onBack: () => void;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute, formatDateTime } = useFormatDate();
  const status = vehicleStatus(t, vehicle, now);
  const last = vehicle.last;
  const tracker = vehicle.tracker;
  const connected = Boolean(tracker && last);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border/60 px-2 py-2.5">
        <Button type="button" variant="ghost" size="icon" onClick={onBack} aria-label={t('common.actions.back')}>
          <ArrowLeft className="size-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold leading-tight">{vehicle.name}</p>
          {vehicle.plateNumber ? (
            <p className="font-mono text-xs text-muted-foreground">{vehicle.plateNumber}</p>
          ) : null}
        </div>
        {canEdit ? (
          <Button type="button" variant="ghost" size="icon" onClick={onEdit} aria-label={t('common.actions.edit')}>
            <Pencil className="size-4" />
          </Button>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-xl text-white',
              VEHICLE_BG[status.state],
            )}
          >
            <Car className="size-5" />
          </span>
          <div className="min-w-0">
            <p className={cn('text-lg font-semibold leading-snug', status.attention && 'text-amber-600')}>
              {status.short}
            </p>
            {last ? (
              <p className="text-xs text-muted-foreground">
                {t('vehicles.lastSignal', {
                  time: timeFmt.format(new Date(last.recordedAt)),
                  ago: agoText(t, minutesSince(last.recordedAt, now)),
                })}
              </p>
            ) : null}
          </div>
        </div>

        {/* Signal bor — raqamlar; tracker bor, signal yo'q — ulash qadamlari;
            trackersiz — oddiy holat, tinch izoh (diqqat EMAS). */}
        {connected && last ? (
          <div className="grid grid-cols-2 gap-2">
            <Stat label={t('vehicles.stat.speed')} value={`${vehicleSpeedKmh(last)} ${t('vehicles.kmh')}`} />
            <Stat
              label={t('vehicles.stat.today')}
              value={`${String(history?.distanceKm ?? 0).replace('.', ',')} km`}
            />
            <Stat
              label={t('vehicles.stat.engine')}
              value={
                last.ignition == null
                  ? '—'
                  : last.ignition
                    ? t('vehicles.engine.on')
                    : t('vehicles.engine.off')
              }
            />
            <Stat label={t('vehicles.stat.signal')} value={timeFmt.format(new Date(last.recordedAt))} />
          </div>
        ) : tracker ? (
          <SetupSteps simPhone={tracker.simPhone} />
        ) : (
          <InfoCallout tone="info" icon={Radio} title={t('vehicles.noTracker.title')}>
            <span className="block">{t('vehicles.noTracker.text')}</span>
            {canEdit ? (
              <Button type="button" size="sm" variant="outline" className="mt-2" onClick={onEdit}>
                {t('vehicles.noTracker.add')}
              </Button>
            ) : null}
          </InfoCallout>
        )}

        <VehicleDriverSection vehicle={vehicle} history={history} canAssign={canAssign} />

        <Section title={t('vehicles.device')}>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t('vehicles.trackerId')}</dt>
              <dd className={tracker ? 'font-mono' : 'text-muted-foreground'}>
                {tracker?.uniqueId ?? t('vehicles.noTracker.short')}
              </dd>
            </div>
            {tracker?.simPhone ? (
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{t('vehicles.simPhone')}</dt>
                <dd className="font-mono">{tracker.simPhone}</dd>
              </div>
            ) : null}
            {tracker && (tracker.lastMessageAt || tracker.offlineSince) ? (
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{t('vehicles.health.link')}</dt>
                <dd className={tracker.offlineSince ? 'text-amber-600' : undefined}>
                  {tracker.offlineSince
                    ? t('vehicles.health.offlineSince', { time: formatDateTime(tracker.offlineSince) })
                    : t('vehicles.health.online', { time: formatDateTime(tracker.lastMessageAt!) })}
                </dd>
              </div>
            ) : null}
            {tracker?.batteryLevel != null ? (
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{t('vehicles.health.battery')}</dt>
                <dd className={tracker.batteryLevel < 20 ? 'text-amber-600' : undefined}>
                  {Math.round(tracker.batteryLevel)}%
                </dd>
              </div>
            ) : null}
            {tracker?.powerCutAt ? (
              // Quvvat uzilishi — kimdir trackerni o'chirgan bo'lishi mumkin; yashirilmaydi.
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{t('vehicles.health.powerCut')}</dt>
                <dd className="text-amber-600">{formatDateTime(tracker.powerCutAt)}</dd>
              </div>
            ) : null}
            {tracker ? (
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{t('vehicles.installedAt')}</dt>
                <dd>{formatDateAbsolute(tracker.installedAt)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t('vehicles.plate')}</dt>
              <dd className="font-mono">{vehicle.plateNumber ?? '—'}</dd>
            </div>
          </dl>
        </Section>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted/50 px-3 py-2.5">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-base font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5 border-t border-border/60 pt-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      {children}
    </section>
  );
}

/** Trackerni ulash — signal kelguncha. Panel 10 s da yangilanadi, signal kelsa o'zi yo'qoladi. */
/**
 * Trackerni ulash — tracker ID kiritilgan, signal hali yo'q. Panel 10 s da
 * yangilanadi, signal kelsa karta o'zi yo'qoladi.
 */
function SetupSteps({ simPhone }: { simPhone: string | null }) {
  const { t } = useTranslation();
  const { data: setup } = useVehicleTrackerSetup(true);
  if (setup && (!setup.configured || !setup.host)) {
    return <InfoCallout tone="warning">{t('vehicles.serverNotReady')}</InfoCallout>;
  }
  const cmd = setup?.host ? sinoTrackCommands(setup.host, setup.port) : null;
  return (
    <div className="space-y-4 rounded-xl border border-border/70 bg-muted/30 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Radio className="size-4 text-primary" />
        {t('vehicles.setup.title')}
      </p>
      <ol className="space-y-3.5 text-sm">
        <Step n={1} done>
          {t('vehicles.setup.idDone')}
        </Step>
        <Step n={2}>{t('vehicles.setup.sim')}</Step>
        <Step n={3}>
          <span className="block">
            {simPhone ? t('vehicles.setup.smsTo', { phone: simPhone }) : t('vehicles.setup.sms')}
          </span>
          {cmd ? <CommandLine value={cmd.server} /> : null}
          {cmd ? (
            <span className="block text-xs text-muted-foreground">
              {t('vehicles.setup.noSignal')} <code className="font-mono">{cmd.apn}</code>
            </span>
          ) : null}
        </Step>
        <Step n={4}>
          <span className="inline-flex items-center gap-2">
            <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
            {t('vehicles.setup.wait')}
          </span>
        </Step>
      </ol>
      {setup?.host ? (
        <p className="text-xs text-muted-foreground">
          {t('vehicles.setup.otherModel', { host: setup.host, port: setup.port })}
        </p>
      ) : null}
    </div>
  );
}

function Step({ n, done, children }: { n: number; done?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
          done ? 'bg-primary text-primary-foreground' : 'bg-foreground/10 text-foreground',
        )}
      >
        {done ? <Check className="size-3.5" /> : n}
      </span>
      <span className="min-w-0 flex-1 space-y-2 pt-0.5">{children}</span>
    </li>
  );
}

function CommandLine({ value }: { value: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      appToast.error(t('vehicles.copyFailed'));
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="block w-full rounded-lg border border-border/70 bg-card px-3 py-2 text-left transition-colors hover:bg-muted/50"
    >
      {/* Buyruq TO'LIQ ko'rinsin — kesilgan IP bilan SMS yuborib bo'lmaydi. */}
      <code className="block break-all font-mono text-sm font-semibold">{value}</code>
      <span className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        {copied ? t('vehicles.copied') : t('common.actions.copy')}
      </span>
    </button>
  );
}
