import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  MapPin,
  Phone,
  RefreshCw,
  Clock,
  CheckCircle2,
  Package,
  Truck,
  Archive,
  StickyNote,
  Calendar,
  Banknote,
  CreditCard,
  Smartphone,
  type LucideIcon,
} from 'lucide-react';
import {
  type DriverTask,
  type DriverTaskItem,
  makeCompletePaymentSchema,
  type CompletePaymentFormData,
  useClaimPickup,
  useConfirmEnRoute,
  useRecordPickupItems,
  useSetPickupItemEvidence,
  useCompletePickup,
  useStartDelivery,
  useCompleteDelivery,
  useOrderFormData,
  useReturnToStorage,
  useReturnItemsForRewash,
} from '@/modules/orders';
import { TimeCountdownBadge, ImageUpload, MultiImageUpload, ElapsedTimeBadge } from '@/components/common';
import { resolveDriverCompletedMinutes, formatDurationMinutes } from '@/lib/stage-duration';
import { CustomerLocationLinks } from '@/components/customers/CustomerLocationLinks';
import { WaiverFields } from '@/components/orders/WaiverFields';
import { TenderLinesInput } from '@/components/orders/TenderLinesInput';
import {
  RewashCategoryFields,
  canSubmitRewash,
} from '@/components/orders/RewashCategoryFields';
import type { RewashCategory } from '@/modules/orders/rewash-categories';
import { useWaiverSettings } from '@/modules/companies';
import {
  useCollectAdvance,
  useUpdateAdvance,
  useCancelAdvance,
  useUploadPaymentReceipt,
} from '@/modules/payments';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { FormDialog, FormInput, FormSelect } from '@/components/forms';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { formatPhoneOrDash } from '@/lib/phone';
import { formatMoney, orderCardHighlightClass } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  PickupLinesEditor,
  buildPickupPayload,
  createPickupLine,
} from './PickupLinesEditor';
import {
  PriorityBadge,
  InfoRow,
  ItemsSummary,
  isDeliveryCompleted,
  getDriverTaskStatusKey,
  DriverAssignmentHint,
  DeliveredBanner,
  PickupItemRow,
  DriverLocationDialog,
} from './taskCardParts';

type AdvanceFormData = { amount: string; paymentMethod: string; receiptUrl?: string };

