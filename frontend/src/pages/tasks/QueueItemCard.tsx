import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  RefreshCw,
  Clock,
  Droplets,
  Package,
  User,
  Ruler,
  Percent,
  Archive,
  StickyNote,
} from 'lucide-react';
import {
  type QueueItem,
  useMeasureAndWash,
  useJoinWash,
  useApproveWasher,
  useRejectWasher,
  useCompleteWash,
  useStartPackaging,
  useCompletePackaging,
  useJoinPackaging,
  useApprovePackager,
  useRejectPackager,
  useRewashItem,
  useOrderFormData,
} from '@/modules/orders';
import { MultiImageUpload, ElapsedTimeBadge } from '@/components/common';
import { resolveItemProcessMinutes, formatDurationMinutes } from '@/lib/stage-duration';
import { DefectView } from '@/components/orders/DefectView';
import {
  RewashCategoryFields,
  canSubmitRewash,
} from '@/components/orders/RewashCategoryFields';
import type { RewashCategory } from '@/modules/orders/rewash-categories';
import { formatRewashDisplay } from '@/modules/orders/format-rewash';
import { RewashHistoryDialog } from '@/components/orders/RewashHistoryDialog';
import { WasherManagerDialog } from '@/components/orders/WasherManagerDialog';
import {
  TeamShareFields,
  sharesSumOk,
  percentSum,
} from '@/components/orders/TeamShareFields';
import {
  equalPercents,
  toSharePayload,
  type PercentMap,
} from '@/components/orders/team-shares';
import { normalizeNumberInputValue } from '@/lib/number-format';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SearchableMultiSelect } from '@/components/ui/searchable-multi-select';
import { cn, orderCardHighlightClass } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { useAuthStore } from '@/stores/auth-store';
import {
  RewashBadge,
  WorkLogBadge,
  RewashBanner,
  RewashedBanner,
  PriorityBadge,
  InfoRow,
  formatItemMeasure,
} from './taskCardParts';

