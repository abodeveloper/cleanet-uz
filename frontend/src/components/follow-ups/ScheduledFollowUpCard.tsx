import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, ClipboardList, PhoneCall, X } from 'lucide-react';
import { CustomerSegmentBadge } from '@/components/customers/CustomerSegmentBadge';
import { TimeCountdownBadge } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
import { FollowUpCompleteFields } from '@/components/follow-ups/FollowUpCompleteFields';
import { useFormatDate } from '@/i18n/useFormatDate';
import { toDatetimeLocalValue } from '@/lib/format-date';
import { surfaceInsetPanel } from '@/lib/semantic-surfaces';
import { formatPhoneOrDash, toTelHref } from '@/lib/phone';
import { BOT_REQUEST_REASON } from '@/modules/follow-ups/operator-call-reasons';
import {
  buildFollowUpOrderHref,
  formatOperatorCallReason,
  useCompleteFollowUp,
  useCancelFollowUp,
  useRescheduleFollowUp,
  canSubmitCompleteFollowUp,
  emptyCompleteFollowUpInput,
  type FollowUpQueueItem,
  type CompleteFollowUpInput,
} from '@/modules/follow-ups';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

function accentClass(urgency: FollowUpQueueItem['urgency']) {
  if (urgency === 'overdue') return 'border-l-[3px] border-l-destructive';
  if (urgency === 'today') return 'border-l-[3px] border-l-primary';
  return 'border-l-[3px] border-l-muted-foreground/35';
}

function statusBadgeClass(urgency: FollowUpQueueItem['urgency']) {
  if (urgency === 'overdue') return 'bg-destructive/10 text-destructive';
  if (urgency === 'today') return 'bg-primary/10 text-primary';
  return 'bg-muted text-muted-foreground';
}

type Props = {
  item: FollowUpQueueItem;
  allowOrder?: boolean;
};

export function ScheduledFollowUpCard({ item, allowOrder = true }: Props) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const navigate = useNavigate();
  const complete = useCompleteFollowUp();
  const cancel = useCancelFollowUp();
  const reschedule = useRescheduleFollowUp();
  const [completeOpen, setCompleteOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [completeForm, setCompleteForm] = useState<CompleteFollowUpInput>(() =>
    emptyCompleteFollowUpInput(allowOrder ? 'order' : 'call_later'),
  );
  const [scheduledAt, setScheduledAt] = useState(() =>
    toDatetimeLocalValue(item.scheduledAt),
  );
  const [notes, setNotes] = useState(item.notes ?? '');

  if (!item.customer) return null;

  const isOrderResult = completeForm.result === 'order';
  const canSubmitComplete = canSubmitCompleteFollowUp(completeForm);
  const telHref = toTelHref(item.customer.phoneNumber);
  const reasonText = formatOperatorCallReason(
    item.reasonCategory,
    item.notes,
    t,
    'followUpDeferReasons',
  );

  const openCompleteDialog = () => {
    setCompleteForm(emptyCompleteFollowUpInput(allowOrder ? 'order' : 'call_later'));
    setCompleteOpen(true);
  };

  return (
    <Card
      className={cn(
        'overflow-hidden shadow-sm transition-shadow hover:shadow-md',
        accentClass(item.urgency),
      )}
    >
      <div className="border-b border-border/60 bg-gradient-to-r from-primary/5 via-background to-background px-3 py-2.5 dark:from-primary/10">
        <div className="flex items-start gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary dark:bg-primary/15">
            <CalendarClock className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold tracking-tight">
              {item.customer.fullName}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatPhoneOrDash(item.customer.phoneNumber)}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <CustomerSegmentBadge segment={item.customer.segment} />
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                {item.reasonCategory === BOT_REQUEST_REASON
                  ? t('followUps.botRequestBadge')
                  : t('followUps.scheduledBadge')}
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
                  statusBadgeClass(item.urgency),
                )}
              >
                {t(`followUps.filters.${item.urgency}`)}
              </span>
              <TimeCountdownBadge targetAt={item.scheduledAt} />
            </div>
          </div>
        </div>
      </div>

      <CardContent className="space-y-3 p-3">
        <div className={cn(surfaceInsetPanel(), 'p-2.5')}>
          <p className="text-xs font-medium text-foreground">
            {t('followUps.scheduledAt', {
              date: formatDateTime(item.scheduledAt),
            })}
          </p>
        </div>

        {reasonText ? (
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 dark:border-primary/30 dark:bg-primary/10">
            <p className="text-xs leading-relaxed text-foreground/90">
              {reasonText}
            </p>
          </div>
        ) : null}

        <div className="flex flex-col gap-2 border-t border-border/60 pt-3 sm:flex-row sm:flex-wrap">
          <Button size="sm" className="w-full sm:w-auto" onClick={openCompleteDialog}>
            <ClipboardList size={14} />
            {t('followUps.actions.recordOutcome')}
          </Button>
          {telHref ? (
            <Button size="sm" variant="outline" className="w-full sm:w-auto" asChild>
              <a href={telHref}>
                <PhoneCall size={14} />
                {t('followUps.actions.call')}
              </a>
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            className="w-full sm:w-auto"
            onClick={() => setRescheduleOpen(true)}
          >
            <CalendarClock size={14} />
            {t('followUps.actions.reschedule')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="w-full border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700 sm:w-auto dark:border-red-800 dark:hover:bg-red-950/30"
            onClick={() => setCancelOpen(true)}
            disabled={cancel.isPending}
          >
            <X size={14} />
            {t('followUps.actions.cancel')}
          </Button>
        </div>
      </CardContent>

      <Dialog
        open={completeOpen}
        onOpenChange={(open) => {
          setCompleteOpen(open);
          if (!open) {
            setCompleteForm(emptyCompleteFollowUpInput(allowOrder ? 'order' : 'call_later'));
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('followUps.complete.title')}</DialogTitle>
            <DialogDescription>{t('followUps.complete.description')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <FollowUpCompleteFields
              value={completeForm}
              onChange={setCompleteForm}
              allowOrder={allowOrder}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCompleteOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() => {
                if (isOrderResult) {
                  navigate(buildFollowUpOrderHref(item));
                  setCompleteOpen(false);
                  return;
                }
                complete.mutate(
                  { id: item.id, ...completeForm },
                  { onSuccess: () => setCompleteOpen(false) },
                );
              }}
              disabled={complete.isPending || (!isOrderResult && !canSubmitComplete)}
            >
              {isOrderResult
                ? t('followUps.complete.continueToOrder')
                : t('common.actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('followUps.reschedule.title')}</DialogTitle>
            <DialogDescription>{t('followUps.reschedule.description')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('operatorCall.fields.scheduledAt')}
              </label>
              <Input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('common.fields.notes')}
              </label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRescheduleOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() => {
                reschedule.mutate(
                  { id: item.id, scheduledAt, notes: notes || undefined },
                  { onSuccess: () => setRescheduleOpen(false) },
                );
              }}
              disabled={reschedule.isPending || !scheduledAt}
            >
              {t('common.actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={t('followUps.cancel.title')}
        description={t('followUps.cancel.description', { name: item.customer.fullName })}
        confirmLabel={t('followUps.actions.cancel')}
        confirmVariant="destructive"
        isLoading={cancel.isPending}
        onConfirm={() =>
          cancel.mutate({ id: item.id }, { onSuccess: () => setCancelOpen(false) })
        }
      />
    </Card>
  );
}
