import { useState } from 'react';
import { CalendarPlus, ChevronRight, PhoneCall, Truck, UserPlus, type LucideIcon } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { InfoCallout } from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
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
  focusDialogItself,
} from '@/components/ui/dialog';
import { TimeField } from '@/components/ui/time-field';
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { addDaysYmd } from '@/lib/calendar-grid';
import { formatDayMonth, fromDatetimeLocalValue } from '@/lib/format-date';
import { businessTodayYmd } from '@/lib/resolve-date-range';
import { cn } from '@/lib/utils';
import type { ItemToStart, SolveOptions, WorkshopOrderRow } from '@/modules/operations';
import { formatShortId, useOrder, useOrderFormData, useUpdateOrderAdmin } from '@/modules/orders';
import { isPromiseDayOff } from '@/modules/orders/utils/promise-preview';
import { AssignWorkerDialog } from '../line/AssignWorkerDialog';
import { AssignWorkDialog } from '../line/WorkStep';
import { newTimeDraft } from './new-time';

const S = 'workshopOverview.solve';
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * «YECHIM TANLASH» (egasi, 2026-12-22): kechikkan buyurtmada nima qilsa bo'ladi —
 * tayyorini yetkazish, mijoz bilan yangi vaqt kelishish, xodim tayinlash. Yangi
 * amal emas: uchalasi ham bor yo'llarni ochadi, faqat bittasini izlash shart emas.
 */
