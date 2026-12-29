import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlarmClock,
  CalendarClock,
  Check,
  Eye,
  Flame,
  Loader2,
  Megaphone,
  MessageSquare,
  MessageSquareWarning,
  Send,
  NotebookPen,
  PhoneCall,
  UserCheck,
  UserX,
  RotateCcw,
  Truck,
  TrendingUp,
  X,
  BellOff,
  HandCoins,
  Link2,
  ReceiptText,
  FilePlus2,
  Ban,
  type LucideIcon,
} from 'lucide-react';
import { queryKeys } from '@/api';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { alertsApi, ASSISTANT_ALERTS_KEY } from '@/modules/ai-assistant/alerts-api';
import {
  actionCardText,
  actionResultText,
  actionUndoOf,
  aiAssistantApi,
  isActionExpired,
  type AssistantActionCard as Card,
} from '@/modules/ai-assistant';
import { actionSpoken } from '@/modules/ai-assistant/action-spoken';
import { tellTalk } from '@/stores/assistant-talk-store';
import { useAssistantUiStore } from '@/stores/assistant-ui-store';

/**
 * AI taklif qilgan amalning TASDIQ KARTASI. Amal faqat «Bajarish» bosilganda
 * bajariladi — server tokenni tekshirib, oddiy servisni chaqiradi.
 * Holat suhbat tarixida saqlanadi: qayta ochilgan suhbatda bajarilgan
 * karta yana bosilmaydi.
 */
/** Har amal turi o'z ikonkasi bilan — karta nimani qilishi bir qarashda bilinsin. */
const ACTION_ICON: Record<Card['type'], LucideIcon> = {
  mark_urgent: Flame,
  watch_order: Eye,
  schedule_call: CalendarClock,
  assign_driver: Truck,
  reschedule_order: CalendarClock,
  change_order: CalendarClock,
  close_complaint: Check,
  open_complaint: MessageSquareWarning,
  lead_outcome: PhoneCall,
  mark_absent: UserX,
  assign_lead: UserCheck,
  decide_request: ReceiptText,
  add_order_note: NotebookPen,
  remind_me: AlarmClock,
  message_staff: MessageSquare,
  message_customer: Send,
  message_group: MessageSquare,
  tell_office: Megaphone,
  watch_metric: TrendingUp,
  stop_metric_watch: BellOff,
  record_expense: ReceiptText,
  receive_debt: HandCoins,
  send_pay_link: Link2,
  create_order_draft: FilePlus2,
  cancel_order: Ban,
};

/** Pul va mijoz o'zgartiradigan amallar — chiqim, qarz va hisobot ekranlari ham yangilansin. */
const REFRESHES_MONEY: ReadonlySet<Card['type']> = new Set([
  'record_expense',
  'receive_debt',
  'send_pay_link',
  'create_order_draft',
  'cancel_order',
  // Tur o'zgarsa buyurtma summasi ham o'zgaradi.
  'change_order',
  'decide_request',
]);
const MONEY_KEYS = [
  queryKeys.customers.all,
  queryKeys.expenses.all,
  ['payments'],
  ['reports'],
];

