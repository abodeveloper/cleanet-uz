import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, QrCode, UserRound } from 'lucide-react';
import { BonusTile } from '@/components/bonus/BonusTile';
import { giftLook } from '@/components/bonus/bonus-look';
import { HintTooltip } from '@/components/common';
import { CameraScanDialog } from '@/components/item-labels/CameraScanDialog';
import { useHeaderScans } from '@/components/item-labels/use-header-scans';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useFormatDate, useLabels, useTranslation } from '@/i18n';
import { formatPhoneDisplay } from '@/lib/phone';
import { formatMoney } from '@/lib/number-format';
import { giftTitle, giftUntilText, isCustomerQr, useScanCustomerQr, type CustomerQrScan } from '@/modules/bonus';

const K = 'bonus.scan';

/**
 * Sarlavhada: mijozning Kabinetdagi «Bonus» QR'ini skanerlash (qabulxona,
 * kassa). Telefon so'ramay mijoz, bonusi, kutayotgan sovg'asi va ochiq
 * buyurtmalari chiqadi. Bonus buyurtmaga baribir o'zi qo'llanadi — QR faqat
 * topish uchun (`docs/agents/orders/bonus.md` «Bonus QR»).
 */
export function CustomerQrScanButton() {
  const { t } = useTranslation();
  const { customer, merged } = useHeaderScans();
  const scan = useScanCustomerQr();
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<CustomerQrScan | null>(null);
  // Telefonda yorliq skaneri bu kodni ham o'qiydi (`ItemScanButton`).
  if (!customer || merged) return null;
  return (
    <>
      <HintTooltip label={t(`${K}.button`)} side="bottom">
        <Button variant="ghost" size="icon" aria-label={t(`${K}.button`)} onClick={() => setOpen(true)}>
          <QrCode />
        </Button>
      </HintTooltip>
      <CameraScanDialog
        open={open}
        single
        title={t(`${K}.button`)}
        accept={isCustomerQr}
        notOursKey={`${K}.notOurs`}
        codePlaceholderKey={`${K}.placeholder`}
        onClose={() => setOpen(false)}
        onSubmit={async (code) => {
          const result = await scan.mutateAsync(code);
          setOpen(false);
          setFound(result);
        }}
      />
      <CustomerQrFoundDialog
        data={found}
        onClose={() => setFound(null)}
        onScanAgain={() => {
          setFound(null);
          setOpen(true);
        }}
      />
    </>
  );
}

export function CustomerQrFoundDialog({
  data,
  onClose,
  onScanAgain,
}: {
  data: CustomerQrScan | null;
  onClose: () => void;
  onScanAgain: () => void;
}) {
  const { t } = useTranslation();
  const { orderStatus } = useLabels();
  const { formatDate } = useFormatDate();
  const navigate = useNavigate();
  const go = (to: string) => {
    onClose();
    navigate(to);
  };
  return (
    <Dialog open={data !== null} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        {data ? (
          <>
            <DialogHeader>
              <DialogTitle>{data.customer.fullName}</DialogTitle>
              <DialogDescription>{formatPhoneDisplay(data.customer.phoneNumber)}</DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-4">
              <div className="space-y-3 rounded-lg border p-3">
                <div className="flex items-start gap-3">
                  <BonusTile kind="cashback" />
                  <div className="min-w-0">
                    <p className="text-muted-foreground text-xs">{t(`${K}.balance`)}</p>
                    <p className="text-2xl font-semibold tabular-nums">{formatMoney(data.bonus?.available ?? 0)}</p>
                    {data.bonus?.nextExpiry ? (
                      <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                        <CalendarClock className="size-3.5 shrink-0" aria-hidden />
                        {t(`${K}.expires`, {
                          amount: formatMoney(data.bonus.nextExpiry.amount),
                          date: formatDate(data.bonus.nextExpiry.at),
                        })}
                      </p>
                    ) : null}
                  </div>
                </div>
                {data.gifts.map((g) => (
                  <div key={g.id} className="flex items-center gap-3 border-t pt-3 text-sm">
                    <BonusTile kind={giftLook(g)} size="sm" />
                    <p className="min-w-0">
                      {t(`${K}.gift`, {
                        gift: giftTitle(g, t, formatMoney),
                        until: giftUntilText(g.expiresAt, t, formatDate),
                      })}
                    </p>
                  </div>
                ))}
                <p className="text-muted-foreground text-xs">{t(`${K}.auto`)}</p>
              </div>
              <div>
                <p className="pb-1 text-sm font-medium">{t(`${K}.orders`)}</p>
                {data.orders.length ? (
                  <ul className="divide-y rounded-lg border">
                    {data.orders.map((o) => (
                      <li key={o.id}>
                        <button
                          type="button"
                          className="hover:bg-muted/60 flex w-full items-center gap-3 px-3 py-2 text-left text-sm"
                          onClick={() => go(`/orders/${o.id}`)}
                        >
                          <span className="shrink-0 whitespace-nowrap font-medium">№ {o.orderNumber}</span>
                          <StatusBadge status={o.status} labels={orderStatus} />
                          <span className="ml-auto text-right tabular-nums">
                            {formatMoney(Math.max(0, o.totalAmount - o.paidAmount))}
                            {o.bonusAmount > 0 ? (
                              <span className="block text-xs text-emerald-700 dark:text-emerald-400">
                                {t(`${K}.bonusUsed`, { amount: formatMoney(o.bonusAmount) })}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground text-sm">{t(`${K}.noOrders`)}</p>
                )}
              </div>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={onScanAgain}>
                <QrCode className="size-4" />
                {t(`${K}.again`)}
              </Button>
              <Button onClick={() => go(`/customers/${data.customer.id}`)}>
                <UserRound className="size-4" />
                {t(`${K}.openCustomer`)}
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
