import { useManagerAccess } from '@/lib/use-manager-access';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FileSignature,
  ImageOff,
  Loader2,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { ConfirmDialog, HintTooltip } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import { formatDateValue } from '@/lib/format-date';
import { downscaleImage } from '@/lib/resize-image';
import { cn } from '@/lib/utils';
import { useCompanyBranding } from '@/modules/companies';
import {
  useAddContractPhoto,
  useContractPhoto,
  useOrderContract,
  useRemoveContractPhoto,
  useSkipContract,
  type ContractPhoto,
} from '@/modules/order-contracts';
import { useLocaleStore } from '@/stores/locale-store';

/** Matn o'qilsin: yuklashdan oldin uzun tomoni shuncha piksel. */
const UPLOAD_MAX_SIDE = 2000;

/**
 * Olib ketishdagi shartnoma: haydovchi mijoz imzolagan blankani suratga oladi.
 * `pickup` — mijoz eshigida (sozlama yoqilgan bo'lsa yoki rasm bor bo'lsa),
 * `detail` — buyurtma sahifasida, faqat rasm yoki «imzolamadi» izi bo'lsa.
 */
export function OrderContractCard({
  orderId,
  mode,
}: {
  orderId: string;
  mode: 'pickup' | 'detail';
}) {
  const { t } = useTranslation();
  const locale = useLocaleStore((s) => s.locale);
  const { data: branding } = useCompanyBranding();
  const setting = branding?.pickupContractRequired === true;
  const { data } = useOrderContract(orderId, setting || mode === 'detail');
  const add = useAddContractPhoto(orderId);
  const remove = useRemoveContractPhoto(orderId);
  const skip = useSkipContract(orderId);
  const fileRef = useRef<HTMLInputElement>(null);
  const [viewing, setViewing] = useState<ContractPhoto | null>(null);
  const [skipOpen, setSkipOpen] = useState(false);
  const [skipReason, setSkipReason] = useState('');

  const { orders: mayEdit } = useManagerAccess();

  if (!data) return null;
  const canEdit = data.canEdit && mayEdit;
  const hasPhotos = data.photos.length > 0;
  if (mode === 'pickup' && !data.required && !hasPhotos) return null;
  if (mode === 'detail' && !hasPhotos && !data.skipped) return null;

  const done = hasPhotos || !!data.skipped;
  const canAdd = canEdit && data.photos.length < data.max;
  const canSkip = mode === 'pickup' && !done && canEdit;
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const small = await downscaleImage(file, UPLOAD_MAX_SIDE, 0.85);
    await add.mutateAsync(small);
  };

  return (
    <div className="space-y-3 rounded-xl bg-muted/40 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={cn(
            'grid size-10 shrink-0 place-items-center rounded-lg bg-card text-muted-foreground',
            hasPhotos && 'text-emerald-600 dark:text-emerald-400',
          )}
        >
          {hasPhotos ? <CheckCircle2 className="size-5" /> : <FileSignature className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{t('orderContract.title')}</p>
          <p className="text-sm text-muted-foreground">
            {hasPhotos
              ? t('orderContract.attached', { n: data.photos.length })
              : data.skipped
                ? t('orderContract.skipped', { reason: data.skipped.reason ?? '' })
                : t('orderContract.needed')}
          </p>
        </div>
        {/* Asosiy amal va kamdan-kam kerak bo'ladigan «imzolamadi» BIR guruhda:
            alohida pastki qatorda u bo'sh joy o'rtasida yolg'iz qolardi. */}
        {(canAdd && !hasPhotos) || canSkip ? (
          <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center">
            {canSkip ? (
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
                {t('orderContract.notSigned')}
              </Button>
            ) : null}
            {canAdd && !hasPhotos ? (
              <Button
                size="sm"
                disabled={add.isPending}
                onClick={() => fileRef.current?.click()}
              >
                {add.isPending ? <Loader2 className="animate-spin" /> : <Camera />}
                {t('orderContract.take')}
              </Button>
            ) : null}
          </div>
        ) : null}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      {hasPhotos ? (
        <div className="flex flex-wrap gap-2">
          {data.photos.map((p, i) => (
            <ContractThumb
              key={p.id}
              orderId={orderId}
              photo={p}
              label={t('orderContract.page', { n: i + 1 })}
              onOpen={() => setViewing(p)}
              onRemove={canEdit ? () => remove.mutate(p.id) : undefined}
            />
          ))}
          {canAdd ? (
            <button
              type="button"
              disabled={add.isPending}
              onClick={() => fileRef.current?.click()}
              className="flex size-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border bg-card text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-60"
            >
              {add.isPending ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
              {t('orderContract.addPage')}
            </button>
          ) : null}
        </div>
      ) : null}


      <ConfirmDialog
        open={skipOpen}
        onOpenChange={setSkipOpen}
        title={t('orderContract.notSigned')}
        description={t('orderContract.notSignedHint')}
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
        confirmDisabled={skipReason.trim().length < 3}
        isLoading={skip.isPending}
        onConfirm={async () => {
          await skip.mutateAsync(skipReason);
          setSkipOpen(false);
        }}
      >
        <Input
          value={skipReason}
          onChange={(e) => setSkipReason(e.target.value)}
          placeholder={t('orderContract.reasonPlaceholder')}
        />
      </ConfirmDialog>

      <Dialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t('orderContract.title')}</DialogTitle>
            {viewing ? (
              <p className="text-sm text-muted-foreground">
                {[
                  formatDateValue(viewing.createdAt, locale, { absolute: true, withTime: true }),
                  viewing.createdByName,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ) : null}
          </DialogHeader>
          {viewing ? (
            <DialogBody>
              <ContractImage orderId={orderId} photoId={viewing.id} large />
            </DialogBody>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ContractThumb({
  orderId,
  photo,
  label,
  onOpen,
  onRemove,
}: {
  orderId: string;
  photo: ContractPhoto;
  label: string;
  onOpen: () => void;
  onRemove?: () => void;
}) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onOpen}
        aria-label={label}
        className="block size-20 overflow-hidden rounded-lg bg-card ring-1 ring-border transition-shadow hover:shadow-md"
      >
        <ContractImage orderId={orderId} photoId={photo.id} />
      </button>
      {onRemove ? (
        <>
          <HintTooltip label={t('orderContract.remove')}>
            <button
              type="button"
              onClick={() => setConfirm(true)}
              aria-label={t('orderContract.remove')}
              className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-card text-muted-foreground shadow ring-1 ring-border hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </button>
          </HintTooltip>
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title={t('orderContract.removeTitle')}
            description={t('orderContract.removeHint')}
            confirmLabel={t('orderContract.remove')}
            onConfirm={() => {
              onRemove();
              setConfirm(false);
            }}
          />
        </>
      ) : null}
    </div>
  );
}

function ContractImage({
  orderId,
  photoId,
  large,
}: {
  orderId: string;
  photoId: string;
  large?: boolean;
}) {
  const { t } = useTranslation();
  const photo = useContractPhoto(orderId, photoId);
  const url = useMemo(
    () => (photo.data ? URL.createObjectURL(photo.data) : null),
    [photo.data],
  );
  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  if (url) {
    return (
      <img
        src={url}
        alt={t('orderContract.title')}
        className={large ? 'max-h-[75vh] w-full rounded-lg object-contain' : 'size-full object-cover'}
      />
    );
  }
  return (
    <span className="grid size-full min-h-20 place-items-center text-muted-foreground">
      {photo.isLoading ? <Loader2 className="size-5 animate-spin" /> : <ImageOff className="size-5" />}
    </span>
  );
}
