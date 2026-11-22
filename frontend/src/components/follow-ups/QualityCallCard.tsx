import { useState } from 'react';
import { RatingReasonPicker } from '@/components/quality/RatingReasonPicker';
import { RatingScalePicker } from '@/components/quality/RatingScalePicker';
import { ComplaintItemsPicker } from '@/components/quality/ComplaintItemsPicker';
import { complaintPickItems } from '@/modules/quality-complaints';
import { useOrder } from '@/modules/orders';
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
import { surfaceInsetPanel } from '@/lib/semantic-surfaces';
import { formatPhoneOrDash, toTelHref } from '@/lib/phone';
import {
  useCompleteQualityCall,
  useRescheduleFollowUp,
  qualityCompletionLabelKey,
  type FollowUpQueueItem,
  type QualityCallResult,
} from '@/modules/follow-ups';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { FulfillmentModeBadge } from '@/components/orders/FulfillmentModeBadge';
import { RatingStars } from '@/components/common';
import { useManagerAccess } from '@/lib/use-manager-access';

function accentClass(urgency: FollowUpQueueItem['urgency'], locked: boolean) {
  if (locked) return 'border-l-[3px] border-l-muted-foreground/35';
  if (urgency === 'overdue') return 'border-l-[3px] border-l-destructive';
  return 'border-l-[3px] border-l-purple-500 dark:border-l-purple-400';
}

function statusBadgeClass(urgency: FollowUpQueueItem['urgency'], locked: boolean) {
  if (locked) {
    return 'bg-muted text-muted-foreground';
  }
  if (urgency === 'overdue') {
    return 'bg-destructive/10 text-destructive';
  }
  return 'bg-primary/10 text-primary';
}

