import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Inbox, RefreshCw, Truck, PackageCheck, User } from 'lucide-react';
import { type IntakeOrder, useConfirmIntake } from '@/modules/orders';
import { ConfirmDialog } from '@/components/common';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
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
import { DefectView } from '@/components/orders/DefectView';
import {
  RewashCategoryFields,
  canSubmitRewash,
} from '@/components/orders/RewashCategoryFields';
import type { RewashCategory } from '@/modules/orders/rewash-categories';
import { formatRewashDisplay } from '@/modules/orders/format-rewash';
import { IntakeIntentBadge, resolveIntakeIntent } from '@/components/orders/IntakeIntentBadge';
import { PriorityBadge } from './TaskCards';
import { formatPhoneOrDash } from '@/lib/phone';
import { toDatetimeLocalValue } from '@/lib/format-date';
import { orderCardHighlightClass } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

type Disposition = 'storage' | 'rewash' | 'reschedule';

export function IntakeCard({ order }: { order: IntakeOrder }) {
  const { t } = useTranslation();
  const { orderStatus, rewashCategories } = useLabels();
  const confirmIntake = useConfirmIntake();

  const reason = order.intakeReason;
  const intakeIntent = resolveIntakeIntent(reason, order.intakeDisposition);
  const [simpleConfirmOpen, setSimpleConfirmOpen] = useState(false);
  const [dispositionOpen, setDispositionOpen] = useState(false);
  const [dispositionConfirmOpen, setDispositionConfirmOpen] = useState(false);
  const [disposition, setDisposition] = useState<Disposition>('storage');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState<RewashCategory | ''>('');
  const [extraCategories, setExtraCategories] = useState<RewashCategory[]>([]);
  const [expectedAt, setExpectedAt] = useState('');

  const handleAccept = async () => {
    await confirmIntake.mutateAsync({ orderId: order.id });
    setSimpleConfirmOpen(false);
  };

  const handleAcceptNotAccepted = async () => {
    if (disposition === 'rewash' && !canSubmitRewash(category, note)) return;
    await confirmIntake.mutateAsync({
      orderId: order.id,
      disposition,
      category: disposition === 'rewash' ? category : undefined,
      extraCategories:
        disposition === 'rewash' && extraCategories.length
          ? extraCategories
          : undefined,
      note: note.trim() || undefined,
      expectedRetrievalAt:
        disposition === 'storage' ? expectedAt || undefined : undefined,
    });
    setDispositionConfirmOpen(false);
    setDispositionOpen(false);
  };

  const orderLabel = `#${order.orderNumber}`;
  const customerLabel = order.customer?.fullName ?? '—';
  const simpleConfirmTitle =
    reason === 'rework'
      ? t('tasks.confirm.intakeReworkTitle')
      : t('tasks.confirm.intakePickupTitle');
  const simpleConfirmDesc =
    reason === 'rework'
      ? t('tasks.confirm.intakeReworkDesc', {
          order: orderLabel,
          customer: customerLabel,
        })
      : t('tasks.confirm.intakePickupDesc', {
          order: orderLabel,
          customer: customerLabel,
        });

  return (
    <Card
      className={orderCardHighlightClass({
        priority: order.priority,
        status: order.status,
      })}
    >
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">#{order.orderNumber}</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <IntakeIntentBadge
              reason={reason}
              disposition={order.intakeDisposition}
            />
            <PriorityBadge priority={order.priority} />
            <StatusBadge status={order.status} labels={orderStatus} />
          </div>
        </div>
        <div className="space-y-1 text-sm">
          <p className="font-medium">{order.customer?.fullName}</p>
          <p className="text-muted-foreground">
            {formatPhoneOrDash(order.customer?.phoneNumber)}
          </p>
        </div>
        {order.driverName && (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <User className="size-3.5 shrink-0" />
            {t('tasks.intake.broughtBy', { name: order.driverName })}
          </p>
        )}

        {order.items && order.items.length > 0 && (
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t('tasks.fields.items')} ({order.itemCount})
            </p>
            <ul className="space-y-2 text-sm">
              {order.items.map((item) => (
                <li key={item.id} className="space-y-1">
                  <div>
                    <span className="font-mono text-xs">{item.shortId}</span> ·{' '}
                    {item.serviceName}
                  </div>
                  {(item.defectPhotos.length > 0 || item.defectNote) && (
                    <DefectView photos={item.defectPhotos} note={item.defectNote} />
                  )}
                  {item.isRewash &&
                    (item.rewashPhotos.length > 0 ||
                      !!item.rewashCategory ||
                      !!item.rewashReason) && (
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
                </li>
              ))}
            </ul>
          </div>
        )}
        {reason === 'not_accepted' && order.storageReason && (
          <p className="text-sm text-muted-foreground">
            {t('tasks.intake.notAcceptedReason', { reason: order.storageReason })}
          </p>
        )}
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {reason === 'not_accepted' ? (
          <Button
            size="sm"
            onClick={() => {
              // Haydovchi tanlovi bilan oldindan tanlangan (admin o'zgartira oladi).
              setDisposition(order.intakeDisposition ?? 'storage');
              setNote('');
              setExpectedAt(toDatetimeLocalValue(order.expectedRetrievalAt));
              setDispositionOpen(true);
            }}
            disabled={confirmIntake.isPending}
          >
            <PackageCheck className="mr-1 size-4" />
            {t('tasks.intake.acceptAction')}
          </Button>
        ) : (
          <Button
            size="sm"
            onClick={() => setSimpleConfirmOpen(true)}
            disabled={confirmIntake.isPending}
          >
            <PackageCheck className="mr-1 size-4" />
            {t('tasks.intake.acceptAction')}
          </Button>
        )}
        <Button size="sm" variant="outline" asChild>
          <Link to={`/orders/${order.id}`}>{t('tasks.actions.viewOrder')}</Link>
        </Button>
      </CardContent>

      {/* Qabul qilmadi — taqdirni tanlash */}
      <Dialog open={dispositionOpen} onOpenChange={setDispositionOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('tasks.intake.dispositionTitle')}</DialogTitle>
            <DialogDescription>
              {t('tasks.intake.dispositionHint')}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <div className="grid gap-2">
              {(
                [
                  { value: 'storage', icon: Inbox },
                  { value: 'rewash', icon: RefreshCw },
                  { value: 'reschedule', icon: Truck },
                ] as { value: Disposition; icon: typeof Inbox }[]
              ).map(({ value, icon: Icon }) => {
                const selected = disposition === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setDisposition(value)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                      selected
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:bg-muted/50'
                    }`}
                  >
                    <Icon className="size-4 shrink-0 text-muted-foreground" />
                    <span>
                      <span className="font-medium">
                        {t(`tasks.intake.disposition.${value}.label`)}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {t(`tasks.intake.disposition.${value}.hint`)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            {disposition === 'rewash' ? (
              <RewashCategoryFields
                category={category}
                extraCategories={extraCategories}
                note={note}
                onCategoryChange={setCategory}
                onExtraChange={setExtraCategories}
                onNoteChange={setNote}
              />
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t('tasks.warehouse.returnNoteLabel')}
                </label>
                <Textarea
                  rows={2}
                  placeholder={
                    disposition === 'storage'
                      ? t('tasks.warehouse.reasonPlaceholder')
                      : t('tasks.warehouse.returnNotePlaceholder')
                  }
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            )}
            {disposition === 'storage' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t('tasks.warehouse.expectedLabel')}
                </label>
                <Input
                  type="datetime-local"
                  value={expectedAt}
                  onChange={(e) => setExpectedAt(e.target.value)}
                />
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDispositionOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() => {
                if (
                  disposition === 'rewash' &&
                  !canSubmitRewash(category, note)
                ) {
                  return;
                }
                setDispositionConfirmOpen(true);
              }}
              disabled={
                disposition === 'rewash' && !canSubmitRewash(category, note)
              }
            >
              {t('tasks.intake.acceptAction')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={simpleConfirmOpen}
        onOpenChange={setSimpleConfirmOpen}
        title={simpleConfirmTitle}
        description={simpleConfirmDesc}
        onConfirm={() => void handleAccept()}
        isLoading={confirmIntake.isPending}
        confirmLabel={t('tasks.intake.acceptAction')}
        confirmVariant="default"
      />

      <ConfirmDialog
        open={dispositionConfirmOpen}
        onOpenChange={setDispositionConfirmOpen}
        title={t('tasks.confirm.intakeNotAcceptedTitle')}
        description={t('tasks.confirm.intakeNotAcceptedDesc', {
          order: orderLabel,
          customer: customerLabel,
          disposition: t(`tasks.intake.disposition.${disposition}.label`),
          intent: intakeIntent
            ? t(`tasks.intake.intent.${intakeIntent}`)
            : t('tasks.intake.intent.unknown'),
        })}
        onConfirm={() => void handleAcceptNotAccepted()}
        isLoading={confirmIntake.isPending}
        confirmLabel={t('tasks.intake.acceptAction')}
        confirmVariant="default"
      />
    </Card>
  );
}
