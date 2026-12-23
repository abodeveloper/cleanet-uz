import { useState } from 'react';
import { CheckCircle2, Clock, Droplets, ListOrdered, Loader2, MapPin, Package, Scale, Shirt, StickyNote, Undo2, Wind } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ConfirmDialog, EmptyState, LoadingState } from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { DeadlineBadge } from '@/components/orders/DeadlineBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatTimeOfDay } from '@/lib/format-date';
import { formatDurationMinutes, formatElapsedSince } from '@/lib/stage-duration';
import { cn, formatNumber } from '@/lib/utils';
import { useChangeItemWork, useItemWorks, type DoneItemWork, type ItemWork } from '@/modules/item-works';
import { formatShortId } from '@/modules/orders';
import { dryingState, dryingTimeKey } from '@/pages/tasks/drying-state';
import { DryingPlaceRow } from '@/pages/tasks/DryingPlace';
import { DryingStatus } from '@/pages/tasks/DryingStatus';
import { ItemPathRow } from '@/pages/tasks/ItemPathRow';
import { ItemPayRow } from '@/pages/tasks/ItemPayRow';
import { StartReason } from '@/pages/tasks/StartReason';
import { TaskCardFooter } from '@/pages/tasks/TaskCardFooter';
import { InfoPanel, InfoRow, OrderBadges, TaskCardOrderRef, TaskCardSubject } from '@/pages/tasks/taskCardParts';
import { phoneFourTabs, taskMainTabsCountBadge, taskMainTabsList, taskMainTabsShell, taskMainTabsTrigger } from '@/pages/tasks/TaskTabStyles';
import { useNextJob } from '@/pages/tasks/useNextJob';
import { useAuthStore } from '@/stores/auth-store';
import { StartGroups } from './StartGroups';
import { inLine, minutesSince } from './work-facts';

/**
 * Xodimning qo'shimcha ishi («Dazmol»): quriyapti → kutyapti → bajarilyapti → bajarilgan,
 * yuvish navbati bilan bir xil karta. Maket `2026-12-15-sex-4`, `-5`.
 */
