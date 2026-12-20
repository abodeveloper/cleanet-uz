import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onConfirm: () => void;
  isLoading?: boolean;
  error?: string | null;
  confirmLabel?: string;
  confirmVariant?: 'destructive' | 'default';
  confirmDisabled?: boolean;
  /** Tugma nega o'chiq — tugma yonida. Sababsiz kulrang tugma o'lik ko'rinadi. */
  confirmHint?: string | null;
  /**
   * Yopish tugmasi matni. Default «Bekor qilish» — lekin amalning o'zi
   * «bekor qilish» bo'lsa ikki tugma bir xil nomda turardi.
   */
  dismissLabel?: string;
  /**
   * Asosiy amaldan davom etadigan ikkinchi yo'l («Tugatib, dazmolni boshlash»).
   * Bor bo'lsa u birinchi turadi, tugmalar ustma-ust: yonma-yon uch uzun yozuv
   * telefonda sig'masdi.
   */
  andNext?: { label: string; onConfirm: () => void };
  /** Tasdiqdan oldin to'ldiriladigan qo'shimcha maydonlar (masalan joy). */
  children?: React.ReactNode;
  /** Kengroq oyna — masalan qabulda buyum qatorlari va joy tugmalari. */
  wide?: boolean;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
  isLoading,
  error,
  confirmLabel,
  confirmVariant = 'destructive',
  confirmDisabled,
  confirmHint,
  dismissLabel,
  andNext,
  children,
  wide,
}: ConfirmDialogProps) {
  const { t } = useTranslation();

  const label = confirmLabel ?? (isLoading ? t('common.actions.deleting') : t('common.delete.confirm'));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={wide ? "sm:max-w-xl" : "sm:max-w-md"}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children || error ? (
          <DialogBody className="space-y-3">
            {children}
            {error ? (
              <p className="text-sm text-destructive">{error}</p>
            ) : null}
          </DialogBody>
        ) : null}
        <DialogFooter className={andNext ? 'flex-col sm:flex-col [&>button]:w-full' : undefined}>
          {andNext ? (
            <>
              <Button type="button" disabled={isLoading || confirmDisabled} onClick={andNext.onConfirm}>
                {andNext.label}
              </Button>
              <Button type="button" variant="outline" disabled={isLoading || confirmDisabled} onClick={onConfirm}>
                {label}
              </Button>
            </>
          ) : null}
          {confirmHint ? (
            <p aria-live="polite" className="order-last text-sm text-muted-foreground sm:order-none sm:mr-auto sm:self-center">
              {confirmHint}
            </p>
          ) : null}
          <Button
            type="button"
            variant={andNext ? 'ghost' : 'outline'}
            disabled={isLoading}
            onClick={() => onOpenChange(false)}
          >
            {dismissLabel ?? t('common.actions.cancel')}
          </Button>
          {andNext ? null : (
            <Button
              type="button"
              variant={confirmVariant}
              disabled={isLoading || confirmDisabled}
              onClick={onConfirm}
            >
              {label}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
