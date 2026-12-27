import { useState } from 'react';
import { Phone } from 'lucide-react';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatDayMonthLong, fromDatetimeLocalValue, toDatetimeLocalValue } from '@/lib/format-date';
import { formatPhoneOrDash } from '@/lib/phone';
import { businessTodayYmd } from '@/lib/resolve-date-range';
import { cn } from '@/lib/utils';
import { useOrderFormData, useUpdateOrderAdmin, type OwnOrder } from '@/modules/orders';
import { nextReadyDays } from '@/modules/orders/utils/next-ready-days';
import { isPromiseDayOff } from '@/modules/orders/utils/promise-preview';

const K = 'operatorHome.newDay';
/** Muddat soati yo'q bo'lsa (eski yozuv) — ish kunining oxiri. */
const DEFAULT_TIME = '18:00';

/**
 * Muddati o'tgan buyurtmaga mijoz bilan kelishilgan yangi kun (egasi, 2026-12-27).
 * Ilgari qatorda faqat «Qo'ng'iroq qilish» bor edi: operator qo'ng'iroq qilardi-yu,
 * aytgan kunini yozadigan joy buyurtma sahifasining ichida edi. Soat o'zgarmaydi,
 * birinchi muddat serverda saqlanadi (`originalPromiseAfterEdit`).
 */
export function NewReadyDayDialog({ order, onClose }: { order: OwnOrder; onClose: () => void }) {
  const { t } = useTranslation();
  const { locale } = useFormatDate();
  const { data: form } = useOrderFormData();
  const update = useUpdateOrderAdmin(order.id);
  const today = businessTodayYmd();
  const days = nextReadyDays(today, form?.promiseRules);
  const [day, setDay] = useState('');
  const [other, setOther] = useState(false);
  const old = toDatetimeLocalValue(order.dueAt);
  const dayText = (ymd: string) => formatDayMonthLong(fromDatetimeLocalValue(`${ymd}T12:00`) ?? '', locale);
  const weekday = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number);
    return t(`payrollSettings.weekday.${new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay() || 7}`);
  };
  const save = async () => {
    await update.mutateAsync({ promisedAt: `${day}T${old.slice(11, 16) || DEFAULT_TIME}` });
    onClose();
  };
  const chip = (on: boolean) =>
    cn(
      'min-h-11 rounded-lg border px-3.5 text-sm font-medium transition-colors',
      on ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary' : 'border-border hover:bg-muted/50',
    );
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(`${K}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`${K}.order`, { n: `№\u00a0${order.orderNumber}`, status: t(`orderStatus.${order.status}`) })}{' '}
            {order.dueAt ? t(`${K}.was`, { day: formatDayMonthLong(order.dueAt, locale) }) : null}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <InfoCallout icon={Phone}>
            {order.customerPhone
              ? t(`${K}.callFirst`, {
                  name: order.customerName ?? t(`${K}.customer`),
                  phone: formatPhoneOrDash(order.customerPhone),
                })
              : t(`${K}.agreeFirst`)}
          </InfoCallout>
          <div className="space-y-2">
            <p className="text-sm font-medium">{t(`${K}.question`)}</p>
            <div className="flex flex-wrap gap-2">
              {days.map((ymd, n) => (
                <button
                  key={ymd}
                  type="button"
                  aria-pressed={!other && day === ymd}
                  className={chip(!other && day === ymd)}
                  onClick={() => {
                    setOther(false);
                    setDay(ymd);
                  }}
                >
                  {n === 0 && nextReadyDays(today)[0] === ymd ? t(`${K}.tomorrow`) : weekday(ymd)}
                  <span className="ml-1.5 text-[13px] font-normal text-muted-foreground">{dayText(ymd)}</span>
                </button>
              ))}
              <button
                type="button"
                aria-pressed={other}
                className={chip(other)}
                onClick={() => {
                  setOther(true);
                  setDay('');
                }}
              >
                {t(`${K}.other`)}
              </button>
            </div>
            {other ? <DateField value={day} min={today} onChange={setDay} aria-label={t(`${K}.question`)} /> : null}
            {/* Taqiq emas: mijoz bilan dam olish kuniga ham kelishish mumkin. */}
            {day && isPromiseDayOff(day, form?.promiseRules) ? (
              <InfoCallout tone="warning">{t('createOrder.fields.promisedAtDayOff')}</InfoCallout>
            ) : null}
          </div>
          <p className="text-[13px] leading-snug text-muted-foreground">{t(`${K}.history`)}</p>
        </DialogBody>
        <DialogFooter>
          {order.customerPhone ? (
            <Button asChild variant="outline">
              <a href={`tel:${order.customerPhone}`}>
                <Phone className="size-4" aria-hidden />
                {t('operatorHome.todo.call')}
              </a>
            </Button>
          ) : (
            <Button variant="outline" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
          )}
          <Button disabled={!day || update.isPending} onClick={() => void save().catch(() => undefined)}>
            {t(update.isPending ? 'common.actions.saving' : 'common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