export function AssistantActionCard({
  messageId,
  action,
}: {
  messageId: string;
  action: Card;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const queryClient = useQueryClient();
  const updateAction = useAssistantUiStore((s) => s.updateAction);
  const appendResult = useAssistantUiStore((s) => s.appendResult);
  /** Natija suhbatda AYTILADI: kartadagi mayda yozuvni odam ko'rmay qolardi. */
  const announce = (state: 'done' | 'failed' | 'cancelled', note?: string) => {
    const text = actionSpoken(t, state, action.type, note);
    appendResult(messageId, text);
    tellTalk(text);
  };
  const [running, setRunning] = useState(false);

  const { title, lines } = actionCardText(action, t, formatDateTime);
  const state = action.state ?? 'pending';
  const expired = state === 'pending' && isActionExpired(action);
  // Xatodan keyin qayta bosish mumkin: server bajarilmagan kartani yopmaydi.
  const canRetry = state === 'failed' && !isActionExpired(action);
  const Icon = ACTION_ICON[action.type];

  const confirm = async () => {
    setRunning(true);
    try {
      const result = await aiAssistantApi.confirmAction(action.token);
      const note = actionResultText(result, t, formatDateTime);
      updateAction(messageId, action.token, {
        state: 'done',
        note,
        undo: actionUndoOf(result),
        orderId: result.type === 'create_order_draft' ? result.orderId : undefined,
      });
      announce('done', note);
      void queryClient.invalidateQueries({ queryKey: ASSISTANT_ALERTS_KEY });
      // Ro'yxatlar yangi holatni ko'rsatsin (shoshilinch belgisi, qo'ng'iroqlar navbati).
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.followUps.all });
      if (action.type === 'mark_absent') {
        void queryClient.invalidateQueries({ queryKey: ['attendance'] });
      }
      if (action.type === 'lead_outcome' || action.type === 'assign_lead') {
        void queryClient.invalidateQueries({ queryKey: ['order-requests'] });
      }
      if (action.type === 'close_complaint' || action.type === 'open_complaint') {
        void queryClient.invalidateQueries({ queryKey: ['quality-complaints'] });
      }
      if (REFRESHES_MONEY.has(action.type)) {
        for (const key of MONEY_KEYS) {
          void queryClient.invalidateQueries({ queryKey: key });
        }
      }
    } catch (err: unknown) {
      const raw = (err as { response?: { data?: { message?: string | string[] } } })
        ?.response?.data?.message;
      const note = Array.isArray(raw)
        ? raw.join(', ')
        : raw || t('assistant.actions.failed');
      updateAction(messageId, action.token, { state: 'failed', note });
      announce('failed', raw ? note : undefined);
    } finally {
      setRunning(false);
    }
  };

  // Qo'yilgan eslatma/kuzatuvni shu kartaning o'zidan bekor qilish.
  const undo = async () => {
    if (!action.undo) return;
    setRunning(true);
    try {
      await alertsApi.remove(action.undo.kind, action.undo.id);
    } catch {
      toast.message(t('assistant.alerts.gone'));
    } finally {
      updateAction(messageId, action.token, { state: 'cancelled', undo: undefined });
      announce('cancelled');
      void queryClient.invalidateQueries({ queryKey: ASSISTANT_ALERTS_KEY });
      setRunning(false);
    }
  };

  return (
    <div
      className={cn(
        'rounded-lg border p-3',
        // Kutayotgan karta ajralib tursin (bosish kerak), hal bo'lgani — sokin.
        state === 'pending' && !expired
          ? 'border-primary/50 bg-primary/5'
          : state === 'failed'
            ? 'border-destructive/30 bg-destructive/5'
            : 'border-border/70 bg-muted/30',
      )}
    >
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
          <Icon className="size-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-medium leading-snug text-foreground">{title}</div>
          {/* Birinchi qator — asosiy fakt (qachon, sabab, matn), qolgani izoh. */}
          {lines.map((line, i) => (
            <div
              key={line}
              className={cn(
                i === 0
                  ? 'mt-1 text-[13px] text-foreground/85'
                  : 'mt-0.5 text-xs text-muted-foreground',
              )}
            >
              {line}
            </div>
          ))}
        </div>
      </div>

      {state === 'pending' && !expired && (
        <div className="mt-2.5 flex gap-2">
          <Button size="sm" onClick={confirm} disabled={running}>
            {running ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            {t('assistant.actions.confirm')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={running}
            onClick={() => {
              updateAction(messageId, action.token, { state: 'cancelled' });
              announce('cancelled');
            }}
          >
            {t('assistant.actions.cancel')}
          </Button>
        </div>
      )}

      {(state !== 'pending' || expired) && (
        <div
          className={cn(
            'mt-2 flex items-center gap-1.5 text-xs font-medium',
            state === 'done' && 'text-success',
            state === 'failed' && 'text-destructive',
            (state === 'cancelled' || state === 'replaced' || expired) && 'text-muted-foreground',
          )}
        >
          {state === 'done' ? <Check className="size-3.5" /> : <X className="size-3.5" />}
          <span className="min-w-0">
            {expired
              ? t('assistant.actions.expired')
              : state === 'replaced'
                ? t('assistant.actions.createOrderDraft.replaced')
              : state === 'cancelled'
                ? t('assistant.actions.cancelled')
                : action.note}
          </span>
          {state === 'done' && action.undo && (
            <button
              type="button"
              disabled={running}
              onClick={() => void undo()}
              className="ml-auto shrink-0 rounded-md px-1.5 py-0.5 font-medium text-muted-foreground underline-offset-2 hover:text-destructive hover:underline disabled:opacity-50"
            >
              {t('assistant.alerts.undo')}
            </button>
          )}
          {state === 'done' && action.orderId && (
            <Link
              to={`/orders/${action.orderId}`}
              className="ml-auto shrink-0 rounded-md px-1.5 py-0.5 text-success underline-offset-2 hover:underline"
            >
              {t('assistant.actions.openOrder')}
            </Link>
          )}
        </div>
      )}

      {canRetry && (
        <Button
          size="sm"
          variant="outline"
          className="mt-2"
          disabled={running}
          onClick={() => void confirm()}
        >
          {running ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />}
          {t('assistant.actions.retry')}
        </Button>
      )}
    </div>
  );
}
