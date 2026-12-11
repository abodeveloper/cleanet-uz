import { Ban, PackageX, TriangleAlert, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ItemLineTotalDisplay } from '@/components/orders/ItemPriceDisplay';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { usefulLossReason } from '@/modules/losses';
import {
  resolveTerminalItem,
  type TerminalItemKind,
  type TerminalItemSource,
} from '@/modules/orders/utils/terminal-item';

/**
 * CHIQIB KETGAN BUYUM ekranda — «nima bo'ldi?» degan savolga javob.
 *
 * Jadval/kartada UZUN izoh KERAK EMAS: belgi allaqachon holatni aytadi
 * («Sexdan berishda topilmadi»), «hisobga kirmaydi» esa summa ustunida.
 * Uzun matn + joy tutuvchi «sabab» qatorni chalkashtirardi.
 *
 * Bu yerda faqat:
 * - odam YOZGAN foydali sabab;
 * - yoki (sababsiz umumiy yo'qotishda) qisqa bosqich izi.
 *
 * Rang:
 * - `not_arrived` — SARIQ: nomuvofiqlik, hali tekshirilmoqda;
 * - `lost` / `missing_at_dispatch` — QIZIL: haqiqiy yo'qotish;
 * - `cancelled` — NEYTRAL: hech narsa yo'qolmagan.
 */
const KIND_ICON: Record<TerminalItemKind, LucideIcon> = {
  not_arrived: TriangleAlert,
  missing_at_dispatch: PackageX,
  lost: PackageX,
  cancelled: Ban,
};

const KIND_BADGE: Record<TerminalItemKind, 'warning' | 'danger' | 'muted'> = {
  not_arrived: 'warning',
  missing_at_dispatch: 'danger',
  lost: 'danger',
  cancelled: 'muted',
};

function useTerminalItemView(item: TerminalItemSource) {
  const { t } = useTranslation();
  const { orderStatus } = useLabels();
  const view = resolveTerminalItem(item);

  if (!view) return null;

  const stage = view.fromStatus
    ? ((orderStatus as Record<string, string>)[view.fromStatus] ??
      view.fromStatus)
    : null;

  const reason = usefulLossReason(view.reason);
  // Umumiy yo'qotishda belgi «Yo'qolgan» — qaysi bosqichdan ekanini
  // qisqa qator aytadi. Sexga kelmagani / sexdan topilmagani / bekor
  // belgisi o'zi yetarli.
  const stageHint =
    !reason && view.kind === 'lost' && stage
      ? t('orderDetail.itemRemoval.state.lost.stageOnly', { stage })
      : null;

  return {
    ...view,
    label: t(view.labelKey),
    reason,
    stageHint,
  };
}

/** Buyum nomi yonidagi belgi — qisqa nom, holatga mos rang. */
export function TerminalItemBadge({
  item,
  className,
}: {
  item: TerminalItemSource;
  className?: string;
}) {
  const view = useTerminalItemView(item);
  if (!view) return null;
  const Icon = KIND_ICON[view.kind];

  return (
    <Badge
      variant={KIND_BADGE[view.kind]}
      className={cn('gap-1 align-middle', className)}
    >
      <Icon className="size-3" aria-hidden />
      {view.label}
    </Badge>
  );
}

/**
 * Belgi ostidagi qisqa iz — faqat foydali sabab yoki bosqich.
 * Matn bo'lmasa hech narsa chizilmaydi (belgi yetarli).
 */
export function TerminalItemNote({
  item,
  className,
}: {
  item: TerminalItemSource;
  className?: string;
}) {
  const { t } = useTranslation();
  const view = useTerminalItemView(item);
  if (!view) return null;
  if (!view.reason && !view.stageHint) return null;

  return (
    // `whitespace-normal` — izoh JUMLA, u o'ralishi kerak. Jadval
    // kataklari esa o'ralmaydi (`whitespace-nowrap`), shuning uchun
    // ruxsat aynan shu blokda beriladi.
    <div
      className={cn(
        'space-y-0.5 whitespace-normal text-xs leading-snug',
        className,
      )}
    >
      {view.reason ? (
        <p className="text-muted-foreground">
          <span className="font-medium text-foreground/80">
            {t('orderDetail.itemRemoval.state.reasonLabel')}:{' '}
          </span>
          {view.reason}
        </p>
      ) : null}
      {view.stageHint ? (
        <p className="text-muted-foreground">{view.stageHint}</p>
      ) : null}
    </div>
  );
}

/**
 * Buyum summasi — chiqib ketgan buyumda CHIZILADI va «hisobga kirmaydi»
 * deb yoziladi.
 *
 * Ilgari summa oddiy holda turardi va jadval yolg'on gapirardi: to'rt
 * qatorning yig'indisi pastdagi «Yakuniy summa» bilan mos kelmasdi,
 * odam esa qaysi biri to'g'ri ekanini bilmasdi. Summani butunlay
 * yashirish ham yaramaydi — tovon miqdorini kelishishda «bu buyum
 * qancha turardi?» degan savol turadi.
 */
export function TerminalItemLineTotal({
  amount,
  pending,
  unitType,
  removed,
}: {
  amount: number | null;
  pending: boolean;
  unitType?: string | null;
  removed: boolean;
}) {
  const { t } = useTranslation();

  if (!removed) {
    return <ItemLineTotalDisplay amount={amount} pending={pending} unitType={unitType} />;
  }

  return (
    <div className="space-y-0.5">
      <p className="text-sm tabular-nums text-muted-foreground line-through">
        {amount == null || pending ? '—' : formatMoney(String(amount))}
      </p>
      <p className="text-[11px] leading-tight text-muted-foreground">
        {t('orderDetail.itemRemoval.state.notCounted')}
      </p>
    </div>
  );
}
