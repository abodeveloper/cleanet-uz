import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  Lock,
  MessageSquare,
  PhoneCall,
  PhoneOff,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { CustomerSegmentBadge } from '@/components/customers/CustomerSegmentBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useFormatDate } from '@/i18n/useFormatDate';
import { toDatetimeLocalValue } from '@/lib/format-date';
import { formatPhoneOrDash, toTelHref } from '@/lib/phone';
import {
  QUALITY_CALL_RESULTS,
  useCompleteQualityCall,
  useRescheduleFollowUp,
  type FollowUpQueueItem,
  type QualityCallResult,
} from '@/modules/follow-ups';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { FulfillmentModeBadge } from '@/components/orders/FulfillmentModeBadge';

// Kartochka chap chekkasidagi yupqa rangli aksent — statusni bildiradi.
function accentClass(urgency: FollowUpQueueItem['urgency'], locked: boolean) {
  if (locked) return 'border-l-2 border-l-muted-foreground/30';
  if (urgency === 'overdue') return 'border-l-2 border-l-destructive';
  return 'border-l-2 border-l-primary';
}

export function QualityCallCard({ item }: { item: FollowUpQueueItem }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const complete = useCompleteQualityCall();
  const reschedule = useRescheduleFollowUp();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [result, setResult] = useState<QualityCallResult>('satisfied');
  const [note, setNote] = useState('');
  const [scheduledAt, setScheduledAt] = useState(() =>
    toDatetimeLocalValue(item.scheduledAt),
  );

  if (!item.customer) return null;

  // Navbati hali kelmagan (ertaga) — kartochka ko'rinadi, lekin baholash amallari qulflangan.
  const locked = item.urgency === 'upcoming';
  const telHref = toTelHref(item.customer.phoneNumber);
  const noteRequired = result === 'dissatisfied';
  const canSubmit = !noteRequired || note.trim().length > 0;

  const closeFeedback = (open: boolean) => {
    setFeedbackOpen(open);
    if (!open) {
      setResult('satisfied');
      setNote('');
    }
  };

  return (
    <Card className={cn('overflow-hidden', accentClass(item.urgency, locked))}>
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">{item.customer.fullName}</p>
              <CustomerSegmentBadge segment={item.customer.segment} />
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                <Sparkles className="size-3" />
                {t('followUps.quality.badge')}
              </span>
              {locked ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  <Lock className="size-3" />
                  {t('followUps.quality.activatesLater')}
                </span>
              ) : item.urgency === 'overdue' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
                  {t('followUps.filters.overdue')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                  {t('followUps.filters.today')}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatPhoneOrDash(item.customer.phoneNumber)}
            </p>
            {item.order ? (
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <Link
                  to={`/orders/${item.order.id}`}
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  <ShoppingBag className="size-3.5" />
                  {t('followUps.quality.orderLabel', {
                    number: item.order.orderNumber,
                  })}
                </Link>
                <FulfillmentModeBadge mode={item.order.fulfillmentMode} short />
                {item.order.deliveredAt ? (
                  <span className="text-muted-foreground">
                    {t('followUps.quality.deliveredAt', {
                      date: formatDateTime(item.order.deliveredAt),
                    })}
                  </span>
                ) : null}
              </p>
            ) : null}
            <p className="mt-2 text-sm font-medium text-muted-foreground">
              {t('followUps.quality.prompt')}
            </p>
            {item.notes ? (
              <p className="mt-1 text-sm text-muted-foreground">{item.notes}</p>
            ) : null}
          </div>
        </div>

        {locked ? (
          <p className="text-sm text-muted-foreground">
            {t('followUps.quality.lockedHint')}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => setFeedbackOpen(true)}
            disabled={locked}
          >
            <MessageSquare size={14} />
            {t('followUps.quality.actions.recordFeedback')}
          </Button>
          {telHref ? (
            <Button size="sm" variant="outline" asChild>
              <a href={telHref}>
                <PhoneCall size={14} />
                {t('followUps.actions.call')}
              </a>
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              complete.mutate({ id: item.id, result: 'unreachable' })
            }
            disabled={complete.isPending || locked}
          >
            <PhoneOff size={14} />
            {t('followUps.quality.actions.unreachable')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setRescheduleOpen(true)}
          >
            <CalendarClock size={14} />
            {t('followUps.actions.reschedule')}
          </Button>
        </div>
      </CardContent>

      <Dialog open={feedbackOpen} onOpenChange={closeFeedback}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('followUps.quality.feedback.title')}</DialogTitle>
            <DialogDescription>
              {t('followUps.quality.feedback.description')}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <div className="grid gap-2 sm:grid-cols-3">
              {QUALITY_CALL_RESULTS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setResult(value)}
                  className={cn(
                    'rounded-lg border p-3 text-center text-sm transition-colors',
                    result === value
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'hover:bg-muted/50',
                  )}
                >
                  {t(`followUps.quality.feedback.results.${value}`)}
                </button>
              ))}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('followUps.quality.feedback.noteLabel')}
                {noteRequired ? ' *' : ''}
              </label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('followUps.quality.feedback.notePlaceholder')}
                rows={3}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => closeFeedback(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() =>
                complete.mutate(
                  { id: item.id, result, note: note.trim() || undefined },
                  { onSuccess: () => closeFeedback(false) },
                )
              }
              disabled={complete.isPending || !canSubmit}
            >
              {t('common.actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('followUps.reschedule.title')}</DialogTitle>
            <DialogDescription>
              {t('followUps.reschedule.description')}
            </DialogDescription>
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
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRescheduleOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() =>
                reschedule.mutate(
                  { id: item.id, scheduledAt },
                  { onSuccess: () => setRescheduleOpen(false) },
                )
              }
              disabled={reschedule.isPending || !scheduledAt}
            >
              {t('common.actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
