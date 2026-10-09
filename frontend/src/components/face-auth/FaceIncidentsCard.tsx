import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { InfoCallout, LoadingState } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsTrigger,
} from '@/components/common/segment-tabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { cn } from '@/lib/utils';
import {
  faceAuthApi,
  type FaceAttemptFrame,
  type FaceIncident,
  type FaceIncidentView,
} from '@/modules/face-auth';
import { parseDevice } from '@/modules/sessions/session-device';
import { sessionsApi } from '@/modules/sessions/sessions.api';

const INCIDENTS_KEY = ['face-auth', 'incidents'] as const;

/** Sabab kaliti — noma'lum kod bo'lsa umumiy matn (xom kod chiqmasin). */
const KNOWN_REASONS = new Set(['frames_mismatch', 'spoof', 'face_mismatch']);
function reasonKey(reason: string) {
  return `faceLogin.incidents.reasons.${KNOWN_REASONS.has(reason) ? reason : 'other'}`;
}

/**
 * «Yuz tasdiqlanmagan urinishlar» — jurnal emas, ISH NAVBATI.
 *
 * Rad etishlarning aksariyati xodimning o'zi, shuning uchun:
 * - bitta akkauntga yaqin urinishlar BITTA hodisa (backend birlashtiradi);
 * - keyin yuz bilan kirilgan va kadrdagi odam o'sha bo'lsa hodisa o'zi
 *   yopiladi — navbatga tushmaydi;
 * - odatiy bo'lim faqat qaror kutayotganlar, hal qilinganlar «Tarix»da.
 * Avval XULOSA so'z bilan, keyin ro'yxat.
 */