export function QueueItemCard({ item }: { item: QueueItem }) {
  const { t } = useTranslation();
  const { orderStatus, serviceUnits, rewashCategories } = useLabels();
  const { formatDateTime } = useFormatDate();
  const user = useAuthStore((s) => s.user);
  const measureAndWash = useMeasureAndWash();
  const joinWash = useJoinWash();
  const approveWasher = useApproveWasher();
  const rejectWasher = useRejectWasher();
  const completeWash = useCompleteWash();
  const startPackaging = useStartPackaging();
  const completePackaging = useCompletePackaging();
  const joinPackaging = useJoinPackaging();
  const approvePackager = useApprovePackager();
  const rejectPackager = useRejectPackager();
  const rewash = useRewashItem();
  const { data: formData } = useOrderFormData();

  const [width, setWidth] = useState(
    normalizeNumberInputValue(item.width) || '',
  );
  const [length, setLength] = useState(
    normalizeNumberInputValue(item.length) || '',
  );
  // kg xizmatlar uchun vazn (`area` maydonida saqlanadi).
  const [weight, setWeight] = useState(
    item.unitType === 'kg'
      ? normalizeNumberInputValue(item.area) || ''
      : '',
  );
  const [unitPrice, setUnitPrice] = useState(
    item.unitPrice ?? item.catalogUnitPrice ?? '',
  );
  const [rack, setRack] = useState('');
  const [confirmCompleteWash, setConfirmCompleteWash] = useState(false);
  const [confirmRewash, setConfirmRewash] = useState(false);
  // Qayta yuvishga yuborishda sabab + rasm (yuvuvchi/qadoqlovchi).
  const [rewashNote, setRewashNote] = useState('');
  const [rewashCategory, setRewashCategory] = useState<RewashCategory | ''>('');
  const [rewashExtra, setRewashExtra] = useState<RewashCategory[]>([]);
  const [rewashPhotos, setRewashPhotos] = useState<string[]>([]);
  const [confirmStartPackaging, setConfirmStartPackaging] = useState(false);
  const [confirmCompletePackaging, setConfirmCompletePackaging] = useState(false);
  const [confirmStartWash, setConfirmStartWash] = useState(false);
  const [confirmJoinWash, setConfirmJoinWash] = useState(false);
  const [confirmJoinPackaging, setConfirmJoinPackaging] = useState(false);
  // Yuvish/qadoqlashni boshlashda belgilanadigan yordamchilar + ulush
  const [startHelpers, setStartHelpers] = useState<string[]>([]);
  const [startPackHelpers, setStartPackHelpers] = useState<string[]>([]);
  const [startWashPercents, setStartWashPercents] = useState<PercentMap>({});
  const [startPackPercents, setStartPackPercents] = useState<PercentMap>({});
  // Tahrirlash dialogi (yuvuvchi va qadoqlovchi umumiy)
  const [editOpen, setEditOpen] = useState(false);
  const [editKind, setEditKind] = useState<'washer' | 'packager'>('washer');
  const [rewashHistoryOpen, setRewashHistoryOpen] = useState(false);

  const isWasher = user?.role === 'washer';
  const isAdmin = user?.role === 'company_admin';
  const isPackager = user?.role === 'packager';
  const canManageWashers = isAdmin || (isWasher && item.isLead);
  const canManagePackagers = isAdmin || (isPackager && item.isPackLead);
  const washerOptions = (formData?.washers ?? []).filter(
    (w) => w.id !== item.leadWasherId && w.id !== user?.id,
  );
  const washerSelectOptions = washerOptions.map((w) => ({
    value: w.id,
    label: w.fullName,
  }));
  const packagerOptions = (formData?.packagers ?? []).filter(
    (p) => p.id !== item.leadPackagerId && p.id !== user?.id,
  );
  const packagerSelectOptions = packagerOptions.map((p) => ({
    value: p.id,
    label: p.fullName,
  }));

  const washStartTeamIds = useMemo(
    () => (user?.id ? [user.id, ...startHelpers] : [...startHelpers]),
    [user?.id, startHelpers],
  );
  const packStartTeamIds = useMemo(
    () => (user?.id ? [user.id, ...startPackHelpers] : [...startPackHelpers]),
    [user?.id, startPackHelpers],
  );

  useEffect(() => {
    setStartWashPercents(equalPercents(washStartTeamIds));
  }, [washStartTeamIds.join('|')]);

  useEffect(() => {
    setStartPackPercents(equalPercents(packStartTeamIds));
  }, [packStartTeamIds.join('|')]);

  const washStartRows = useMemo(
    () =>
      washStartTeamIds.map((id) => ({
        workerId: id,
        isLead: id === user?.id,
        fullName:
          id === user?.id
            ? (user?.fullName ?? t('tasks.washers.lead'))
            : (formData?.washers.find((w) => w.id === id)?.fullName ?? '—'),
      })),
    [washStartTeamIds, user?.id, user?.fullName, formData?.washers, t],
  );
  const packStartRows = useMemo(
    () =>
      packStartTeamIds.map((id) => ({
        workerId: id,
        isLead: id === user?.id,
        fullName:
          id === user?.id
            ? (user?.fullName ?? t('tasks.washers.lead'))
            : (formData?.packagers.find((p) => p.id === id)?.fullName ?? '—'),
      })),
    [packStartTeamIds, user?.id, user?.fullName, formData?.packagers, t],
  );

  const washStartSharesOk =
    startHelpers.length === 0 ||
    sharesSumOk(percentSum(washStartTeamIds, startWashPercents));
  const packStartSharesOk =
    startPackHelpers.length === 0 ||
    sharesSumOk(percentSum(packStartTeamIds, startPackPercents));

  const unitLabel = item.unitType ? serviceUnits[item.unitType] : null;
  // "Bajarilgan" tarixidan kelgan yozuv (bajarilgan ish jurnali). Bunda harakat
  // tugmalari ko'rsatilmaydi — buyumning joriy holati QUEUED (qayta yuvish) bo'lsa ham.
  const isWorkLogEntry = !!item.workLogStatus;
  const actingAsWasher = isWasher && !isWorkLogEntry;
  const actingAsPackager = isPackager && !isWorkLogEntry;
  const isHistoryItem =
    isWorkLogEntry ||
    (isWasher && item.itemStatus !== 'queued' && item.itemStatus !== 'washing') ||
    (isPackager &&
      item.itemStatus !== 'washed' &&
      item.itemStatus !== 'packaging');

  return (
    <Card
      className={cn(
        item.isRewash &&
          item.itemStatus !== 'cancelled' &&
          'border-orange-200 dark:border-orange-800/50',
        orderCardHighlightClass({
          priority: item.orderPriority,
          status: item.itemStatus,
        }),
      )}
    >
      <CardHeader className="space-y-3 pb-3">
        {!isWorkLogEntry &&
          item.isRewash &&
          (isPackager ? (
            <RewashedBanner washCount={item.washCount ?? 0} />
          ) : (
            <RewashBanner
              requestedByName={item.rewashRequestedByName}
              requestedByRole={item.rewashRequestedByRole}
              attempt={item.rewashCount}
            />
          ))}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="font-mono text-base">{item.shortId}</CardTitle>
          <div className="flex flex-wrap gap-2">
            {!isHistoryItem && (item.stageStartedAt || item.stageElapsedMinutes != null) ? (
              <ElapsedTimeBadge
                startedAt={item.stageStartedAt}
                elapsedMinutes={item.stageElapsedMinutes}
              />
            ) : null}
            {(isHistoryItem || isWorkLogEntry) &&
            (item.completedDurationMinutes != null ||
              resolveItemProcessMinutes(item).minutes != null) ? (
              <ElapsedTimeBadge
                completedMinutes={
                  item.completedDurationMinutes ??
                  resolveItemProcessMinutes(item).minutes!
                }
                mode="completed"
                context={
                  (item.stageDurationKind as
                    | 'wash'
                    | 'pack'
                    | 'pickup'
                    | 'delivery'
                    | undefined) ??
                  (item.workLogRole === 'packager' ? 'pack' : 'wash')
                }
              />
            ) : null}
            {item.orderPriority === 'express' && <PriorityBadge priority="express" />}
            {isWorkLogEntry && item.workLogStatus ? (
              <WorkLogBadge status={item.workLogStatus} />
            ) : (
              item.isRewash && <RewashBadge itemStatus={item.itemStatus} />
            )}
            <StatusBadge status={item.itemStatus} labels={orderStatus} />
          </div>
        </div>

        <p className="text-sm font-medium">
          {item.serviceName}
          {unitLabel ? ` · ${unitLabel}` : ''}
        </p>

        {/* Yuvuvchi/qadoqlovchi sexda ishlaydi — mijoz telefoni/manzili kerak emas,
            faqat buyurtma va mijoz nomi (kimning buyumi ekanini bilish uchun) */}
        <div className="space-y-1 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <User className="size-3.5 shrink-0" />
            #{item.orderNumber} · {item.customerFullName}
          </div>
        </div>

        <div className="rounded-lg border bg-muted/30 p-3 text-sm">
          <InfoRow
            icon={Ruler}
            label={t('tasks.fields.dimensions')}
            value={formatItemMeasure(item, t)}
          />
          {item.itemStatus === 'queued' &&
            item.unitType === 'sq_meter' &&
            (item.width || item.length) && (
              <p className="mt-1 text-xs text-muted-foreground">
                {t('tasks.queue.driverMeasureHint')}
              </p>
            )}
          {item.washers?.length
            ? (
              <>
                <InfoRow
                  icon={Droplets}
                  label={
                    item.washers.length > 1
                      ? t('tasks.washers.countLabel', { count: item.washers.length })
                      : t('orderDetail.fields.washer')
                  }
                  value={item.washers
                    .map((w) => {
                      const pct = Math.round(Number(w.share) * 100);
                      const pctLabel = Number.isFinite(pct) ? ` ${pct}%` : '';
                      const name = w.isLead
                        ? `${w.workerName} (${t('tasks.washers.lead')})`
                        : w.workerName;
                      return `${name}${pctLabel}`;
                    })
                    .join(', ')}
                />
                {(() => {
                  const mine = item.washers.find((w) => w.workerId === user?.id);
                  const pct = mine ? Math.round(Number(mine.share) * 100) : 0;
                  return mine && pct > 0 && pct < 100 ? (
                    <InfoRow
                      icon={Percent}
                      label={t('tasks.washers.myShare')}
                      value={`${pct}%`}
                    />
                  ) : null;
                })()}
              </>
            )
            : item.workerName && (
              <InfoRow icon={Droplets} label={t('orderDetail.fields.washer')} value={item.workerName} />
            )}
          {item.rackNumber && (
            <InfoRow icon={Archive} label={t('orderDetail.fields.rack')} value={item.rackNumber} />
          )}
          {item.packagers?.length
            ? (
              <>
                <InfoRow
                  icon={Package}
                  label={
                    item.packagers.length > 1
                      ? t('tasks.packagers.countLabel', { count: item.packagers.length })
                      : t('orderDetail.fields.packager')
                  }
                  value={item.packagers
                    .map((p) => {
                      const pct = Math.round(Number(p.share) * 100);
                      const pctLabel = Number.isFinite(pct) ? ` ${pct}%` : '';
                      const name = p.isLead
                        ? `${p.workerName} (${t('tasks.washers.lead')})`
                        : p.workerName;
                      return `${name}${pctLabel}`;
                    })
                    .join(', ')}
                />
                {(() => {
                  const mine = item.packagers.find((p) => p.workerId === user?.id);
                  const pct = mine ? Math.round(Number(mine.share) * 100) : 0;
                  return mine && pct > 0 && pct < 100 ? (
                    <InfoRow icon={Percent} label={t('tasks.washers.myShare')} value={`${pct}%`} />
                  ) : null;
                })()}
              </>
            )
            : item.packagerName && (
              <InfoRow icon={Package} label={t('orderDetail.fields.packager')} value={item.packagerName} />
            )}
          {isWorkLogEntry && item.completedAt && (
            <InfoRow
              icon={Clock}
              label={t('tasks.workLog.completedAt')}
              value={formatDateTime(item.completedAt)}
            />
          )}
          {(isWorkLogEntry || isHistoryItem) && (() => {
            const mins =
              item.completedDurationMinutes ??
              resolveItemProcessMinutes(item).minutes;
            if (mins == null) return null;
            const ctx =
              item.stageDurationKind ??
              (item.workLogRole === 'packager' ? 'pack' : 'wash');
            const labelKey =
              ctx === 'pack'
                ? 'tasks.timing.packDurationLabel'
                : 'tasks.timing.washDurationLabel';
            const valueKey =
              ctx === 'pack'
                ? 'tasks.timing.packCompleted'
                : 'tasks.timing.washCompleted';
            return (
              <InfoRow
                icon={Clock}
                label={t(labelKey)}
                value={t(valueKey, {
                  time: formatDurationMinutes(mins, t),
                })}
              />
            );
          })()}
          {!isWorkLogEntry && isHistoryItem && item.updatedAt && item.completedDurationMinutes == null && (
            <InfoRow
              icon={Clock}
              label={t('customers.detail.updatedAt')}
              value={formatDateTime(item.updatedAt)}
            />
          )}
          {(item.rewashCount ?? 0) > 0 && (item.washCount ?? 0) > 0 && (
            <InfoRow
              icon={RefreshCw}
              label={t('tasks.queue.washCountLabel')}
              value={t('tasks.queue.washCountValue', { count: item.washCount ?? 0 })}
            />
          )}
          {item.orderNotes && (
            <InfoRow icon={StickyNote} label={t('common.fields.notes')} value={item.orderNotes} />
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {((item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote) && (
          <DefectView photos={item.defectPhotos} note={item.defectNote} />
        )}
        {/* Qayta yuvish sababi — aktiv kartada (isRewash) yoki "Bajarilgan"da
            faqat QAYTGAN yozuv uchun. Hisoblangan (counted) yozuvda eski sababni
            ko'rsatmaymiz (chalkashmaslik uchun). */}
        {((!isWorkLogEntry && item.isRewash) ||
          item.workLogStatus === 'returned') &&
          ((item.rewashPhotos?.length ?? 0) > 0 ||
            !!item.rewashReason ||
            !!item.rewashCategory) && (
            <DefectView
              photos={item.rewashPhotos}
              note={formatRewashDisplay(rewashCategories, {
                category: item.rewashCategory,
                extraCategories: item.rewashExtraCategories,
                note: item.rewashReason,
              })}
              title={t('tasks.queue.rewashReasonTitle')}
            />
          )}
        {!isWorkLogEntry && (item.rewashCount ?? 0) >= 1 && (
          <button
            type="button"
            onClick={() => setRewashHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-orange-700 hover:underline dark:text-orange-300"
          >
            <RefreshCw className="size-3.5" />
            {t('tasks.queue.rewashHistoryTrigger', { count: item.rewashCount ?? 0 })}
          </button>
        )}
        {actingAsWasher && item.itemStatus === 'queued' && (
          <div className="space-y-2">
            <p className="text-sm font-medium">
              {item.isRewash ? t('tasks.queue.rewashHint') : t('tasks.queue.washHint')}
            </p>
            <div className="space-y-3">
              {item.unitType === 'sq_meter' && (
                <div className="flex flex-wrap items-end gap-2">
                  <MoneyInput
                    placeholder={t('createOrder.fields.width')}
                    value={width}
                    onChange={setWidth}
                    className="w-24"
                  />
                  <MoneyInput
                    placeholder={t('createOrder.fields.length')}
                    value={length}
                    onChange={setLength}
                    className="w-24"
                  />
                </div>
              )}
              {item.unitType === 'kg' && (
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">
                    {t('createOrder.fields.weight')}
                  </p>
                  <MoneyInput
                    placeholder={t('createOrder.fields.weight')}
                    value={weight}
                    onChange={setWeight}
                    className="w-32"
                  />
                </div>
              )}
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">
                    {t('createOrder.item.unitPrice')}
                  </p>
                  <MoneyInput
                    value={unitPrice}
                    onChange={setUnitPrice}
                    className="w-32"
                  />
                </div>
                <Button
                  size="sm"
                  onClick={() => setConfirmStartWash(true)}
                  disabled={measureAndWash.isPending || !washStartSharesOk}
                >
                  {t('tasks.actions.startWash')}
                </Button>
              </div>
              {washerOptions.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">
                    {t('tasks.washers.assignHelpers')}
                  </p>
                  <SearchableMultiSelect
                    values={startHelpers}
                    onValuesChange={setStartHelpers}
                    options={washerSelectOptions}
                    placeholder={t('tasks.washers.selectPlaceholder')}
                    searchPlaceholder={t('common.search.placeholder')}
                    emptyMessage={t('common.search.noResults')}
                  />
                </div>
              )}
              {startHelpers.length > 0 && (
                <TeamShareFields
                  kind="washer"
                  rows={washStartRows}
                  percents={startWashPercents}
                  onPercentsChange={setStartWashPercents}
                  onEqualize={() =>
                    setStartWashPercents(equalPercents(washStartTeamIds))
                  }
                />
              )}
            </div>
          </div>
        )}
        {actingAsWasher && item.itemStatus === 'washing' && item.isMyWash && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{t('tasks.queue.washingHint')}</p>

            {/* Kutilayotgan qo'shilish so'rovlari — asosiy yuvuvchi/admin tasdiqlaydi */}
            {canManageWashers && !!item.pendingWashers?.length && (
              <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 dark:border-amber-800/50 dark:bg-amber-950/20">
                <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  {t('tasks.washers.pendingRequests')}
                </p>
                {item.pendingWashers.map((w) => (
                  <div key={w.workerId} className="flex items-center justify-between gap-2">
                    <span className="text-sm">{w.workerName}</span>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2"
                        onClick={() =>
                          approveWasher.mutate({ itemId: item.id, workerId: w.workerId })
                        }
                        disabled={approveWasher.isPending}
                      >
                        {t('tasks.washers.approve')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-destructive"
                        onClick={() =>
                          rejectWasher.mutate({ itemId: item.id, workerId: w.workerId })
                        }
                        disabled={rejectWasher.isPending}
                      >
                        {t('tasks.washers.reject')}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setConfirmCompleteWash(true)} disabled={completeWash.isPending}>
                {t('tasks.actions.completeWash')}
              </Button>
              {canManageWashers && washerOptions.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditKind('washer');
                    setEditOpen(true);
                  }}
                >
                  {t('tasks.washers.edit')}
                </Button>
              )}
            </div>
          </div>
        )}
        {actingAsWasher && item.itemStatus === 'washing' && !item.isMyWash && (
          <div className="space-y-2">
            {item.isMyPending ? (
              <p className="text-sm font-medium text-amber-600 dark:text-amber-400">
                {t('tasks.washers.requestPending')}
              </p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">{t('tasks.queue.joinWashHint')}</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmJoinWash(true)}
                  disabled={joinWash.isPending}
                >
                  {t('tasks.actions.joinWash')}
                </Button>
              </>
            )}
          </div>
        )}
        {/* Qadoqlashni boshlash (yuvilgan buyum) — rack yakunlashda so'raladi */}
        {actingAsPackager && item.itemStatus === 'washed' && (
          <div className="space-y-3">
            <p className="text-sm font-medium">{t('tasks.queue.packageHint')}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => setConfirmStartPackaging(true)}
                disabled={startPackaging.isPending || !packStartSharesOk}
              >
                {t('tasks.actions.startPackaging')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setRewashNote('');
                  setRewashPhotos([]);
                  setConfirmRewash(true);
                }}
                disabled={rewash.isPending}
              >
                {t('tasks.actions.rewash')}
              </Button>
            </div>
            {packagerOptions.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">
                  {t('tasks.packagers.assignHelpers')}
                </p>
                <SearchableMultiSelect
                  values={startPackHelpers}
                  onValuesChange={setStartPackHelpers}
                  options={packagerSelectOptions}
                  placeholder={t('tasks.packagers.selectPlaceholder')}
                  searchPlaceholder={t('common.search.placeholder')}
                  emptyMessage={t('common.search.noResults')}
                />
              </div>
            )}
            {startPackHelpers.length > 0 && (
              <TeamShareFields
                kind="packager"
                rows={packStartRows}
                percents={startPackPercents}
                onPercentsChange={setStartPackPercents}
                onEqualize={() =>
                  setStartPackPercents(equalPercents(packStartTeamIds))
                }
              />
            )}
          </div>
        )}

        {/* Qadoqlash jarayonida — faol qadoqlovchi */}
        {actingAsPackager && item.itemStatus === 'packaging' && item.isMyPackaging && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{t('tasks.queue.packagingHint')}</p>

            {canManagePackagers && !!item.pendingPackagers?.length && (
              <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 dark:border-amber-800/50 dark:bg-amber-950/20">
                <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  {t('tasks.packagers.pendingRequests')}
                </p>
                {item.pendingPackagers.map((p) => (
                  <div key={p.workerId} className="flex items-center justify-between gap-2">
                    <span className="text-sm">{p.workerName}</span>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2"
                        onClick={() =>
                          approvePackager.mutate({ itemId: item.id, workerId: p.workerId })
                        }
                        disabled={approvePackager.isPending}
                      >
                        {t('tasks.washers.approve')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-destructive"
                        onClick={() =>
                          rejectPackager.mutate({ itemId: item.id, workerId: p.workerId })
                        }
                        disabled={rejectPackager.isPending}
                      >
                        {t('tasks.washers.reject')}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder={t('orderDetail.fields.rack')}
                value={rack}
                onChange={(e) => setRack(e.target.value)}
                className="w-28"
              />
              <Button
                size="sm"
                onClick={() => setConfirmCompletePackaging(true)}
                disabled={!rack || completePackaging.isPending}
              >
                {t('tasks.actions.completePackaging')}
              </Button>
              {canManagePackagers && packagerOptions.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditKind('packager');
                    setEditOpen(true);
                  }}
                >
                  {t('tasks.packagers.edit')}
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Qadoqlanayotgan buyum — men faol emas: qo'shilish so'rovi */}
        {actingAsPackager && item.itemStatus === 'packaging' && !item.isMyPackaging && (
          <div className="space-y-2">
            {item.isMyPendingPackaging ? (
              <p className="text-sm font-medium text-amber-600 dark:text-amber-400">
                {t('tasks.packagers.requestPending')}
              </p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">{t('tasks.queue.joinPackagingHint')}</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmJoinPackaging(true)}
                  disabled={joinPackaging.isPending}
                >
                  {t('tasks.actions.joinPackaging')}
                </Button>
              </>
            )}
          </div>
        )}
        <Button size="sm" variant="outline" asChild>
          <Link to={`/orders/${item.orderId}`}>{t('tasks.actions.viewOrder')}</Link>
        </Button>
      </CardContent>

      <ConfirmDialog
        open={confirmCompleteWash}
        onOpenChange={setConfirmCompleteWash}
        title={t('tasks.confirm.completeWashTitle')}
        description={t('tasks.confirm.completeWashDesc')}
        onConfirm={() => { completeWash.mutate(item.id); setConfirmCompleteWash(false); }}
        isLoading={completeWash.isPending}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
      />
      <Dialog open={confirmRewash} onOpenChange={setConfirmRewash}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('tasks.confirm.rewashTitle')}</DialogTitle>
            <DialogDescription>{t('tasks.confirm.rewashDesc')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <RewashCategoryFields
              category={rewashCategory}
              extraCategories={rewashExtra}
              note={rewashNote}
              onCategoryChange={setRewashCategory}
              onExtraChange={setRewashExtra}
              onNoteChange={setRewashNote}
            />
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('tasks.rewashReturn.photosLabel')}
              </label>
              <MultiImageUpload value={rewashPhotos} onChange={setRewashPhotos} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmRewash(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() => {
                if (!canSubmitRewash(rewashCategory, rewashNote)) return;
                rewash.mutate({
                  itemId: item.id,
                  category: rewashCategory,
                  extraCategories: rewashExtra.length ? rewashExtra : undefined,
                  note: rewashNote.trim() || undefined,
                  photos: rewashPhotos.length ? rewashPhotos : undefined,
                });
                setConfirmRewash(false);
                setRewashCategory('');
                setRewashExtra([]);
                setRewashNote('');
                setRewashPhotos([]);
              }}
              disabled={
                rewash.isPending ||
                !canSubmitRewash(rewashCategory, rewashNote)
              }
            >
              {rewash.isPending
                ? t('common.actions.saving')
                : t('common.actions.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmStartPackaging}
        onOpenChange={setConfirmStartPackaging}
        title={t('tasks.confirm.startPackagingTitle')}
        description={t('tasks.confirm.startPackagingDesc')}
        onConfirm={() => {
          if (!packStartSharesOk) return;
          startPackaging.mutate({
            itemId: item.id,
            additionalPackagerIds: startPackHelpers.length
              ? startPackHelpers
              : undefined,
            shares:
              startPackHelpers.length > 0
                ? toSharePayload(packStartTeamIds, startPackPercents)
                : undefined,
          });
          setConfirmStartPackaging(false);
        }}
        isLoading={startPackaging.isPending}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
        confirmDisabled={!packStartSharesOk}
      />
      <ConfirmDialog
        open={confirmCompletePackaging}
        onOpenChange={setConfirmCompletePackaging}
        title={t('tasks.confirm.completePackagingTitle')}
        description={t('tasks.confirm.completePackagingDesc')}
        onConfirm={() => {
          completePackaging.mutate({ itemId: item.id, rackNumber: rack || undefined });
          setConfirmCompletePackaging(false);
        }}
        isLoading={completePackaging.isPending}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirmJoinPackaging}
        onOpenChange={setConfirmJoinPackaging}
        title={t('tasks.confirm.joinPackagingTitle')}
        description={t('tasks.confirm.joinPackagingDesc')}
        onConfirm={() => { joinPackaging.mutate(item.id); setConfirmJoinPackaging(false); }}
        isLoading={joinPackaging.isPending}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirmStartWash}
        onOpenChange={setConfirmStartWash}
        title={t('tasks.confirm.startWashTitle')}
        description={t('tasks.confirm.startWashDesc')}
        onConfirm={() => {
          if (!washStartSharesOk) return;
          measureAndWash.mutate({
            itemId: item.id,
            width: width ? Number(width) : undefined,
            length: length ? Number(length) : undefined,
            area: weight ? Number(weight) : undefined,
            unitPrice: unitPrice ? Number(unitPrice) : undefined,
            additionalWasherIds: startHelpers.length ? startHelpers : undefined,
            shares:
              startHelpers.length > 0
                ? toSharePayload(washStartTeamIds, startWashPercents)
                : undefined,
          });
          setConfirmStartWash(false);
        }}
        isLoading={measureAndWash.isPending}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
        confirmDisabled={!washStartSharesOk}
      />
      <ConfirmDialog
        open={confirmJoinWash}
        onOpenChange={setConfirmJoinWash}
        title={t('tasks.confirm.joinWashTitle')}
        description={t('tasks.confirm.joinWashDesc')}
        onConfirm={() => { joinWash.mutate(item.id); setConfirmJoinWash(false); }}
        isLoading={joinWash.isPending}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
      />

      {/* Yuvuvchi/qadoqlovchilarni tahrirlash dialogi (asosiy/admin) */}
      <RewashHistoryDialog
        itemId={item.orderItemId ?? item.id}
        shortId={item.shortId}
        open={rewashHistoryOpen}
        onOpenChange={setRewashHistoryOpen}
      />

      <WasherManagerDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        itemId={item.id}
        shortId={item.shortId}
        kind={editKind}
        washers={
          editKind === 'packager' ? (item.packagers ?? []) : (item.washers ?? [])
        }
        washerOptions={
          editKind === 'packager'
            ? (formData?.packagers ?? [])
            : (formData?.washers ?? [])
        }
      />
    </Card>
  );
}


