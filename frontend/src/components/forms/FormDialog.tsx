import type { ReactNode } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { useFormState } from 'react-hook-form';
import { AlertCircle } from 'lucide-react';
import { Form } from '@/components/ui/form';
import { Alert, AlertDescription } from '@/components/ui/alert';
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

interface FormDialogProps<T extends FieldValues> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  form: UseFormReturn<T>;
  onSubmit: (data: T) => void | Promise<void>;
  submitLabel?: string;
  loadingLabel?: string;
  isSubmitting?: boolean;
  error?: string;
  children: ReactNode;
  className?: string;
  /** Pastki qatorning chap tomoni — masalan «O'chirish». */
  footerStart?: ReactNode;
}

// Generik: `Control<T>` invariant, shuning uchun `Control<FieldValues>` ga
// qotirilsa har bir chaqiruvchi forma tipida to'qnashadi.
function FormDialogErrorAlert<T extends FieldValues>({
  control,
  fallbackError,
}: {
  control: UseFormReturn<T>['control'];
  fallbackError?: string;
}) {
  const { errors } = useFormState({ control });
  const rootMessage =
    typeof errors.root?.message === 'string' && errors.root.type !== 'clickWait'
      ? errors.root.message
      : undefined;
  const formError =
    rootMessage ??
    (typeof errors.lines?.message === 'string'
      ? errors.lines.message
      : typeof errors.waiveReason?.message === 'string'
        ? errors.waiveReason.message
        : typeof errors.waiveType?.message === 'string'
          ? errors.waiveType.message
          : fallbackError);

  if (!formError) return null;

  return (
    <Alert variant="destructive">
      <AlertCircle className="size-4" />
      <AlertDescription>{formError}</AlertDescription>
    </Alert>
  );
}

function FormDialogFooter<T extends FieldValues>({
  form,
  isSubmitting,
  loadingLabel,
  submitLabel,
  onOpenChange,
  footerStart,
}: {
  form: UseFormReturn<T>;
  footerStart?: ReactNode;
  isSubmitting: boolean;
  loadingLabel: string;
  submitLabel: string;
  onOpenChange: (open: boolean) => void;
}) {
  const { errors } = useFormState({ control: form.control });
  const blocked = typeof errors.root?.message === 'string';

  return (
    <DialogFooter>
      {footerStart ? <div className="sm:mr-auto">{footerStart}</div> : null}
      <Button
        type="button"
        variant="outline"
        onClick={() => onOpenChange(false)}
      >
        Bekor qilish
      </Button>
      <Button type="submit" disabled={isSubmitting || blocked}>
        {isSubmitting ? loadingLabel : submitLabel}
      </Button>
    </DialogFooter>
  );
}

export function FormDialog<T extends FieldValues>({
  open,
  onOpenChange,
  title,
  description,
  form,
  onSubmit,
  submitLabel = 'Saqlash',
  loadingLabel = 'Saqlanmoqda...',
  isSubmitting = false,
  error,
  children,
  className,
  footerStart,
}: FormDialogProps<T>) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={className}>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              {description && (
                <DialogDescription>{description}</DialogDescription>
              )}
            </DialogHeader>
            <DialogBody className="min-w-0 space-y-4">
              {open ? children : null}
              <FormDialogErrorAlert control={form.control} fallbackError={error} />
            </DialogBody>
            <FormDialogFooter
              form={form}
              isSubmitting={isSubmitting}
              loadingLabel={loadingLabel}
              submitLabel={submitLabel}
              onOpenChange={onOpenChange}
              footerStart={footerStart}
            />
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
