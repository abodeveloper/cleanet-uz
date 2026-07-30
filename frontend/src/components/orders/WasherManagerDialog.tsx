import { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { SearchableMultiSelect } from '@/components/ui/searchable-multi-select';
import { TeamShareFields } from '@/components/orders/TeamShareFields';
import {
  equalPercents,
  sharesSumOk,
  percentSum,
  toSharePayload,
  type PercentMap,
} from '@/components/orders/team-shares';
import { useTranslation } from '@/i18n';
import {
  useApproveWasher,
  useRejectWasher,
  useSetWashers,
  useApprovePackager,
  useRejectPackager,
  useSetPackagers,
} from '@/modules/orders';

interface WasherRow {
  workerId: string;
  isLead?: boolean;
  approved?: boolean;
  share?: string | null;
  worker?: { fullName: string } | null;
}

interface WasherManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemId: string;
  shortId: string;
  washers: WasherRow[];
  washerOptions: { id: string; fullName: string }[];
  /** 'washer' (default) yoki 'packager' */
  kind?: 'washer' | 'packager';
}

function shareToPercent(share?: string | null): number {
  if (share == null || share === '') return 0;
  const n = Number(share);
  if (Number.isNaN(n)) return 0;
  return n <= 1 ? Math.round(n * 1000) / 10 : Math.round(n * 10) / 10;
}

function percentsFromRows(ids: string[], rows: WasherRow[]): PercentMap {
  const byId = new Map(rows.map((r) => [r.workerId, r]));
  const map: PercentMap = {};
  for (const id of ids) {
    map[id] = shareToPercent(byId.get(id)?.share);
  }
  const sum = Object.values(map).reduce((a, b) => a + b, 0);
  if (ids.length === 0 || Math.abs(sum - 100) > 0.5) {
    return equalPercents(ids);
  }
  return map;
}

export function WasherManagerDialog({
  open,
  onOpenChange,
  itemId,
  shortId,
  washers,
  washerOptions,
  kind = 'washer',
}: WasherManagerDialogProps) {
  const { t } = useTranslation();
  const approveWasher = useApproveWasher();
  const rejectWasher = useRejectWasher();
  const setWashers = useSetWashers();
  const approvePackager = useApprovePackager();
  const rejectPackager = useRejectPackager();
  const setPackagers = useSetPackagers();

  const isPack = kind === 'packager';
  const tkey = isPack ? 'tasks.packagers' : 'tasks.washers';
  const approve = isPack ? approvePackager : approveWasher;
  const reject = isPack ? rejectPackager : rejectWasher;
  const saving = isPack ? setPackagers.isPending : setWashers.isPending;

  const active = washers.filter((w) => w.approved !== false);
  const pending = washers.filter((w) => w.approved === false);
  const lead = active.find((w) => w.isLead);

  const [selection, setSelection] = useState<string[]>([]);
  const [percents, setPercents] = useState<PercentMap>({});

  useEffect(() => {
    if (!open) return;
    const helpers = active.filter((w) => !w.isLead).map((w) => w.workerId);
    setSelection(helpers);
    const teamIds = [...(lead ? [lead.workerId] : []), ...helpers];
    setPercents(percentsFromRows(teamIds, washers));
    // Faqat ochilganda init — tahrir jarayonida reset qilmaslik
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, itemId]);

  const options = washerOptions.filter((o) => o.id !== lead?.workerId);

  const teamRows = useMemo(() => {
    const ids = [...(lead ? [lead.workerId] : []), ...selection];
    return ids.map((id) => {
      const fromActive = washers.find((w) => w.workerId === id);
      const fromOptions = washerOptions.find((o) => o.id === id);
      return {
        workerId: id,
        isLead: id === lead?.workerId,
        fullName:
          fromActive?.worker?.fullName ?? fromOptions?.fullName ?? '—',
      };
    });
  }, [lead, selection, washers, washerOptions]);

  const teamIds = teamRows.map((r) => r.workerId);
  const sumOk = sharesSumOk(percentSum(teamIds, percents));

  const handleSelectionChange = (ids: string[]) => {
    setSelection(ids);
    const nextTeamIds = [...(lead ? [lead.workerId] : []), ...ids];
    setPercents(equalPercents(nextTeamIds));
  };

  const handleSave = () => {
    if (!sumOk) return;
    const shares = toSharePayload(teamIds, percents);
    const onSuccess = () => onOpenChange(false);
    if (isPack) {
      setPackagers.mutate(
        { itemId, packagerIds: selection, shares },
        { onSuccess },
      );
    } else {
      setWashers.mutate(
        { itemId, washerIds: selection, shares },
        { onSuccess },
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {shortId} — {t(`${tkey}.editTitle`)}
          </DialogTitle>
          <DialogDescription>{t(`${tkey}.editDesc`)}</DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              {t(isPack ? 'orderDetail.fields.packagers' : 'orderDetail.fields.washers')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {active.map((w) => (
                <span
                  key={w.workerId}
                  className="rounded-full border border-border bg-muted/40 px-3 py-1 text-xs"
                >
                  {w.worker?.fullName ?? '—'}
                  {w.isLead ? ` (${t('tasks.washers.lead')})` : ''}
                  {w.share != null && w.share !== ''
                    ? ` · ${shareToPercent(w.share)}%`
                    : ''}
                </span>
              ))}
            </div>
          </div>

          {pending.length > 0 && (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 dark:border-amber-800/50 dark:bg-amber-950/20">
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                {t(`${tkey}.pendingRequests`)}
              </p>
              {pending.map((w) => (
                <div key={w.workerId} className="flex items-center justify-between gap-2">
                  <span className="text-sm">{w.worker?.fullName ?? '—'}</span>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2"
                      onClick={() => approve.mutate({ itemId, workerId: w.workerId })}
                      disabled={approve.isPending}
                    >
                      {t('tasks.washers.approve')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-destructive"
                      onClick={() => reject.mutate({ itemId, workerId: w.workerId })}
                      disabled={reject.isPending}
                    >
                      {t('tasks.washers.reject')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              {t(`${tkey}.assignHelpers`)}
            </p>
            <SearchableMultiSelect
              values={selection}
              onValuesChange={handleSelectionChange}
              options={options.map((o) => ({ value: o.id, label: o.fullName }))}
              placeholder={t(`${tkey}.selectPlaceholder`)}
              searchPlaceholder={t('common.search.placeholder')}
              emptyMessage={t('common.search.noResults')}
            />
          </div>

          {teamRows.length > 0 && (
            <TeamShareFields
              kind={kind}
              rows={teamRows}
              percents={percents}
              onPercentsChange={setPercents}
              onEqualize={() => setPercents(equalPercents(teamIds))}
            />
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={handleSave} disabled={saving || !sumOk}>
            {t('common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
