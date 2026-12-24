import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';

/** Server `SMS_COMPANY_MAX` — eski javobda chegara bo'lmasa. */
const NAME_MAX = 24;

/**
 * SMS'dagi nom va SMS qanday boshlanishi — «Avtomatik xabarlar» va
 * «Xabarnomalar → Matnlar» oynasida bitta ko'rinish.
 */
export function SmsNameField({
  id,
  value,
  onChange,
  max = NAME_MAX,
  fallback,
  previewTail,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  max?: number;
  /** Bo'sh qoldirilsa SMS boshida turadigan nom. */
  fallback: string;
  previewTail: string;
  invalid?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <Input
        id={id}
        value={value}
        maxLength={max}
        placeholder={fallback}
        aria-label={t('notificationSettings.customerSms.nameTitle')}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {invalid ? <p className="text-sm text-destructive">{t('notificationSettings.customerSms.nameInvalid', { max })}</p> : null}
      <p className="break-words rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
        <span className="font-semibold">{(value.trim() || fallback).slice(0, max)}:</span>{' '}
        <span className="text-muted-foreground">{previewTail}</span>
      </p>
    </div>
  );
}