export function DriverTaskCard({
  task,
  phase,
  stage,
}: {
  task: DriverTask;
  phase: 'pickup' | 'delivery';
  stage?: string;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const claim = useClaimPickup();
  const enRoute = useConfirmEnRoute();
  const recordPickup = useRecordPickupItems();
  const setPickupEvidence = useSetPickupItemEvidence();
  const completePickup = useCompletePickup();
  const startDelivery = useStartDelivery();
  const completeDelivery = useCompleteDelivery();
  const collectAdvance = useCollectAdvance();
  const updateAdvance = useUpdateAdvance();
  const cancelAdvance = useCancelAdvance();
  const uploadReceipt = useUploadPaymentReceipt();
  const returnToStorage = useReturnToStorage();
  const returnForRewash = useReturnItemsForRewash();
  const { data: formData } = useOrderFormData();
  const { paymentMethods } = useLabels();

  const driverTaskStatus: Record<string, string> = {
    driver_pickup_pending: t('tasks.driver.taskStatus.pickupPending'),
    driver_pickup_en_route: t('tasks.driver.taskStatus.pickupEnRoute'),
    driver_pickup_done: t('tasks.driver.taskStatus.pickupDone'),
    driver_delivery_scheduled: t('tasks.driver.taskStatus.deliveryScheduled'),
    driver_delivery_en_route: t('tasks.driver.taskStatus.deliveryEnRoute'),
    driver_delivery_done: t('tasks.driver.taskStatus.deliveryDone'),
  };
  const displayStatusKey = getDriverTaskStatusKey(task, phase, stage);
  const deliveryCompleted = phase === 'delivery' && (stage === 'delivered' || isDeliveryCompleted(task));

  const [lines, setLines] = useState([createPickupLine()]);
  // Olib kelish: buyumlar saqlangach ro'yxat ko'rinadi; "O'zgartirish" editorni qaytaradi.
  const [editingPickup, setEditingPickup] = useState(false);
  // Nuqson dialogi uchun tanlangan buyum + ko'p rasm + izoh.
  const [evidenceItem, setEvidenceItem] = useState<DriverTaskItem | null>(null);
  const [defectPhotos, setDefectPhotos] = useState<string[]>([]);
  const [defectNote, setDefectNote] = useState('');
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [editingAdvanceId, setEditingAdvanceId] = useState<string | null>(null);
  // Chek (kvitansiya) rasmi URL'i — click/terminal to'lovlari uchun ixtiyoriy.
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [confirmCancelAdvance, setConfirmCancelAdvance] = useState(false);
  const [confirmClaim, setConfirmClaim] = useState(false);
  const [confirmEnRoute, setConfirmEnRoute] = useState(false);
  const [confirmStartDelivery, setConfirmStartDelivery] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [returnStorageOpen, setReturnStorageOpen] = useState(false);
  const [returnNote, setReturnNote] = useState('');
  const [returnCategory, setReturnCategory] = useState<RewashCategory | ''>('');
  const [returnExtra, setReturnExtra] = useState<RewashCategory[]>([]);
  // Haydovchi qaytarishda tanlaydigan taqdir ('' = bilmayman, admin hal qiladi).
  const [returnDisposition, setReturnDisposition] = useState<
    'storage' | 'rewash' | 'reschedule' | ''
  >('');
  const [returnPhotos, setReturnPhotos] = useState<string[]>([]);
  const [returnExpectedAt, setReturnExpectedAt] = useState('');
  // Qayta yuvish tanlanganda — qaysi buyumlar qayta yuviladi (qolganlari mijozda qoladi).
  const [returnItemIds, setReturnItemIds] = useState<string[]>([]);
  const services = formData?.services ?? [];
  const readOnly =
    (phase === 'pickup' && stage === 'picked_up') ||
    (phase === 'delivery' && stage === 'delivered');
  const completedMinutes = readOnly
    ? resolveDriverCompletedMinutes(task, phase)
    : null;
  const durationContext =
    task.stageDurationKind ?? (phase === 'pickup' ? 'pickup' : 'delivery');
  const pickupPayload = buildPickupPayload(lines);
  const canSubmitPickup = pickupPayload.length > 0;

  const waiverSettings = useWaiverSettings();
  const paymentSchema = useMemo(
    () => makeCompletePaymentSchema(waiverSettings.commentThreshold),
    [waiverSettings.commentThreshold],
  );
  const paymentForm = useForm<CompletePaymentFormData>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { lines: [] },
  });

  const advanceForm = useForm<AdvanceFormData>({
    defaultValues: { amount: '', paymentMethod: 'cash' },
  });

  const deliveryRemaining =
    task.totalAmount != null && task.paidAmount != null
      ? Math.max(
          0,
          Number(task.totalAmount) -
            Number(task.paidAmount) -
            Number(task.waivedAmount ?? 0),
        )
      : null;
  // Haydovchi kassaga topshirishi kerak bo'lgan naqd (o'zi yig'gan, hali topshirmagan).
  // Bu mijoz qarzidan farq qiladi: qolgan summa mijoz qarzi, haydovchiga aloqasi yo'q.
  const pendingCash = Number(task.pendingCashAmount ?? 0);
  const pendingClick = Number(task.pendingClickAmount ?? 0);
  const pendingTerminal = Number(task.pendingTerminalAmount ?? 0);

  useEffect(() => {
    if (!paymentOpen || deliveryRemaining == null) return;
    paymentForm.reset({
      lines:
        deliveryRemaining > 0
          ? [{ paymentMethod: 'cash', amount: String(deliveryRemaining), receiptUrl: null }]
          : [],
      debtDueAt: '',
      waiveAmount: '',
      waiveReason: '',
    });
  }, [paymentOpen, deliveryRemaining, paymentForm]);

  // Avans cheki (bitta usul) — TenderLinesInput'dan mustaqil, faqat avans oynasi uchun.
  const handleAdvanceReceipt = (file: File) => {
    uploadReceipt.mutate(file, { onSuccess: (url) => setReceiptUrl(url) });
  };

  const submitPickup = async () => {
    if (!canSubmitPickup) return;
    await recordPickup.mutateAsync({ orderId: task.id, lines: pickupPayload });
    setEditingPickup(false);
  };

  const openEvidence = (item: DriverTaskItem) => {
    setEvidenceItem(item);
    setDefectPhotos(item.defectPhotos ?? []);
    setDefectNote(item.defectNote ?? '');
  };

  const saveEvidence = async () => {
    if (!evidenceItem) return;
    await setPickupEvidence.mutateAsync({
      itemId: evidenceItem.id,
      photos: defectPhotos,
      note: defectNote.trim() || undefined,
    });
    setEvidenceItem(null);
  };

  const submitDeliveryWithPayment = async (data: CompletePaymentFormData) => {
    await completeDelivery.mutateAsync({ orderId: task.id, payment: data });
    setPaymentOpen(false);
  };

  const toggleReturnItem = (itemId: string) => {
    setReturnItemIds((prev) =>
      prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId],
    );
  };

  const openReturnDialog = () => {
    setReturnDisposition('');
    setReturnNote('');
    setReturnCategory('');
    setReturnExtra([]);
    setReturnPhotos([]);
    setReturnExpectedAt('');
    // Qayta yuvishda haydovchi sifatsiz buyumlarni o'zi belgilaydi.
    setReturnItemIds([]);
    setReturnStorageOpen(true);
  };

  const submitReturn = async () => {
    if (returnDisposition === 'rewash') {
      // Tanlangan buyumlar qayta yuvishga (qolganlari mijozda qoladi).
      if (!returnItemIds.length) return;
      if (!canSubmitRewash(returnCategory, returnNote)) return;
      await returnForRewash.mutateAsync({
        orderId: task.id,
        itemIds: returnItemIds,
        category: returnCategory,
        extraCategories: returnExtra.length ? returnExtra : undefined,
        note: returnNote.trim() || undefined,
        photos: returnPhotos.length ? returnPhotos : undefined,
      });
    } else {
      await returnToStorage.mutateAsync({
        orderId: task.id,
        disposition: returnDisposition || undefined,
        note: returnNote.trim() || undefined,
        expectedRetrievalAt:
          returnDisposition === 'storage'
            ? returnExpectedAt || undefined
            : undefined,
      });
    }
    setReturnStorageOpen(false);
  };

  const openCollectAdvance = () => {
    setEditingAdvanceId(null);
    setReceiptUrl(null);
    advanceForm.reset({ amount: '', paymentMethod: 'cash' });
    setAdvanceOpen(true);
  };

  const openEditAdvance = () => {
    if (!task.pendingAdvance) return;
    setEditingAdvanceId(task.pendingAdvance.id);
    setReceiptUrl(task.pendingAdvance.receiptUrl ?? null);
    advanceForm.reset({
      amount: task.pendingAdvance.amount,
      paymentMethod: task.pendingAdvance.paymentMethod,
    });
    setAdvanceOpen(true);
  };

  const submitAdvance = async (data: AdvanceFormData) => {
    const amount = Number(data.amount);
    if (!amount || amount <= 0) return;
    const receipt = data.paymentMethod !== 'cash' ? receiptUrl ?? undefined : undefined;
    if (editingAdvanceId) {
      await updateAdvance.mutateAsync({
        paymentId: editingAdvanceId,
        amount,
        paymentMethod: data.paymentMethod,
        receiptUrl: receipt,
      });
    } else {
      await collectAdvance.mutateAsync({
        orderId: task.id,
        amount,
        paymentMethod: data.paymentMethod,
        receiptUrl: receipt,
      });
    }
    setAdvanceOpen(false);
    setEditingAdvanceId(null);
    setReceiptUrl(null);
    advanceForm.reset({ amount: '', paymentMethod: 'cash' });
  };

  // Avans olib ketish paytida qabul qilinadi: buyumlar kiritilgan, hali
  // yetkazishga chiqmagan o'ziga tayinlangan buyurtma.
  const advancePickupWindow =
    phase === 'pickup' &&
    task.isAssignedToMe &&
    task.items.length > 0 &&
    (task.status === 'in_transit' || task.status === 'queued');
  // Yangi avans faqat buyurtmaga umuman avans olinmagan bo'lsa (bir marta).
  const canCollectAdvance = advancePickupWindow && !task.hasAdvance;
  // Kutilayotgan (tasdiqlanmagan) avansni tahrirlash/bekor qilish mumkin.
  const canEditAdvance = advancePickupWindow && !!task.pendingAdvance;

  return (
    <Card
      className={orderCardHighlightClass({
        priority: task.priority,
        status: task.status,
      })}
    >
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">
            #{task.orderNumber} — {task.customer?.fullName}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {phase === 'pickup' &&
              task.pickupScheduledAt &&
              task.status === 'pending' && (
                <TimeCountdownBadge targetAt={task.pickupScheduledAt} />
              )}
            {phase === 'delivery' &&
              task.deliveryScheduledAt &&
              !deliveryCompleted && (
                <TimeCountdownBadge targetAt={task.deliveryScheduledAt} />
              )}
            {readOnly && completedMinutes != null ? (
              <ElapsedTimeBadge
                completedMinutes={completedMinutes}
                mode="completed"
                context={durationContext}
              />
            ) : task.stageStartedAt || task.stageElapsedMinutes != null ? (
              <ElapsedTimeBadge
                startedAt={task.stageStartedAt}
                elapsedMinutes={task.stageElapsedMinutes}
              />
            ) : null}
            <PriorityBadge priority={task.priority} />
            <StatusBadge status={displayStatusKey} labels={driverTaskStatus} />
          </div>
        </div>

        <DriverAssignmentHint task={task} phase={phase} />
        {deliveryCompleted && (
          <DeliveredBanner
            pendingCashAmount={pendingCash}
            pendingClickAmount={pendingClick}
            pendingTerminalAmount={pendingTerminal}
            debtRemaining={deliveryRemaining ?? 0}
          />
        )}

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Phone className="size-3.5 shrink-0" />
            {formatPhoneOrDash(task.customer?.phoneNumber)}
          </div>
          <CustomerLocationLinks
            address={task.customer?.address}
            locationLat={task.customer?.locationLat}
            locationLng={task.customer?.locationLng}
            prominent
          />
        </div>

        {task.notes && (
          <InfoRow icon={StickyNote} label={t('common.fields.notes')} value={task.notes} />
        )}
        {phase === 'pickup' && task.driverNote && (
          <InfoRow
            icon={Truck}
            label={t('createOrder.fields.driverNote')}
            value={task.driverNote}
          />
        )}
        {phase === 'pickup' && task.pickupScheduledAt && (
          <InfoRow
            icon={Calendar}
            label={t('tasks.fields.pickupAt')}
            value={formatDateTime(task.pickupScheduledAt)}
          />
        )}
        {phase === 'pickup' && stage === 'picked_up' && task.pickedUpAt && (
          <InfoRow
            icon={CheckCircle2}
            label={t('tasks.driver.pickedUpAt')}
            value={formatDateTime(task.pickedUpAt)}
          />
        )}
        {readOnly && completedMinutes != null && (
          <InfoRow
            icon={Clock}
            label={
              phase === 'pickup'
                ? t('tasks.timing.pickupDurationLabel')
                : t('tasks.timing.deliveryDurationLabel')
            }
            value={t(
              phase === 'pickup'
                ? 'tasks.timing.pickupCompleted'
                : 'tasks.timing.deliveryCompleted',
              {
                time: formatDurationMinutes(completedMinutes, t),
              },
            )}
          />
        )}
        {phase === 'delivery' && task.deliveryScheduledAt && (
          <InfoRow
            icon={Calendar}
            label={t('tasks.fields.deliveryAt')}
            value={formatDateTime(task.deliveryScheduledAt)}
          />
        )}
        {phase === 'delivery' && task.deliveryNotes && (
          <InfoRow icon={StickyNote} label={t('tasks.operator.deliveryNotes')} value={task.deliveryNotes} />
        )}

        {/* Yetkazishdan oldin: mijoz to'lashi kerak bo'lgan summa */}
        {phase === 'delivery' && !deliveryCompleted && deliveryRemaining != null && deliveryRemaining > 0 && (
          <InfoRow
            icon={Banknote}
            label={t('tasks.driver.amountDue')}
            value={formatMoney(String(deliveryRemaining))}
          />
        )}
        {/* Yetkazilgandan keyin: kutilayotgan to'lovlar usul bo'yicha alohida */}
        {phase === 'delivery' && deliveryCompleted && pendingCash > 0 && (
          <InfoRow
            icon={Banknote}
            label={t('tasks.driver.cashToHandover')}
            value={formatMoney(String(pendingCash))}
          />
        )}
        {phase === 'delivery' && deliveryCompleted && pendingClick > 0 && (
          <InfoRow
            icon={Smartphone}
            label={t('tasks.driver.clickToConfirm')}
            value={formatMoney(String(pendingClick))}
          />
        )}
        {phase === 'delivery' && deliveryCompleted && pendingTerminal > 0 && (
          <InfoRow
            icon={CreditCard}
            label={t('tasks.driver.terminalToConfirm')}
            value={formatMoney(String(pendingTerminal))}
          />
        )}
        {phase === 'delivery' && task.completedAt && (
          <InfoRow
            icon={CheckCircle2}
            label={t('tasks.driver.deliveredAt')}
            value={formatDateTime(task.completedAt)}
          />
        )}
        {phase === 'delivery' && task.collectedPayment && (
          <InfoRow
            icon={Banknote}
            label={t('tasks.driver.paymentCollectedAt')}
            value={formatDateTime(task.collectedPayment.collectedAt)}
          />
        )}
        {/* Olib ketish paytida olingan, hali kassaga topshirilmagan avans */}
        {phase === 'pickup' && pendingCash > 0 && (
          <InfoRow
            icon={Banknote}
            label={t('tasks.driver.advanceToHandover')}
            value={formatMoney(String(pendingCash))}
          />
        )}
        {/* Avans olingan va kassaga topshirilgan (yoki naqdsiz) — faqat ma'lumot */}
        {phase === 'pickup' && pendingCash === 0 && task.hasAdvance && (
          <InfoRow
            icon={Banknote}
            label={t('tasks.driver.advanceCollectedLabel')}
            value={formatMoney(task.advanceTotal ?? '0')}
          />
        )}

        {task.items.length > 0 &&
          !(phase === 'pickup' && task.status === 'in_transit') && (
            <ItemsSummary items={task.items} showStatus={readOnly} />
          )}
      </CardHeader>

      <CardContent className="flex flex-wrap gap-2">
        {!readOnly && phase === 'pickup' && task.status === 'pending' && !task.driverId && (
          <Button size="sm" onClick={() => setConfirmClaim(true)} disabled={claim.isPending}>
            {t('tasks.actions.claim')}
          </Button>
        )}
        {!readOnly && phase === 'pickup' && task.status === 'pending' && task.isAssignedToMe && (
          <Button size="sm" onClick={() => setConfirmEnRoute(true)} disabled={enRoute.isPending}>
            {t('tasks.actions.markEnRoutePickup')}
          </Button>
        )}
        {!readOnly && phase === 'pickup' && task.status === 'in_transit' && (
          <div className="w-full space-y-3">
            {task.items.length === 0 || editingPickup ? (
              // 1-qadam: buyumlarni kiritish va saqlash
              <>
                <PickupLinesEditor
                  lines={lines}
                  services={services}
                  onChange={setLines}
                  disabled={recordPickup.isPending}
                />
                <div className="flex flex-wrap gap-2">
                  {task.items.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingPickup(false)}
                      disabled={recordPickup.isPending}
                    >
                      {t('common.actions.cancel')}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    className="w-full sm:w-auto"
                    onClick={() => void submitPickup()}
                    disabled={recordPickup.isPending || !canSubmitPickup}
                  >
                    {t('tasks.actions.savePickupItems')}
                  </Button>
                </div>
              </>
            ) : (
              // 2-qadam: saqlangan buyumlar + nuqson isboti + olib kelindi
              <>
                <div className="divide-y rounded-lg border">
                  {task.items.map((item) => (
                    <PickupItemRow
                      key={item.id}
                      item={item}
                      onEvidence={() => openEvidence(item)}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditingPickup(true)}
                    disabled={completePickup.isPending}
                  >
                    {t('tasks.actions.editPickupItems')}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => completePickup.mutate(task.id)}
                    disabled={completePickup.isPending}
                  >
                    <Package className="size-4" />
                    {t('tasks.actions.completePickup')}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
        {canCollectAdvance && (
          <Button
            size="sm"
            variant="secondary"
            onClick={openCollectAdvance}
            disabled={collectAdvance.isPending}
          >
            <Banknote className="size-4" />
            {t('tasks.driver.collectAdvance')}
          </Button>
        )}
        {canEditAdvance && (
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={openEditAdvance}
              disabled={updateAdvance.isPending}
            >
              <Banknote className="size-4" />
              {t('tasks.driver.editAdvance')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmCancelAdvance(true)}
              disabled={cancelAdvance.isPending}
            >
              {t('tasks.driver.cancelAdvance')}
            </Button>
          </>
        )}
        {!readOnly && phase === 'delivery' && task.status === 'ready_for_delivery' && (!task.deliveryDriverId || task.isAssignedToMe) && (
          <Button size="sm" onClick={() => setConfirmStartDelivery(true)} disabled={startDelivery.isPending}>
            {t('tasks.actions.markEnRouteDelivery')}
          </Button>
        )}
        {!readOnly &&
          phase === 'delivery' &&
          task.status === 'out_for_delivery' &&
          !deliveryCompleted && (
          <Button
            size="sm"
            onClick={() => setPaymentOpen(true)}
            disabled={completeDelivery.isPending}
          >
            {t('tasks.actions.collectPayment')}
          </Button>
        )}
        {!readOnly &&
          phase === 'delivery' &&
          task.status === 'out_for_delivery' &&
          !deliveryCompleted && (
          <Button
            size="sm"
            variant="outline"
            onClick={openReturnDialog}
            disabled={returnToStorage.isPending}
          >
            <Archive className="size-3.5" />
            {t('tasks.driver.returnDialogTitle')}
          </Button>
        )}
        <Button size="sm" variant="outline" asChild>
          <Link to={`/orders/${task.id}`}>{t('tasks.actions.viewOrder')}</Link>
        </Button>
        {task.customer?.id && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setLocationOpen(true)}
          >
            <MapPin className="size-3.5" />
            {t('tasks.actions.updateLocation')}
          </Button>
        )}
      </CardContent>

      <Dialog open={returnStorageOpen} onOpenChange={setReturnStorageOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('tasks.driver.returnDialogTitle')}</DialogTitle>
            <DialogDescription>{t('tasks.driver.returnDispositionHint')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
          <div className="grid gap-2">
            {(
              [
                { value: 'rewash', icon: RefreshCw },
                { value: 'storage', icon: Archive },
                { value: 'reschedule', icon: Truck },
                { value: '', icon: null },
              ] as { value: 'storage' | 'rewash' | 'reschedule' | ''; icon: LucideIcon | null }[]
            ).map(({ value, icon: Icon }) => {
              const selected = returnDisposition === value;
              const key = value || 'unknown';
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setReturnDisposition(value)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                    selected
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:bg-muted/50'
                  }`}
                >
                  {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
                  <span>
                    <span className="font-medium">
                      {t(`tasks.intake.disposition.${key}.label`)}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {t(`tasks.intake.disposition.${key}.hint`)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Qayta yuvish — qaysi buyumlar qayta yuviladi (qolganlari mijozda qoladi). */}
          {returnDisposition === 'rewash' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('tasks.rewashReturn.selectItems')}
              </label>
              <ul className="grid gap-2">
                {task.items.map((item) => {
                  const selected = returnItemIds.includes(item.id);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => toggleReturnItem(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                          selected
                            ? 'border-orange-400 bg-orange-50 dark:border-orange-700 dark:bg-orange-950/40'
                            : 'border-border hover:bg-muted/50'
                        }`}
                      >
                        <span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {item.shortId}
                          </span>
                          {' · '}
                          {item.serviceName}
                        </span>
                        {selected && (
                          <CheckCircle2 className="size-4 shrink-0 text-orange-600" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {returnDisposition === 'rewash' ? (
            <RewashCategoryFields
              category={returnCategory}
              extraCategories={returnExtra}
              note={returnNote}
              onCategoryChange={setReturnCategory}
              onExtraChange={setReturnExtra}
              onNoteChange={setReturnNote}
            />
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('tasks.warehouse.returnNoteLabel')}
              </label>
              <Textarea
                rows={2}
                placeholder={
                  returnDisposition === 'storage'
                    ? t('tasks.warehouse.reasonPlaceholder')
                    : t('tasks.warehouse.returnNotePlaceholder')
                }
                value={returnNote}
                onChange={(e) => setReturnNote(e.target.value)}
              />
            </div>
          )}

          {/* Qayta yuvish — sifat nuqsoni rasmlari. */}
          {returnDisposition === 'rewash' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('tasks.rewashReturn.photosLabel')}
              </label>
              <MultiImageUpload value={returnPhotos} onChange={setReturnPhotos} />
            </div>
          )}

          {/* Ombor — taxminiy olib berish sanasi. */}
          {returnDisposition === 'storage' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('tasks.warehouse.expectedLabel')}
              </label>
              <Input
                type="datetime-local"
                value={returnExpectedAt}
                onChange={(e) => setReturnExpectedAt(e.target.value)}
              />
            </div>
          )}
          </DialogBody>

          <DialogFooter>
            <Button variant="outline" onClick={() => setReturnStorageOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() => void submitReturn()}
              disabled={
                returnToStorage.isPending ||
                returnForRewash.isPending ||
                !returnDisposition ||
                (returnDisposition === 'rewash' &&
                  (returnItemIds.length === 0 ||
                    !canSubmitRewash(returnCategory, returnNote)))
              }
            >
              {returnToStorage.isPending || returnForRewash.isPending
                ? t('common.actions.saving')
                : t('tasks.driver.returnSubmit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <FormDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        title={t('tasks.driver.paymentDialogTitle')}
        description={t('tasks.driver.paymentDialogDescription')}
        form={paymentForm}
        onSubmit={submitDeliveryWithPayment}
        submitLabel={t('tasks.actions.confirmDelivery')}
        loadingLabel={t('tasks.driver.paymentSubmitting')}
        isSubmitting={completeDelivery.isPending}
      >
        {deliveryRemaining != null && (
          <p className="rounded-md bg-muted px-3 py-2 text-sm">
            {t('tasks.driver.amountDue')}:{' '}
            <span className="font-semibold">{formatMoney(String(deliveryRemaining))}</span>
          </p>
        )}
        <div className="space-y-1.5">
          <label className="text-sm font-medium">{t('common.fields.paymentMethod')}</label>
          <TenderLinesInput
            value={paymentForm.watch('lines') ?? []}
            onChange={(lines) =>
              paymentForm.setValue('lines', lines, { shouldValidate: true })
            }
            remaining={deliveryRemaining ?? 0}
          />
        </div>
        {/* Qisman to'lov — qoldiqni kechish yoki qarzga qoldirish (qaytarish sanasi) */}
        {deliveryRemaining != null &&
          (() => {
            const sumLines = (paymentForm.watch('lines') ?? []).reduce(
              (s, l) => s + (Number(l.amount) || 0),
              0,
            );
            const leftover = Math.max(0, deliveryRemaining - sumLines);
            const netDebt = Math.max(
              0,
              leftover - (Number(paymentForm.watch('waiveAmount')) || 0),
            );
            if (leftover <= 0) return null;
            return (
              <>
                <WaiverFields maxWaivable={leftover} />
                {netDebt > 0 && (
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground">
                      {t('orderDetail.paymentDialog.dueDateLabel')}
                    </label>
                    <input
                      type="datetime-local"
                      value={paymentForm.watch('debtDueAt') ?? ''}
                      onChange={(e) => paymentForm.setValue('debtDueAt', e.target.value)}
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    />
                  </div>
                )}
              </>
            );
          })()}
        <p className="text-xs text-muted-foreground">{t('tasks.driver.cashHandoverHint')}</p>
      </FormDialog>

      <FormDialog
        open={advanceOpen}
        onOpenChange={setAdvanceOpen}
        title={
          editingAdvanceId
            ? t('tasks.driver.editAdvance')
            : t('tasks.driver.advanceDialogTitle')
        }
        description={t('tasks.driver.advanceDialogDescription')}
        form={advanceForm}
        onSubmit={submitAdvance}
        submitLabel={
          editingAdvanceId
            ? t('common.actions.save')
            : t('tasks.driver.collectAdvance')
        }
        loadingLabel={t('tasks.driver.paymentSubmitting')}
        isSubmitting={collectAdvance.isPending || updateAdvance.isPending}
      >
        <FormInput<AdvanceFormData>
          name="amount"
          label={t('common.fields.paymentAmount')}
          money
        />
        <FormSelect<AdvanceFormData>
          name="paymentMethod"
          label={t('common.fields.paymentMethod')}
          options={[...paymentMethods]}
        />
        {advanceForm.watch('paymentMethod') !== 'cash' && (
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t('tasks.driver.receiptLabel')}</label>
            <ImageUpload
              value={receiptUrl}
              isUploading={uploadReceipt.isPending}
              onFileSelected={handleAdvanceReceipt}
              onRemove={() => setReceiptUrl(null)}
              hint={t('tasks.driver.receiptHint')}
            />
          </div>
        )}
        <p className="text-xs text-muted-foreground">{t('tasks.driver.advanceHint')}</p>
      </FormDialog>

      <ConfirmDialog
        open={confirmCancelAdvance}
        onOpenChange={setConfirmCancelAdvance}
        title={t('tasks.driver.cancelAdvanceTitle')}
        description={t('tasks.driver.cancelAdvanceDesc')}
        onConfirm={() => {
          if (task.pendingAdvance) {
            cancelAdvance.mutate(task.pendingAdvance.id);
          }
          setConfirmCancelAdvance(false);
        }}
        isLoading={cancelAdvance.isPending}
        confirmLabel={t('tasks.driver.cancelAdvance')}
        confirmVariant="destructive"
      />
      <ConfirmDialog
        open={confirmClaim}
        onOpenChange={setConfirmClaim}
        title={t('tasks.confirm.claimTitle')}
        description={t('tasks.confirm.claimDesc')}
        onConfirm={() => { claim.mutate(task.id); setConfirmClaim(false); }}
        isLoading={claim.isPending}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirmEnRoute}
        onOpenChange={setConfirmEnRoute}
        title={t('tasks.confirm.enRouteTitle')}
        description={t('tasks.confirm.enRouteDesc')}
        onConfirm={() => { enRoute.mutate(task.id); setConfirmEnRoute(false); }}
        isLoading={enRoute.isPending}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirmStartDelivery}
        onOpenChange={setConfirmStartDelivery}
        title={t('tasks.confirm.startDeliveryTitle')}
        description={t('tasks.confirm.startDeliveryDesc')}
        onConfirm={() => { startDelivery.mutate(task.id); setConfirmStartDelivery(false); }}
        isLoading={startDelivery.isPending}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
      />

      {task.customer?.id && (
        <DriverLocationDialog
          open={locationOpen}
          onOpenChange={setLocationOpen}
          customerId={task.customer.id}
          defaultAddress={task.customer.address ?? ''}
          defaultLat={task.customer.locationLat ? Number(task.customer.locationLat) : undefined}
          defaultLng={task.customer.locationLng ? Number(task.customer.locationLng) : undefined}
        />
      )}

      {/* Nuqson isboti — buyumga rasm + izoh */}
      <Dialog
        open={!!evidenceItem}
        onOpenChange={(o) => {
          if (!o) setEvidenceItem(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('tasks.driver.defectDialogTitle')}</DialogTitle>
            <DialogDescription>
              {t('tasks.driver.defectDialogDesc', { item: evidenceItem?.shortId ?? '' })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">{t('tasks.driver.defectPhotos')}</label>
              <MultiImageUpload value={defectPhotos} onChange={setDefectPhotos} />
              <p className="text-xs text-muted-foreground">{t('tasks.driver.defectPhotoHint')}</p>
            </div>
            <Textarea
              value={defectNote}
              onChange={(e) => setDefectNote(e.target.value)}
              placeholder={t('tasks.driver.defectNotePlaceholder')}
              rows={3}
            />
          </DialogBody>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEvidenceItem(null)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() => void saveEvidence()}
              disabled={setPickupEvidence.isPending}
            >
              {t('common.actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