export function WorkQueueStep({
  lineId,
  workKey,
  name,
  known,
  handPath,
  dries,
}: {
  lineId: string;
  workKey: string;
  name: string;
  known: string[];
  /** «Qo'limda» sahifasi — bir nechta ish qiladigan xodimda. */
  handPath?: string;
  /** Yuvishdan keyingi ish: buyum avval quriydi. Oldingisida («Chang qoqish») — yo'q. */
  dries: boolean;
}) {
  const { t } = useTranslation();
  const { data, isError, refetch } = useItemWorks();
  const me = useAuthStore((s) => s.user?.id);
  const here = (i: { workKey: string; washLineId?: string | null }) => i.workKey === workKey && inLine(i.washLineId, lineId, known);
  const items = (data?.items ?? []).filter(here);
  const active = items.filter((i) => i.startedAt);
  const waiting = items.filter((i) => !i.startedAt);
  // Qadoqlashdagidek: «Qurimoqda» birinchi turadi, lekin ochiladigani — navbat.
  const [tab, setTab] = useUrlTabs<string>('tab', [...(dries ? ['drying'] : []), 'queue', 'active', 'done'], 'queue');
  if (isError && !data) {
    return <EmptyState title={t('itemWorks.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />;
  }
  if (!data) return <LoadingState />;
  const tabs = [
    ...(dries
      ? [{ value: 'drying', icon: Wind, label: t('tasks.queue.tabDrying'), short: t('tasks.queue.tabDryingShort'), items: waiting.filter((i) => i.drying) }]
      : []),
    { value: 'queue', icon: ListOrdered, label: t('itemWorks.need', { name }), short: t('tasks.queue.tabQueueShort'), items: waiting.filter((i) => !i.drying) },
    // Avval o'ziniki: boshqaning qo'lidagisi faqat ko'rinadi.
    { value: 'active', icon: Loader2, label: t('itemWorks.active'), short: t('linePage.inWorkShort'), items: [...active.filter((i) => i.workerId === me), ...active.filter((i) => i.workerId !== me)] },
    { value: 'done', icon: CheckCircle2, label: t('itemWorks.done'), short: t('tasks.queue.tabDoneShort'), items: data.done.filter(here) },
  ];
  const queued = waiting.filter((i) => !i.drying).length;
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <div className={taskMainTabsShell}>
        <TabsList className={cn(taskMainTabsList, tabs.length > 3 && phoneFourTabs.list)}>
          {tabs.map(({ value, icon: Icon, label, short, items: list }) => (
            <TabsTrigger key={value} value={value} className={cn(taskMainTabsTrigger, tabs.length > 3 ? phoneFourTabs.trigger : 'max-sm:gap-1.5 max-sm:px-2')}>
              <Icon className="size-4 max-sm:hidden" />
              <span className="sm:hidden">{short}</span>
              <span className="max-sm:hidden">{label}</span>
              <span className={taskMainTabsCountBadge}>{list.length}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {tabs.map(({ value, items: list }) => (
        <TabsContent key={value} value={value} className="mt-5 space-y-4">
          {list.length ? (
            <StartGroups<ItemWork | DoneItemWork> items={list} startOf={(i) => (value === 'queue' && 'start' in i ? i.start : undefined)}>
              {(i) => <WorkCard key={`${i.itemId}:${i.workId}`} item={i} mine={i.workerId === me} handPath={handPath} onStarted={() => setTab('active')} />}
            </StartGroups>
          ) : (
            <EmptyState
              title={t(`itemWorks.emptyTabs.${value}.title`, { name: name.toLowerCase() })}
              description={t(`itemWorks.emptyTabs.${value}.${value === 'queue' && !dries ? 'hintBefore' : 'hint'}`, { name: name.toLowerCase() })}
              action={
                value === 'active' && queued ? (
                  <Button onClick={() => setTab('queue')}>{t('linePage.toQueue', { name, count: queued })}</Button>
                ) : null
              }
            />
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}

export function WorkCard({
  item,
  mine,
  handPath,
  onStarted,
}: {
  item: ItemWork | DoneItemWork;
  mine: boolean;
  handPath?: string;
  onStarted?: () => void;
}) {
  const { t, locale } = useTranslation();
  const { serviceUnits } = useLabels();
  const change = useChangeItemWork();
  const [finishing, setFinishing] = useState(false);
  const [early, setEarly] = useState(false);
  const done = 'completedAt' in item ? item : null;
  const open = 'completedAt' in item ? null : item;
  const name = item.workName;
  const size = item.unitType === 'piece' ? item.quantity : Number(item.area);
  // Quruq chiqqan buyumda (`dryReadyAt` yo'q, joyi ham yo'q) quritish joyi so'ralmaydi.
  const afterWash = open?.leg === 'after_wash' && Boolean(open.dryReadyAt || open.dryingLocation);
  const act = async (step: 'start' | 'undo') => {
    if (!item.workId) return;
    try {
      await change.mutateAsync({ itemId: item.itemId, workId: item.workId, step });
      // Promise bilan: boshlangan karta bu yorliqdan chiqib ketadi va
      // `mutate` ning qaytarma chaqiruvi ishlamay qolardi.
      if (step === 'start') onStarted?.();
    } catch {
      // Sababi xabarda chiqdi (`onError`).
    }
  };
  const drying = Boolean(open?.drying);
  const dry = drying ? dryingState(open!.washedAt, open!.dryReadyAt, Date.now()) : null;
  // Quriyotganda `since` hali kelmagan vaqt; vaqti yo'q bo'lsa — yuvilgandan beri.
  const since = drying ? (dry ? null : open!.washedAt) : (open?.startedAt ?? open?.since ?? null);
  return (
    <Card>
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="whitespace-nowrap font-mono text-base">
            <Link
              to={`/orders/${item.orderId}`}
              className="rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {formatShortId(item.shortId)}
            </Link>
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <DeadlineBadge promisedAt={item.promisedAt} />
            <OrderBadges orderType={item.orderType} isUrgent={item.isUrgent} />
            <Badge variant={open && !open.startedAt ? 'muted' : 'success'}>
              {done ? t('linePage.done') : open?.startedAt ? t('itemWorks.active') : drying ? t('tasks.queue.tabDrying') : t('itemWorks.need', { name })}
            </Badge>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <ServiceArt flat name={item.itemName || item.serviceName} kind={item.itemKind} size={48} />
          <div className="min-w-0 space-y-1.5">
            <TaskCardSubject serviceName={item.serviceName} unitLabel={serviceUnits[item.unitType]} />
            <TaskCardOrderRef orderNumber={item.orderNumber} customerName={item.customerName ?? '—'} orderHref={`/orders/${item.orderId}`} />
          </div>
        </div>
        {open && !open.startedAt && !drying ? <StartReason start={open.start} /> : null}
        <ItemPathRow path={open?.path} />
      </CardHeader>
      <CardContent className="space-y-3">
        {open && !open.startedAt && afterWash ? (
          <DryingStatus item={{ ...open, id: open.itemId }} usualMinutes={open.dryingMinutes} />
        ) : null}
        <InfoPanel>
          {since ? (
            <InfoRow
              icon={Clock}
              iconTone="amber"
              label={open?.startedAt ? t('itemWorks.active') : drying ? t('tasks.queue.tabDrying') : t('linePage.since.waiting')}
              value={formatElapsedSince(minutesSince(since), t)}
              hint={open?.startedAt && !mine ? item.workerName : undefined}
            />
          ) : null}
          {done ? <InfoRow icon={CheckCircle2} iconTone="green" label={t('linePage.doneToday')} value={formatTimeOfDay(done.completedAt, locale)} /> : null}
          <InfoRow icon={Scale} label={t('itemWorks.amount')} value={size > 0 ? `${formatNumber(size)}\u00a0${serviceUnits[item.unitType]}` : null} />
          {open && (mine || !open.startedAt) ? <ItemPayRow work={{ side: 'work', unitPay: open.unitPay ?? 0 }} item={item} /> : null}
          <InfoRow icon={Droplets} iconTone="blue" label={t('itemWorks.washedBy')} value={open?.washerNames?.join(', ') || null} />
          {/* Yuvilgan parda qabul joyida emas: quritishdagi joyi — o'zgartirsa ham
              bo'ladi; yozilmagan bo'lsa oxirgi ma'lum joyi alohida nom bilan. */}
          {afterWash ? (
            <DryingPlaceRow
              item={{
                id: item.itemId,
                shortId: item.shortId,
                serviceName: item.serviceName,
                dryingLocation: open?.dryingLocation,
                dryingAreaId: open?.dryingAreaId,
                dryingAreas: open?.dryingAreas,
              }}
              place={item.locationKind === 'drying' ? item.location : null}
            />
          ) : null}
          {afterWash && item.locationKind === 'drying' ? null : (
            <InfoRow
              icon={MapPin}
              iconTone="green"
              label={t(
                afterWash
                  ? 'tasks.fields.placeBefore'
                  : `orderDetail.physicalLocationLabels.${item.locationKind ?? 'intake'}_location`,
              )}
              value={item.location}
            />
          )}
          <InfoRow icon={StickyNote} iconTone="blue" label={t('itemWorks.note')} value={item.orderNotes} />
        </InfoPanel>
      </CardContent>
      {done || (open?.startedAt && mine) || (open && !open.startedAt) ? (
        <TaskCardFooter
          secondary={
            open && !open.startedAt
              ? []
              : [{ key: 'undo', label: t(done ? 'itemWorks.undo' : 'itemWorks.toQueue'), icon: Undo2, disabled: change.isPending || !item.workId, onClick: () => void act('undo') }]
          }
          primary={
            done ? undefined : open?.startedAt ? (
              <Button onClick={() => setFinishing(true)}>{t('itemWorks.finishName', { name })}</Button>
            ) : (
              <Button variant={drying ? 'outline' : 'default'} disabled={change.isPending} onClick={() => (dry && !dry.ready ? setEarly(true) : void act('start'))}>
                {t('itemWorks.startName', { name })}
              </Button>
            )
          }
        />
      ) : null}
      {/* Vaqt — eslatma, taqiq emas: qadoqlashdagi savolning o'zi. */}
      {dry && early ? (
        <ConfirmDialog
          open
          onOpenChange={setEarly}
          title={t('tasks.drying.confirmTitle')}
          description={t(dryingTimeKey(dry.usual, open?.dryingMinutes) === 'usual' ? 'tasks.drying.confirmDesc' : 'tasks.drying.confirmDescSet', { passed: formatDurationMinutes(dry.passed, t), usual: formatDurationMinutes(dry.usual, t) })}
          dismissLabel={t('tasks.drying.wait')}
          onConfirm={() => void act('start')}
          isLoading={change.isPending}
          confirmLabel={t('tasks.drying.confirmYes')}
          confirmVariant="default"
        />
      ) : null}
      {finishing && open ? (
        <FinishDialog item={open} handPath={handPath} onClose={() => setFinishing(false)} />
      ) : null}
    </Card>
  );
}

/** Keyingi ishi ham o'ziniki bo'lsa, buyumni uning navbatidan qayta izlamaydi. */
function FinishDialog({ item, handPath, onClose }: { item: ItemWork; handPath?: string; onClose: () => void }) {
  const { t } = useTranslation();
  const change = useChangeItemWork();
  const next = useNextJob(handPath);
  const job = item.nextJob?.mine ? item.nextJob : null;
  const busy = change.isPending || next.busy;
  // Promise bilan: ish tugagach karta ro'yxatdan chiqadi, `mutate` ning
  // qaytarma chaqiruvi yopilgan kartada ishlamay qolardi.
  const finish = async () => {
    try {
      await change.mutateAsync({ itemId: item.itemId, workId: item.workId, step: 'complete' });
    } catch {
      return false; // Sababi xabarda chiqdi (`onError`); oyna ochiq qoladi.
    }
    onClose();
    return true;
  };
  return (
    <>
      <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('itemWorks.finishTitle', { name: item.workName })}</DialogTitle>
            <DialogDescription>
              {item.serviceName}, {formatShortId(item.shortId)}
            </DialogDescription>
          </DialogHeader>
          {job ? (
            <DialogBody>
              <p className="flex gap-3 rounded-lg bg-muted/50 p-3 text-sm">
                {job.kind === 'pack' ? (
                  <Package className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                ) : (
                  <Shirt className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                )}
                {t('itemWorks.nextMine', { name: next.nameOf(job) })}
              </p>
            </DialogBody>
          ) : null}
          <DialogFooter stacked={!!job}>
            {job ? (
              <>
                <Button disabled={busy} onClick={() => next.run({ orderId: item.orderId, itemId: item.itemId }, job, finish)}>
                  {next.label(job)}
                </Button>
                <Button variant="outline" disabled={busy} onClick={() => void finish()}>
                  {t('itemWorks.finishOnly', { name: item.workName })}
                </Button>
              </>
            ) : null}
            <Button variant={job ? 'ghost' : 'outline'} disabled={busy} onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
            {job ? null : (
              <Button disabled={busy} onClick={() => void finish()}>
                {t('itemWorks.finishName', { name: item.workName })}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {next.gate}
    </>
  );
}
