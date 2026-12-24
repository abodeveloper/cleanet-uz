import { useState } from 'react';
import {
  AlarmClock,
  Eye,
  Pencil,
  Plus,
  SquareArrowOutUpRight,
  Trash2,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState } from '@/components/common';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { appToast } from '@/lib/app-toast';
import {
  ALERTS_MAX_OPEN,
  alertHref,
  alertText,
  sortAlerts,
  type AssistantAlert,
} from '@/modules/ai-assistant';
import { alertsApi, useAssistantAlerts } from '@/modules/ai-assistant/alerts-api';
import { statusOf } from '@/modules/ai-assistant/threads-api';
import { AssistantListLoading, AssistantListRow, type RowAction } from './AssistantListRow';
import { AssistantReminderDialog } from './AssistantReminderDialog';

const KIND_ICON: Record<AssistantAlert['kind'], LucideIcon> = {
  reminder: AlarmClock,
  order_watch: Eye,
  metric_watch: TrendingUp,
};

type Reminder = Extract<AssistantAlert, { kind: 'reminder' }>;

/**
 * «Eslatmalar» — xodimning ochiq eslatma va kuzatuvlari: qo'shish, vaqtini
 * surish, nimaga tegishli ekanini ochish, o'chirish. Kuzatuv faqat chatda
 * qo'yiladi: uning sharti so'z bilan aytiladi («1 mln dan kam bo'lsa»).
 */
export function AssistantAlertsList({
  inSidebar,
  onNavigate,
}: {
  inSidebar: boolean;
  /** Buyurtma ochilganda (telefonda panel yopiladi). */
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const navigate = useNavigate();
  const { alerts, loading, failed, refresh } = useAssistantAlerts(true);
  /** Oyna: `new` — yangi, eslatma — tahrirlash. */
  const [editing, setEditing] = useState<Reminder | 'new' | null>(null);
  const [removing, setRemoving] = useState<AssistantAlert | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async (a: AssistantAlert) => {
    setBusy(true);
    try {
      await alertsApi.remove(a.kind, a.id);
      toast.success(t('assistant.alerts.removed'));
    } catch (err) {
      // «Tugagan» faqat server shunday desa: internet uzilganda ham shu
      // aytilib, eslatma esa ro'yxatda qolardi.
      if (statusOf(err) === 404) toast.message(t('assistant.alerts.gone'));
      else appToast.error(t('assistant.alerts.removeFailed'));
    } finally {
      setBusy(false);
      setRemoving(null);
      refresh();
    }
  };

  if (loading) return <AssistantListLoading rows={3} />;
  if (failed) {
    return (
      <EmptyState
        bare
        scene={false}
        icon={AlarmClock}
        title={t('assistant.alerts.failed')}
        description={t('assistant.historyFailedText')}
        action={
          <Button variant="outline" onClick={refresh}>
            {t('assistant.retry')}
          </Button>
        }
      />
    );
  }

  const list = sortAlerts(alerts ?? []);
  // Hamkasb qo'ygani chegaraga kirmaydi (server ham shunday sanaydi).
  const full =
    list.filter((a) => !(a.kind === 'reminder' && a.fromName)).length >= ALERTS_MAX_OPEN;
  const addButton = (
    <Button variant="outline" className="w-full" disabled={full} onClick={() => setEditing('new')}>
      <Plus className="size-4" />
      {t('assistant.alerts.add')}
    </Button>
  );

  const row = (a: AssistantAlert) => {
    const Icon = KIND_ICON[a.kind];
    const { title, detail } = alertText(a, t, formatDateTime);
    const href = alertHref(a);
    // Hamkasb qo'yganini faqat o'sha hamkasb o'zgartiradi — tugma aldamasin.
    const foreign = a.kind === 'reminder' && !!a.fromName;
    const edit = a.kind === 'reminder' && !foreign ? () => setEditing(a) : undefined;
    const open = href
      ? () => {
          onNavigate?.();
          navigate(href);
        }
      : undefined;
    const actions: RowAction[] = [
      ...(edit ? [{ label: t('assistant.alerts.edit'), icon: Pencil, onSelect: edit }] : []),
      ...(open
        ? [
            {
              label: t(
                a.kind === 'reminder' && a.requestId
                  ? 'assistant.alerts.openRequest'
                  : 'assistant.alerts.openOrder',
              ),
              icon: SquareArrowOutUpRight,
              onSelect: open,
            },
          ]
        : []),
      ...(foreign
        ? []
        : [
            {
              label: t('assistant.alerts.remove'),
              icon: Trash2,
              onSelect: () => setRemoving(a),
              danger: true,
            },
          ]),
    ];
    return (
      <AssistantListRow
        key={a.id}
        inSidebar={inSidebar}
        menuLabel={t('assistant.rowMenu', { title })}
        actions={actions}
        onOpen={edit ?? open}
      >
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm leading-snug text-foreground">{title}</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
            {detail}
          </span>
        </span>
      </AssistantListRow>
    );
  };

  const reminders = list.filter((a) => a.kind === 'reminder');
  const watches = list.filter((a) => a.kind !== 'reminder');

  return (
    <div className="space-y-4">
      {list.length === 0 ? (
        <EmptyState
          bare
          scene={false}
          icon={AlarmClock}
          title={t('assistant.alerts.empty')}
          description={t('assistant.alerts.emptyHint')}
          action={addButton}
        />
      ) : (
        <>
          <div className="space-y-2">
            {addButton}
            {full && (
              <p className="px-1 text-[13px] leading-snug text-muted-foreground">
                {t('assistant.alerts.limit', { max: ALERTS_MAX_OPEN })}
              </p>
            )}
          </div>
          {(
            [
              ['assistant.alerts.reminders', reminders],
              ['assistant.alerts.watches', watches],
            ] as const
          ).map(([label, items]) =>
            items.length ? (
              <section key={label}>
                <h3 className="mb-1 px-2.5 text-xs font-medium text-muted-foreground">
                  {t(label)}
                </h3>
                <ul className="space-y-0.5">{items.map(row)}</ul>
              </section>
            ) : null,
          )}
        </>
      )}

      {editing && (
        <AssistantReminderDialog
          reminder={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={refresh}
        />
      )}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && !busy && setRemoving(null)}
        title={t('assistant.alerts.removeTitle')}
        description={t('assistant.alerts.removeBody', {
          title: removing ? alertText(removing, t, formatDateTime).title : '',
        })}
        confirmLabel={t('assistant.alerts.remove')}
        confirmVariant="destructive"
        isLoading={busy}
        onConfirm={() => removing && void remove(removing)}
      />
    </div>
  );
}