export function FaceIncidentsCard({
  openId,
  onOpenChange,
}: {
  /** Ochiq hodisa (`?incident=` — xabardan kelganda). */
  openId: string | null;
  onOpenChange: (id: string | null) => void;
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<FaceIncidentView>('open');
  const query = useQuery({
    queryKey: [...INCIDENTS_KEY, view],
    queryFn: () => faceAuthApi.incidents(view),
  });

  const counts = query.data?.counts ?? { open: 0, closed: 0 };
  const items = query.data?.items ?? [];
  const waiting = counts.open > 0;

  return (
    <Card>
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl',
              waiting
                ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
            )}
          >
            {waiting ? <ShieldAlert className="size-5" /> : <ShieldCheck className="size-5" />}
          </span>
          <div className="min-w-0 space-y-0.5">
            <p className="text-base font-semibold">{t('faceLogin.incidents.title')}</p>
            <p className="text-sm text-muted-foreground">
              {query.isLoading
                ? t('common.loading')
                : waiting
                  ? t('faceLogin.incidents.summaryWaiting', { count: counts.open })
                  : t('faceLogin.incidents.summaryClear')}
            </p>
          </div>
        </div>

        {counts.open + counts.closed > 0 && (
          <Tabs value={view} onValueChange={(v) => setView(v as FaceIncidentView)}>
            <TabsList className={cn(segmentTabsList, 'rounded-xl bg-muted/40 p-1 sm:flex-row')}>
              <TabsTrigger value="open" className={segmentTabsTrigger}>
                {t('faceLogin.incidents.tabs.open')}
                <span className={segmentTabsCountBadge}>{counts.open}</span>
              </TabsTrigger>
              <TabsTrigger value="closed" className={segmentTabsTrigger}>
                {t('faceLogin.incidents.tabs.closed')}
                <span className={segmentTabsCountBadge}>{counts.closed}</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        {query.isLoading ? (
          <LoadingState bare />
        ) : items.length > 0 ? (
          <ul className="divide-y divide-border/60 rounded-xl border border-border/60">
            {items.map((incident) => (
              <IncidentRow
                key={incident.id}
                incident={incident}
                onOpen={() => onOpenChange(incident.id)}
              />
            ))}
          </ul>
        ) : view === 'open' && counts.closed === 0 ? null : (
          <p className="rounded-xl bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">
            {t(view === 'open' ? 'faceLogin.incidents.emptyOpen' : 'faceLogin.incidents.emptyClosed')}
          </p>
        )}

        <p className="text-xs leading-relaxed text-muted-foreground">
          {t('faceLogin.incidents.howItWorks')}
        </p>
      </CardContent>

      {openId && (
        <IncidentDialog incidentId={openId} onClose={() => onOpenChange(null)} />
      )}
    </Card>
  );
}

/** Hodisa natijasi so'z bilan — kim, qanday hal qildi. */
function useResolutionText() {
  const { t } = useTranslation();
  return (i: FaceIncident) => {
    if (i.status === 'open') return null;
    if (i.resolution === 'passed_same_challenge' || i.resolution === 'passed_later') {
      return t('faceLogin.incidents.resolution.auto');
    }
    return i.resolvedByName
      ? t('faceLogin.incidents.resolution.manual', { name: i.resolvedByName })
      : null;
  };
}

function incidentFacts(
  i: FaceIncident,
  t: (k: string, p?: Record<string, string | number>) => string,
  formatDateTime: (v: string) => string,
) {
  const device = parseDevice(i.userAgent);
  const deviceLabel = [device.browser, device.os].filter(Boolean).join(' · ');
  return [
    formatDateTime(i.lastAt),
    i.attemptCount > 1 ? t('faceLogin.incidents.attempts', { count: i.attemptCount }) : null,
    t(reasonKey(i.reason)),
    i.ipAddress ? `IP ${i.ipAddress}` : null,
    deviceLabel || null,
  ]
    .filter(Boolean)
    .join(' · ');
}

const KNOWN_RISKS = new Set(['face_unlike', 'photo_of_employee', 'many_accounts', 'unknown_device']);

/** Xavf sabablari so'z bilan — «nega shubhali?» degan savolga javob. */
function RiskReasons({ incident }: { incident: FaceIncident }) {
  const { t } = useTranslation();
  const reasons = incident.riskReasons.filter((r) => KNOWN_RISKS.has(r));
  if (reasons.length === 0) return null;
  return (
    <p
      className={cn(
        'text-xs',
        incident.riskLevel === 'high' && incident.status === 'open'
          ? 'font-medium text-red-600 dark:text-red-400'
          : 'text-muted-foreground',
      )}
    >
      {reasons.map((r) => t(`faceLogin.incidents.risk.reasons.${r}`)).join(' · ')}
    </p>
  );
}

function IncidentRow({ incident, onOpen }: { incident: FaceIncident; onOpen: () => void }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const resolutionText = useResolutionText()(incident);
  const open = incident.status === 'open';

  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-sm font-medium">
            {incident.userName ?? t('faceLogin.incidents.unknownUser')}
          </span>
          {open && incident.riskLevel === 'high' && (
            <Badge variant="danger">{t('faceLogin.incidents.risk.high')}</Badge>
          )}
          {incident.status === 'employee' && (
            <Badge variant="muted">{t('faceLogin.incidents.status.employee')}</Badge>
          )}
          {incident.status === 'intruder' && (
            <Badge variant="danger">{t('faceLogin.incidents.status.intruder')}</Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {incidentFacts(incident, t, formatDateTime)}
        </p>
        <RiskReasons incident={incident} />
        {resolutionText && (
          <p className="text-xs text-muted-foreground">{resolutionText}</p>
        )}
      </div>
      {/* «Xodimning o'zi» hodisasida kadr yo'q — ochadigan narsa ham yo'q. */}
      {(open || incident.hasPhotos) && (
        <Button
          type="button"
          size="sm"
          variant={open ? 'default' : 'outline'}
          className="shrink-0"
          onClick={onOpen}
        >
          {t(open ? 'faceLogin.incidents.review' : 'faceLogin.incidents.view')}
        </Button>
      )}
    </li>
  );
}

/**
 * Hodisa oynasi: kiritilgan yuz | urinish kadrlari — yonma-yon; bir nechta
 * urinish bo'lsa varaqlanadi. Ochiq hodisada ikki qaror, «Begona» dan
 * keyin — keyingi qadamlar (qurilmalardan chiqarish, parol).
 */
function IncidentDialog({
  incidentId,
  onClose,
}: {
  incidentId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const queryClient = useQueryClient();
  const [index, setIndex] = useState<number | null>(null);

  const detail = useQuery({
    queryKey: [...INCIDENTS_KEY, 'detail', incidentId],
    queryFn: () => faceAuthApi.incident(incidentId),
    retry: false,
  });

  const resolve = useMutation({
    mutationFn: (verdict: 'employee' | 'intruder') =>
      faceAuthApi.resolveIncident(incidentId, verdict),
    onSuccess: (data, verdict) => {
      queryClient.setQueryData([...INCIDENTS_KEY, 'detail', incidentId], data);
      void queryClient.invalidateQueries({ queryKey: INCIDENTS_KEY });
      if (verdict === 'employee') {
        appToast.success('faceLogin.incidents.toast.employee');
        onClose();
      }
    },
    onError: appToast.fromError,
  });

  const revokeAll = useMutation({
    mutationFn: (userId: string) => sessionsApi.revokeAllOfUser(userId),
    onSuccess: (data) =>
      appToast.success('sessions.toast.revokedMany', { count: data.revoked }),
    onError: appToast.fromError,
  });

  useEffect(() => {
    if (detail.isError) {
      appToast.error(t('faceLogin.incidents.notFound'));
      onClose();
    }
  }, [detail.isError, onClose, t]);

  const incident = detail.data;
  const attempts = incident?.attempts ?? [];
  // Oxirgi kadrli urinish — odatda eng aniq dalil.
  const lastWithPhotos = Math.max(
    0,
    attempts.map((a) => a.hasPhotos).lastIndexOf(true),
  );
  const current = attempts[index ?? lastWithPhotos];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        {!incident ? (
          <div className="flex justify-center py-16">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>
                {t('faceLogin.incidents.dialogTitle', {
                  name: incident.userName ?? t('faceLogin.incidents.unknownUser'),
                })}
              </DialogTitle>
              <DialogDescription>
                {incidentFacts(incident, t, formatDateTime)}
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-4">
              {attempts.length > 1 && (
                <div className="flex items-center justify-between gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={(index ?? lastWithPhotos) === 0}
                    onClick={() => setIndex((index ?? lastWithPhotos) - 1)}
                    aria-label={t('faceLogin.incidents.prev')}
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    {t('faceLogin.incidents.attemptOf', {
                      n: (index ?? lastWithPhotos) + 1,
                      total: attempts.length,
                    })}
                    {current ? ` · ${formatDateTime(current.createdAt)}` : ''}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={(index ?? lastWithPhotos) >= attempts.length - 1}
                    onClick={() => setIndex((index ?? lastWithPhotos) + 1)}
                    aria-label={t('faceLogin.incidents.next')}
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <PhotoTile
                  label={t('faceLogin.incidents.enrolled')}
                  queryKey={['face-auth', 'photo', incident.userId]}
                  load={() => faceAuthApi.photo(incident.userId)}
                  highlight={false}
                />
                {(['front', 'action'] as FaceAttemptFrame[]).map((frame) => (
                  <PhotoTile
                    key={`${current?.id}-${frame}`}
                    label={t(`faceLogin.incidents.frames.${frame}`)}
                    queryKey={['face-auth', 'attempt', current?.id, frame]}
                    load={
                      current?.hasPhotos
                        ? () => faceAuthApi.attemptPhoto(current.id, frame)
                        : null
                    }
                    highlight
                  />
                ))}
              </div>

              {current && !current.hasPhotos && (
                <InfoCallout tone="info">{t('faceLogin.incidents.noPhotos')}</InfoCallout>
              )}

              {incident.status === 'open' && incident.riskLevel === 'high' && (
                <InfoCallout tone="warning" title={t('faceLogin.incidents.risk.highTitle')}>
                  <RiskReasons incident={incident} />
                </InfoCallout>
              )}

              {incident.status === 'open' && (
                <InfoCallout tone="primary">{t('faceLogin.incidents.decideHint')}</InfoCallout>
              )}

              {incident.status === 'intruder' && (
                <InfoCallout tone="warning" title={t('faceLogin.incidents.intruderTitle')}>
                  <div className="space-y-3">
                    <p>{t('faceLogin.incidents.intruderSteps')}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={revokeAll.isPending || revokeAll.isSuccess}
                        onClick={() => revokeAll.mutate(incident.userId)}
                      >
                        {t('faceLogin.incidents.revokeSessions')}
                      </Button>
                      <Button type="button" size="sm" variant="outline" asChild>
                        <Link to={`/users/${incident.userId}`}>
                          {t('faceLogin.incidents.changePassword')}
                        </Link>
                      </Button>
                    </div>
                  </div>
                </InfoCallout>
              )}
            </DialogBody>
            {incident.status === 'open' && (
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={resolve.isPending}
                  onClick={() => resolve.mutate('employee')}
                >
                  {t('faceLogin.incidents.markEmployee')}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={resolve.isPending}
                  onClick={() => resolve.mutate('intruder')}
                >
                  {t('faceLogin.incidents.markIntruder')}
                </Button>
              </DialogFooter>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Bitta rasm — token bilan blob bo'lib olinadi va KESHLANMAYDI
 * (`gcTime: 0`): oyna yopilgach xotirada biometrik rasm qolmasin.
 */
function PhotoTile({
  label,
  queryKey,
  load,
  highlight,
}: {
  label: string;
  queryKey: readonly unknown[];
  load: (() => Promise<Blob>) | null;
  highlight: boolean;
}) {
  const { t } = useTranslation();
  const photo = useQuery({
    queryKey,
    queryFn: () => load!(),
    enabled: Boolean(load),
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });
  const url = useMemo(
    () => (photo.data ? URL.createObjectURL(photo.data) : null),
    [photo.data],
  );
  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  return (
    <figure className="space-y-1.5">
      <div
        className={cn(
          'flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl bg-muted',
          highlight && 'ring-2 ring-red-500/40',
        )}
      >
        {url ? (
          <img src={url} alt={label} className="size-full object-cover" />
        ) : load && photo.isLoading ? (
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        ) : (
          <span className="flex flex-col items-center gap-1 px-2 text-center text-xs text-muted-foreground">
            <ImageOff className="size-5" />
            {t('faceLogin.incidents.noImage')}
          </span>
        )}
      </div>
      <figcaption className="text-center text-xs font-medium text-muted-foreground">
        {label}
      </figcaption>
    </figure>
  );
}