export function QualityCallCard({ item }: { item: FollowUpQueueItem }) {
  const { t } = useTranslation();
  const { customers: canWork } = useManagerAccess();
  const { formatDateTime } = useFormatDate();
  const complete = useCompleteQualityCall();
  const reschedule = useRescheduleFollowUp();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState<string>('');
  const [itemIds, setItemIds] = useState<string[]>([]);
  // Buyumlar faqat oyna ochilganda — «qaysi buyumda?» uchun.
  const { data: order } = useOrder(feedbackOpen ? item.order?.id : undefined);
  const [scheduledAt, setScheduledAt] = useState(() =>
    toDatetimeLocalValue(item.scheduledAt),
  );

  if (!item.customer) return null;

  const locked = item.urgency === 'upcoming';
  const telHref = toTelHref(item.customer.phoneNumber);
  // Botdagi bilan bitta shkala: 1–3 — shikoyat (sabab yoki izoh kerak).
  const complaint = rating != null && rating <= 3;
  const result: QualityCallResult =
    rating == null ? 'satisfied' : rating >= 4 ? 'satisfied' : rating === 3 ? 'neutral' : 'dissatisfied';
  const canSubmit = rating != null && (!complaint || !!reason || note.trim().length > 0);
  const completionAt = item.order?.deliveredAt;

  const closeFeedback = (open: boolean) => {
    setFeedbackOpen(open);
    if (!open) {
      setRating(null);
      setNote('');
      setReason('');
      setItemIds([]);
    }
  };

  return (
    <Card
      className={cn(
        'overflow-hidden shadow-sm transition-shadow hover:shadow-md',
        accentClass(item.urgency, locked),
      )}
    >
      <div className="border-b border-border/60 bg-gradient-to-r from-purple-50/90 via-background to-background px-3 py-2.5 dark:from-purple-950/25">
        <div className="flex items-start gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-purple-100 text-purple-600 dark:bg-purple-950/50 dark:text-purple-300">
            <Sparkles className="size-4" />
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
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
                {t('followUps.quality.badge')}
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
                  statusBadgeClass(item.urgency, locked),
                )}
              >
                {locked ? (
                  <>
                    <Lock className="size-3" />
                    {t('followUps.quality.activatesLater')}
                  </>
                ) : item.urgency === 'overdue' ? (
                  t('followUps.filters.overdue')
                ) : (
                  t('followUps.filters.today')
                )}
              </span>
            </div>
          </div>
        </div>
      </div>

      <CardContent className="space-y-3 p-3">
        {item.order ? (
          <div className={cn(surfaceInsetPanel(), 'space-y-1.5 p-2.5')}>
            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                to={`/orders/${item.order.id}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <ShoppingBag className="size-3.5 shrink-0" />
                {t('followUps.quality.orderLabel', {
                  number: item.order.orderNumber,
                })}
              </Link>
              <FulfillmentModeBadge mode={item.order.fulfillmentMode} short />
            </div>
            {completionAt ? (
              <p className="text-xs text-muted-foreground">
                {t(qualityCompletionLabelKey(item.order.fulfillmentMode), {
                  date: formatDateTime(completionAt),
                })}
              </p>
            ) : null}
            {/* Mijoz botda baholagan — operator muammoni bilib qo'ng'iroq
                qilsin (yuqori baho qo'ng'iroqni o'zi yopadi). */}
            {item.order.customerRating ? (
              <div className="space-y-0.5 pt-0.5">
                <p className="flex flex-wrap items-center gap-2 text-xs font-medium">
                  {t('customerRating.inBot')}
                  <RatingStars rating={item.order.customerRating} />
                </p>
                {item.order.customerRatingReason ? (
                  <p className="text-xs font-medium">
                    {t('qualityComplaints.reasonLabel')}:{' '}
                    {t(`ratingReasons.${item.order.customerRatingReason}`)}
                  </p>
                ) : null}
                {item.order.customerRatingComment ? (
                  <p className="text-xs text-muted-foreground">
                    «{item.order.customerRatingComment}»
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="rounded-lg border border-purple-200/70 bg-purple-50/50 px-3 py-2 dark:border-purple-900/40 dark:bg-purple-950/20">
          <p className="text-xs font-medium leading-relaxed text-purple-950 dark:text-purple-100">
            {t('followUps.quality.prompt')}
          </p>
          {item.notes ? (
            <p className="mt-1 text-xs text-purple-900/75 dark:text-purple-200/80">
              {item.notes}
            </p>
          ) : null}
        </div>

        {locked ? (
          <p className="text-xs text-muted-foreground">
            {t('followUps.quality.lockedHint')}
          </p>
        ) : null}

        {canWork ? (
        <div className="flex flex-col gap-2 border-t border-border/60 pt-3 sm:flex-row sm:flex-wrap">
          <Button
            size="sm"
            className="w-full bg-purple-600 text-white shadow-sm shadow-purple-600/20 hover:bg-purple-700 hover:text-white sm:w-auto dark:bg-purple-600 dark:text-white dark:hover:bg-purple-500"
            onClick={() => setFeedbackOpen(true)}
            disabled={locked}
          >
            <MessageSquare size={14} />
            {t('followUps.quality.actions.recordFeedback')}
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
            className="w-full sm:w-auto"
            onClick={() => setRescheduleOpen(true)}
          >
            <CalendarClock size={14} />
            {t('followUps.actions.reschedule')}
          </Button>
        </div>
        ) : null}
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
            <RatingScalePicker value={rating} onChange={setRating} />
            {complaint ? (
              <>
                <ComplaintItemsPicker
                  items={complaintPickItems(order?.items)}
                  value={itemIds}
                  onChange={setItemIds}
                />
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                    {t('qualityComplaints.reasonLabel')}
                  </label>
                  {/* Botdagi sabablar bilan BITTA ro'yxat — natijada sanaladi. */}
                  <RatingReasonPicker value={reason} onChange={setReason} />
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {t('qualityComplaints.callHint')}
                  </p>
                </div>
              </>
            ) : null}
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('followUps.quality.feedback.noteLabel')}
                {complaint && !reason ? ' *' : ''}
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
                  {
                    id: item.id,
                    result,
                    note: note.trim() || undefined,
                    reason: complaint && reason ? reason : undefined,
                    rating: rating ?? undefined,
                    itemIds: complaint ? itemIds : undefined,
                  },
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
