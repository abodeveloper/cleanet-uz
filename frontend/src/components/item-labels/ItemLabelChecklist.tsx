import { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  MoreHorizontal,
  PackageX,
  Printer,
  TriangleAlert,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { ConfirmDialog, HintTooltip } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import { usePrintLocale } from './use-print-locale';
import { canDoAction } from '@/lib/role-access';
import { printItemLabels } from '@/lib/print-item-labels';
import { cn } from '@/lib/utils';
import { useCompanyBranding } from '@/modules/companies';
import {
  labelItemDone,
  usePrintLabels,
  useReissueLabel,
  useSkipLabels,
  type LabelStage,
} from '@/modules/item-labels';
import { useAuthStore } from '@/stores/auth-store';
import { CameraScanDialog } from './CameraScanDialog';
import {
  IntakeAcceptedLine,
  IntakeRemainingList,
  IntakeReviewCard,
} from './IntakeScanReview';
import { useIntakeReview } from './use-intake-review';
import { LabelCodeInput } from './LabelCodeInput';

import { useLabels } from './use-item-labels';

/**
 * Sexga qabul kartasida: umumiy holat, chop etish va skaner. Gilamlar ro'yxati
 * bu yerda YO'Q — holat «Buyumlar» jadvali qatorida (`ItemLabelRowControls`),
 * bitta gilam ikki joyda turmasin.
 */
export function ItemLabelChecklist({
  orderId,
  stage = 'intake',
  readOnly = false,
}: {
  orderId: string;
  stage?: LabelStage;
  /**
   * Haydovchi sexga topshirgan, qabul hali tasdiqlanmagan: yorliq endi sexniki
   * (qayta chop etish ham o'sha yerda), haydovchi faqat holatni ko'radi.
   */
  readOnly?: boolean;
}) {
  const { t } = useTranslation();
  const printLocale = usePrintLocale();
  const data = useLabels(orderId);
  const print = usePrintLabels(orderId);
  const review = useIntakeReview(orderId);
  const skip = useSkipLabels(orderId);
  const reprint = useReissueLabel(orderId);
  const [cameraOpen, setCameraOpen] = useState(false);
  // Tizim printer qog'oz chiqarganini bilmaydi — faqat chop etish
  // yuborilganini. Shuning uchun odamdan so'raladi: chiqmagan bo'lsa yangi
  // kod bilan qayta chiqadi (eski kod o'ladi, ikki yorliq bir xil bo'lmaydi).
  const [checkIds, setCheckIds] = useState<string[] | null>(null);
  const [skipOpen, setSkipOpen] = useState(false);
  const [skipReason, setSkipReason] = useState('');

  if (!data || data.items.length === 0) return null;
  const total = data.items.length;
  const done = data.items.filter((i) => labelItemDone(i, stage)).length;
  const allDone = done === total;
  const unprinted = data.items.filter((i) => !i.printed).length;
  const pickup = stage === 'pickup';
  if (readOnly) return <HandedOverLabels items={data.items} />;

  return (
    <div className="space-y-3 rounded-xl bg-muted/40 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={cn(
            'grid size-10 shrink-0 place-items-center rounded-lg bg-card text-muted-foreground',
            allDone && 'text-emerald-600 dark:text-emerald-400',
          )}
        >
          {allDone ? <CheckCircle2 className="size-5" /> : <QrCode className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{t('itemLabels.title')}</p>
          <p className="text-sm text-muted-foreground">
            {pickup
              ? allDone
                ? t('itemLabels.pickupAllPrinted')
                : t('itemLabels.pickupProgress', { done, total })
              : allDone
                ? t('itemLabels.review.allDone')
                : t('itemLabels.review.progress', { done, total })}
          </p>
        </div>
        {!allDone ? (
          <div
            className={cn(
              'flex w-full gap-2 sm:w-auto',
              pickup && 'flex-col-reverse sm:flex-row sm:items-center',
            )}
          >
            {pickup ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={() => {
                  setSkipReason('');
                  setSkipOpen(true);
                }}
              >
                <TriangleAlert />
                {t('itemLabels.printerFailed')}
              </Button>
            ) : null}
            {unprinted > 0 ? (
              <Button
                size="sm"
                variant={pickup ? 'default' : 'outline'}
                className="flex-1 sm:flex-none"
                disabled={print.isPending}
                onClick={async () => {
                  const labels = await print.mutateAsync();
                  printItemLabels(labels, printLocale);
                  setCheckIds(labels.map((l) => l.itemId));
                }}
              >
                {print.isPending ? <Loader2 className="animate-spin" /> : <Printer />}
                {t('itemLabels.print', { n: unprinted })}
              </Button>
            ) : null}
            {!pickup ? (
              <Button
                size="sm"
                variant="outline"
                className="flex-1 sm:flex-none"
                onClick={() => setCameraOpen(true)}
              >
                <Camera />
                {t('itemLabels.scanAction')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="h-1 overflow-hidden rounded-full bg-border">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-300"
          style={{ width: `${(done / total) * 100}%` }}
        />
      </div>

      {pickup && allDone ? (
        <p className="text-xs text-muted-foreground">{t('itemLabels.pickupReprintHint')}</p>
      ) : null}
      {!allDone && !pickup ? (
        <LabelCodeInput
          placeholder={t('itemLabels.codePlaceholder')}
          onEmptyEnter={() => {
            if (review.review?.kind === 'check' && review.review.result.status === 'ok') {
              void review.confirm();
            }
          }}
          onSubmit={(code, method) => review.check(code, method)}
        />
      ) : null}
      {!pickup && !cameraOpen ? (
        <>
          <IntakeReviewCard state={review} />
          <IntakeAcceptedLine state={review} />
        </>
      ) : null}
      {!pickup ? (
        <CameraScanDialog
          open={cameraOpen}
          title={t('itemLabels.cameraTitle')}
          progress={{ done, total }}
          progressKey="itemLabels.review.progress"
          allDoneKey="itemLabels.review.allDone"
          paused={!!review.review}
          panel={review.review ? <IntakeReviewCard state={review} /> : undefined}
          list={
            <>
              <IntakeAcceptedLine state={review} />
              <IntakeRemainingList items={data.items} />
            </>
          }
          onClose={() => {
            review.dismiss();
            setCameraOpen(false);
          }}
          onSubmit={(code, method) => review.check(code, method)}
        />
      ) : null}
      <ConfirmDialog
        open={!!checkIds}
        onOpenChange={(open) => !open && setCheckIds(null)}
        title={t('itemLabels.printCheckTitle')}
        description={t('itemLabels.printCheckHint', { n: checkIds?.length ?? 0 })}
        confirmLabel={t('itemLabels.printCheckRetry')}
        confirmVariant="default"
        dismissLabel={t('itemLabels.printCheckOk')}
        isLoading={reprint.isPending}
        onConfirm={async () => {
          if (!checkIds) return;
          const labels = [];
          for (const itemId of checkIds) {
            labels.push(...(await reprint.mutateAsync({ itemId })));
          }
          printItemLabels(labels, printLocale);
        }}
      />
      <ConfirmDialog
        open={skipOpen}
        onOpenChange={setSkipOpen}
        title={t('itemLabels.printerFailed')}
        description={t('itemLabels.printerFailedHint')}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
        confirmDisabled={!skipReason.trim()}
        isLoading={skip.isPending}
        onConfirm={async () => {
          await skip.mutateAsync(skipReason);
          setSkipOpen(false);
        }}
      >
        <Input
          value={skipReason}
          onChange={(e) => setSkipReason(e.target.value)}
          placeholder={t('itemLabels.printerFailedReason')}
        />
      </ConfirmDialog>
    </div>
  );
}

function HandedOverLabels({
  items,
}: {
  items: { printed: boolean; scanned: boolean }[];
}) {
  const { t } = useTranslation();
  const total = items.length;
  const scanned = items.filter((i) => i.scanned).length;
  const unprinted = items.filter((i) => !i.printed).length;
  const text =
    scanned > 0
      ? t('itemLabels.handedScanned', { done: scanned, total })
      : unprinted > 0
        ? t('itemLabels.handedNeedPrint', { n: unprinted })
        : t('itemLabels.handedAllPrinted');
  return (
    <div className="flex items-center gap-3 rounded-xl bg-muted/40 p-4">
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-lg bg-card text-muted-foreground',
          unprinted === 0 && 'text-emerald-600 dark:text-emerald-400',
          unprinted > 0 && scanned === 0 && 'text-amber-600 dark:text-amber-400',
        )}
      >
        {unprinted > 0 && scanned === 0 ? (
          <TriangleAlert className="size-5" />
        ) : (
          <QrCode className="size-5" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{t('itemLabels.title')}</p>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}

/**
 * «Buyumlar» qatorida: yorliq holati va «⋯» menyusi (qayta chop etish, «Kelmadi»).
 * Har doim bittalab va YANGI kod bilan. Birinchi qabulda oddiy tasdiq, keyin
 * huquq va sabab (`canReprintFreely` — serverdagi qoida bilan bir xil).
 */
export function ItemLabelRowControls({
  orderId,
  itemId,
  stage = 'intake',
  onNotArrived,
  readOnly = false,
}: {
  orderId: string;
  itemId: string;
  stage?: LabelStage;
  /** Faqat holat belgisi, «⋯» menyusisiz. */
  readOnly?: boolean;
  /** Berilmasa gilamni «Kelmadi» qilib bo'lmaydi (skanerlangan yoki oxirgi). */
  onNotArrived?: () => void;
}) {
  const { t } = useTranslation();
  const printLocale = usePrintLocale();
  const role = useAuthStore((s) => s.user?.role);
  const { data: branding } = useCompanyBranding();
  const data = useLabels(orderId);
  const reissue = useReissueLabel(orderId);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');

  const item = data?.items.find((i) => i.id === itemId);
  if (!data || !item) return null;
  const done = labelItemDone(item, stage);
  const free = data.canReprint && !item.scanned;
  const allowed =
    !readOnly &&
    item.printed &&
    (free ||
      canDoAction(
        role,
        'item_label_reissue',
        branding?.actionPermissions,
        branding?.allowedActions,
      ));

  // O'z o'rami bilan: chaqiruvchi qaysi jadvalga qo'ysa ham belgi va «⋯»
  // bir-biriga yopishmaydi.
  return (
    <div className="inline-flex items-center gap-2">
      <Badge
        variant={
          stage === 'pickup'
            ? item.printed
              ? 'success'
              : 'muted'
            : done
              ? 'success'
              : item.printed
                ? 'warning'
                : 'muted'
        }
        className="gap-1.5 whitespace-nowrap py-1"
      >
        <span className="size-1.5 rounded-full bg-current" />
        {stage === 'pickup' && readOnly && item.scanned
          ? t('itemLabels.statusScanned')
          : stage === 'pickup'
          ? item.printed
            ? t('itemLabels.statusPrinted')
            : item.skipped
              ? t('itemLabels.statusSkipped')
              : t('itemLabels.notPrinted')
          : done
            ? t('itemLabels.statusScanned')
            : item.printed
              ? t('itemLabels.statusPending')
              : t('itemLabels.notPrinted')}
      </Badge>
      {allowed || onNotArrived ? (
        <DropdownMenu>
          <HintTooltip label={t('itemLabels.moreActions')}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-8 text-muted-foreground"
                aria-label={t('itemLabels.moreActions')}
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
          </HintTooltip>
          <DropdownMenuContent align="end">
            {allowed ? (
              <DropdownMenuItem
                onSelect={() => {
                  setReason('');
                  setOpen(true);
                }}
              >
                <RefreshCw className="size-4" />
                {t('itemLabels.reissue')}
              </DropdownMenuItem>
            ) : null}
            {onNotArrived ? (
              <DropdownMenuItem onSelect={onNotArrived}>
                <PackageX className="size-4" />
                {t('tasks.intake.notArrived')}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t('itemLabels.reissueTitle', { id: item.shortId })}
        description={t('itemLabels.reissueHint')}
        confirmLabel={t('itemLabels.reissueConfirm')}
        confirmDisabled={!free && !reason.trim()}
        isLoading={reissue.isPending}
        onConfirm={async () => {
          const labels = await reissue.mutateAsync({
            itemId,
            reason: free ? undefined : reason,
          });
          printItemLabels(labels, printLocale);
          setOpen(false);
        }}
      >
        {!free ? (
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('itemLabels.reissueReason')}
          />
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
