import { CircleHelp, Clock, Repeat, ShieldCheck, UserCheck, Wallet, Banknote, type LucideIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { usePromoMonthlyMax } from '@/modules/promo-sms';

/**
 * Tizim O'ZI bajaradigan cheklovlar — «nega yuborilmadi?» javobi bir joyda.
 * Qonun bandlaridan (`PromoSmsRulesTab`) alohida: u — korxona javobgarligi,
 * bu — Cleanet buzilishiga yo'l qo'ymaydigan narsalar (2026-12-06; avval
 * ikkalasi bitta 11 bandlik ro'yxatda edi, bir qismi formada takrorlanardi).
 * Har qator serverdagi tekshiruvga mos: `countRecipients`, `PROMO_SMS_SEND_HOURS`,
 * 30 kunlik chegara, Eskiz moderatsiyasi, valyuta tekshiruvi, `eskizCheck`/balans.
 */
const LIMITS: { key: string; icon: LucideIcon }[] = [
  { key: 'consent', icon: UserCheck },
  { key: 'time', icon: Clock },
  { key: 'limit', icon: Repeat },
  { key: 'moderation', icon: ShieldCheck },
  { key: 'currency', icon: Banknote },
  { key: 'balance', icon: Wallet },
];

const L = 'smsCampaigns.hub.limits';

export function PromoSmsLimitsList({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const max = usePromoMonthlyMax();
  return (
    <ul className="divide-y divide-border/70 text-sm">
      {LIMITS.map(({ key, icon: Icon }) => (
        <li key={key} className={cn('flex gap-3', compact ? 'py-2' : 'py-3')}>
          <span
            className={cn(
              'flex shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary',
              compact ? 'size-7' : 'size-8',
            )}
          >
            <Icon className="size-4" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block font-medium leading-snug">{t(`${L}.${key}Title`, { max })}</span>
            <span className="block text-xs leading-relaxed text-muted-foreground">{t(`${L}.${key}Text`, { max })}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Formadagi «Tizim nimani o'zi cheklaydi?» — xuddi shu ro'yxat, ochiladigan. */
export function PromoSmsLimitsPopover() {
  const { t } = useTranslation();
  return (
    <Popover>
      <PopoverTrigger className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
        <CircleHelp className="size-4" aria-hidden />
        {t(`${L}.trigger`)}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-[var(--radix-popover-content-available-height)] w-[22rem] overflow-y-auto p-4"
      >
        <p className="font-semibold">{t(`${L}.title`)}</p>
        <p className="mb-1 text-xs text-muted-foreground">{t(`${L}.hint`)}</p>
        <PromoSmsLimitsList compact />
      </PopoverContent>
    </Popover>
  );
}
