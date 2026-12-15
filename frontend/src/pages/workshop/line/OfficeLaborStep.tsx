import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/common';
import { useLabelGate } from '@/components/item-labels/useLabelGate';
import { WasherManagerDialog } from '@/components/orders/WasherManagerDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { useOrderFormData, type QueueItem } from '@/modules/orders';
import { useAuthStore } from '@/stores/auth-store';
import { AssignWorkerDialog } from './AssignWorkerDialog';
import { laborFacts } from './labor-facts';
import { useActiveItems, type Side } from './labor-query';
import { LineList, LineRow, LineSection, PersonTag } from './LineRows';
import { WaitingQueue } from './WaitingQueue';

/**
 * Ofisning yuvish/qadoqlash bosqichi: kim nima qilyapti va navbat. Tayinlash va
 * jamoa faqat rahbarda (server ham shunday); menejer va operator — kuzatuv.
 */
export function OfficeLaborStep({ lineId, side, waiting }: { lineId: string; side: Side; waiting: number }) {
  const { t } = useTranslation();
  const active = useActiveItems(lineId, side);
  const canAssign = useAuthStore((s) => s.user?.role) === 'company_admin';
  if (active.isError && !active.data) {
    return (
      <EmptyState
        title={t('itemWorks.loadError')}
        action={<Button onClick={() => void active.refetch()}>{t('readiness.retry')}</Button>}
      />
    );
  }
  if (!active.data) return <LoadingState />;
  const items = active.data.data;
  return (
    <div className="space-y-6">
      {items.length ? (
        <LineSection title={t(side === 'wash' ? 'linePage.washing' : 'linePage.packing')}>
          <LineList>
            {items.map((item) => (
              <ActiveRow key={item.id} item={item} side={side} canManage={canAssign} />
            ))}
          </LineList>
        </LineSection>
      ) : null}
      <WaitingQueue
        lineId={lineId}
        side={side}
        empty={waiting === 0}
        hideEmpty={items.length > 0}
        row={(item) => <QueueRow key={item.id} item={item} side={side} lineId={lineId} canAssign={canAssign} />}
      />
    </div>
  );
}

function useOfficeFacts() {
  const { t } = useTranslation();
  return (item: QueueItem) => {
    const facts = laborFacts(item, t);
    return {
      ...facts,
      badges: (
        <>
          {facts.badges}
          {item.isStuck ? <Badge variant="warning">{t('linePage.stuck')}</Badge> : null}
        </>
      ),
    };
  };
}

function ActiveRow({ item, side, canManage }: { item: QueueItem; side: Side; canManage: boolean }) {
  const { t } = useTranslation();
  const facts = useOfficeFacts();
  const { data: formData } = useOrderFormData();
  const [open, setOpen] = useState(false);
  const team = (side === 'wash' ? item.washers : item.packagers) ?? [];
  const lead = team.find((m) => m.isLead) ?? team[0];
  const name =
    team.length > 1 && lead
      ? t('linePage.teamOf', { name: lead.workerName, count: team.length - 1 })
      : (lead?.workerName ?? (side === 'wash' ? item.workerName : item.packagerName) ?? '—');
  return (
    <LineRow item={facts(item)}>
      <PersonTag
        name={name}
        detail={item.stageElapsedMinutes != null ? formatDurationMinutes(item.stageElapsedMinutes, t) : null}
      />
      {canManage ? (
        <Button variant="outline" onClick={() => setOpen(true)}>
          {t('operations.workshop.manageTeam')}
        </Button>
      ) : null}
      {canManage ? (
        <WasherManagerDialog
          open={open}
          onOpenChange={setOpen}
          itemId={item.id}
          shortId={item.shortId}
          kind={side === 'wash' ? 'washer' : 'packager'}
          washers={team.map((m) => ({ ...m, approved: true, worker: { fullName: m.workerName } }))}
          washerOptions={(side === 'wash' ? formData?.washers : formData?.packagers) ?? []}
        />
      ) : null}
    </LineRow>
  );
}

function QueueRow({ item, side, lineId, canAssign }: { item: QueueItem; side: Side; lineId: string; canAssign: boolean }) {
  const { t } = useTranslation();
  const facts = useOfficeFacts();
  const labelGate = useLabelGate();
  const [open, setOpen] = useState(false);
  return (
    <LineRow item={facts(item)}>
      {canAssign ? (
        <Button
          variant="outline"
          onClick={() =>
            void labelGate.guard(
              { orderId: item.orderId, itemId: item.id, step: side === 'wash' ? 'wash_start' : 'pack_start' },
              () => setOpen(true),
            )
          }
        >
          {t('linePage.assign')}
        </Button>
      ) : null}
      {labelGate.gate}
      {open ? <AssignWorkerDialog item={item} side={side} lineId={lineId} onClose={() => setOpen(false)} /> : null}
    </LineRow>
  );
}