export function SolveDialog({
  order,
  options,
  onClose,
}: {
  order: WorkshopOrderRow;
  options: SolveOptions;
  onClose: () => void;
}) {
  const [step, setStep] = useState<'menu' | 'time' | 'items'>('menu');
  const [item, setItem] = useState<ItemToStart | null>(null);
  const toStart = order.solve?.toStart ?? [];

  if (item) {
    return item.job === 'work' ? (
      <AssignWorkDialog item={{ ...item, workId: item.workId!, workName: item.workName ?? '' }} onClose={onClose} />
    ) : (
      <AssignWorkerDialog item={item} side={item.job} lineId={item.lineId} onClose={onClose} />
    );
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md" onOpenAutoFocus={focusDialogItself}>
        {step === 'time' ? (
          <NewTime order={order} onBack={() => setStep('menu')} onDone={onClose} />
        ) : step === 'items' ? (
          <Items order={order} items={toStart} onPick={setItem} onBack={() => setStep('menu')} />
        ) : (
          <Menu
            order={order}
            options={options}
            items={toStart}
            onTime={() => setStep('time')}
            onAssign={() => (toStart.length === 1 ? setItem(toStart[0]) : setStep('items'))}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** «Dilnoza Rahimova. Muddati kecha 18:00 edi.» */
function useWho(order: WorkshopOrderRow) {
  const { t } = useTranslation();
  const { formatDateTimeCompact } = useFormatDate();
  const due = order.deadlineAt
    ? t(`${S}.${order.due === 'overdue' ? 'was' : 'due'}`, { when: lower(formatDateTimeCompact(order.deadlineAt)) })
    : '';
  return `${order.customerName}. ${due}`.trim();
}

function Menu({
  order,
  options,
  items,
  onTime,
  onAssign,
  onClose,
}: {
  order: WorkshopOrderRow;
  options: SolveOptions;
  items: ItemToStart[];
  onTime: () => void;
  onAssign: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const who = useWho(order);
  const kinds = (ready: boolean) => [
    ...new Set(order.parts.filter((p) => (p.state.type === 'ready') === ready).map((p) => p.kindName.toLowerCase())),
  ];
  const [ready, rest] = [kinds(true), kinds(false)];
  // Gilamning biri tayyor, biri yo'q bo'lsa «tayyor gilamni» chalkashtiradi.
  const kind = ready.length === 1 && !rest.includes(ready[0]) ? ready[0] : null;
  const single = items.length === 1 ? items[0] : null;
  const free = single ? single.free.slice(0, 3) : [];
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t(`${S}.title`, { number: order.orderNumber })}</DialogTitle>
        <DialogDescription>{who}</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-2.5">
        {options.split ? (
          <Option
            icon={Truck}
            title={kind ? t(`${S}.splitKind`, { kind }) : t(`${S}.split`)}
            hint={t(`${S}.splitHint`)}
            onClick={() => navigate(`/orders/${order.orderId}?split=1`)}
          />
        ) : null}
        {options.time ? <Option icon={CalendarPlus} title={t(`${S}.time`)} hint={order.deadlineAt ? t(`${S}.timeHint`) : undefined} onClick={onTime} /> : null}
        {options.assign ? (
          <Option
            icon={UserPlus}
            title={single ? t(`${S}.assignKind`, { kind: single.kindName }) : t(`${S}.assign`)}
            hint={
              !single
                ? t(`${S}.assignMany`, { count: items.length })
                : free.length
                  ? t(`${S}.free`, { names: free.join(', ') })
                  : t(`${S}.nobodyFree`)
            }
            onClick={onAssign}
          />
        ) : null}
        {order.solve?.byDelivery ? <InfoCallout>{t(`${S}.byDelivery`)}</InfoCallout> : null}
      </DialogBody>
      <DialogFooter>
        <Button asChild variant="outline">
          <Link to={`/orders/${order.orderId}`}>{t('workshopOverview.signals.openOrder')}</Link>
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>
          {t('common.actions.close')}
        </Button>
      </DialogFooter>
    </>
  );
}

function Option({ icon: Icon, title, hint, onClick }: { icon: LucideIcon; title: string; hint?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full cursor-pointer items-center gap-3.5 rounded-xl border border-border p-3.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      <Icon className="size-5.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        {hint ? <span className="mt-0.5 block text-sm text-muted-foreground">{hint}</span> : null}
      </span>
      <ChevronRight className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  );
}

/** Ish kutayotgan buyum bir nechta bo'lsa — avval qaysi biri. */
function Items({
  order,
  items,
  onPick,
  onBack,
}: {
  order: WorkshopOrderRow;
  items: ItemToStart[];
  onPick: (item: ItemToStart) => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const who = useWho(order);
  const job = (i: ItemToStart) =>
    i.job === 'work'
      ? t('workshopOverview.state.workWaiting', { work: i.workName ?? '' })
      : t(`workshopOverview.state.${i.job === 'wash' ? 'washQueue' : 'packQueue'}`);
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t(`${S}.pickItem`)}</DialogTitle>
        <DialogDescription>{who}</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-2.5">
        {items.map((i) => (
          <button
            key={i.itemId}
            type="button"
            onClick={() => onPick(i)}
            className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-border p-3 text-left text-sm transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <ServiceArt flat name={i.kindName} kind={i.itemKind} size={36} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">
                {i.kindName} {formatShortId(i.shortId)}
              </span>
              <span className="block text-muted-foreground">{job(i)}</span>
            </span>
            <ChevronRight className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        ))}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          {t('common.actions.back')}
        </Button>
      </DialogFooter>
    </>
  );
}

function NewTime({ order, onBack, onDone }: { order: WorkshopOrderRow; onBack: () => void; onDone: () => void }) {
  const { t, locale } = useTranslation();
  const { formatDateTimeCompact } = useFormatDate();
  const who = useWho(order);
  const { data: detail } = useOrder(order.orderId);
  const { data: form } = useOrderFormData();
  const update = useUpdateOrderAdmin(order.orderId);
  // Pastki chegara kunni tanlash va ogohlantirish uchun; soat sifatida faqat
  // hisob aniq bo'lganda (`signal.readyAt`) aytiladi.
  const earliest = order.solve?.notBefore ?? null;
  const readyAt = order.signal?.readyAt ?? null;
  const [now] = useState(() => Date.now());
  const today = businessTodayYmd(new Date(now));
  const [first, second] = [addDaysYmd(today, 1), addDaysYmd(today, 2)];
  const [draft, setDraft] = useState(() => newTimeDraft(order.deadlineAt, earliest, today));
  const [other, setOther] = useState(draft.day !== first && draft.day !== second);

  const value = draft.day && draft.time ? `${draft.day}T${draft.time}` : '';
  const iso = fromDatetimeLocalValue(value);
  const passed = Boolean(iso) && new Date(iso!).getTime() <= now;
  // Taqiq emas: hisob eng yaxshi holat uchun, lekin rahbar boshqacha bilishi mumkin.
  const tooEarly = !passed && Boolean(iso && earliest && iso < earliest);
  const phone = detail?.customer?.phoneNumber;
  const chip = (title: string, hint: string, on: boolean, onClick: () => void) => (
    <button
      key={title}
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'min-h-14 cursor-pointer rounded-xl border px-2 py-2 text-center text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
        on ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:bg-muted/50',
      )}
    >
      <span className="block font-semibold">{title}</span>
      <span className="block text-[13px] text-muted-foreground">{hint}</span>
    </button>
  );
  const dayText = (day: string) => formatDayMonth(fromDatetimeLocalValue(`${day}T12:00`)!, locale);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t(`${S}.newTime`, { number: order.orderNumber })}</DialogTitle>
        <DialogDescription>{who}</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-4">
        {phone ? (
          <Button asChild variant="outline" className="w-full">
            <a href={`tel:${phone}`}>
              <PhoneCall className="size-4" />
              {t(`${S}.call`, { phone })}
            </a>
          </Button>
        ) : null}
        <div className="space-y-2">
          <p className="text-sm font-medium">{t(`${S}.day`)}</p>
          <div className="grid grid-cols-3 gap-2">
            {chip(t(`${S}.tomorrow`), dayText(first), !other && draft.day === first, () => {
              setOther(false);
              setDraft((d) => ({ ...d, day: first }));
            })}
            {chip(t(`${S}.dayAfter`), dayText(second), !other && draft.day === second, () => {
              setOther(false);
              setDraft((d) => ({ ...d, day: second }));
            })}
            {chip(t(`${S}.other`), t(`${S}.otherHint`), other, () => setOther(true))}
          </div>
          {other ? (
            <DateField
              required
              min={today}
              value={draft.day}
              onChange={(day) => setDraft((d) => ({ ...d, day }))}
              aria-label={t(`${S}.day`)}
            />
          ) : null}
        </div>
        <div className="space-y-2">
          <label htmlFor="solve-time" className="block text-sm font-medium">
            {t(`${S}.hour`)}
          </label>
          <TimeField
            id="solve-time"
            required
            minuteStep={15}
            value={draft.time}
            onChange={(time) => setDraft((d) => ({ ...d, time }))}
            aria-invalid={passed || undefined}
          />
          {passed ? <p className="text-sm text-destructive">{t(`${S}.passed`)}</p> : null}
        </div>
        {tooEarly ? (
          <InfoCallout tone="warning">{t(`${S}.tooEarly`, { time: lower(formatDateTimeCompact(earliest!)) })}</InfoCallout>
        ) : null}
        {isPromiseDayOff(value, form?.promiseRules) ? (
          <InfoCallout tone="warning">{t('createOrder.fields.promisedAtDayOff')}</InfoCallout>
        ) : null}
        <InfoCallout>
          {readyAt && !tooEarly ? <p>{t(`${S}.earliest`, { time: lower(formatDateTimeCompact(readyAt)) })}</p> : null}
          <p>{t(`${S}.noMessage`)}</p>
        </InfoCallout>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack} disabled={update.isPending}>
          {t('common.actions.back')}
        </Button>
        <Button
          type="button"
          disabled={!iso || passed || update.isPending}
          onClick={() => update.mutate({ promisedAt: value }, { onSuccess: onDone })}
        >
          {t(update.isPending ? 'common.actions.saving' : 'common.actions.save')}
        </Button>
      </DialogFooter>
    </>
  );
}
