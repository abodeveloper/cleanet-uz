import { useEffect, useState } from 'react';
import { useDeclineReasons } from '@/modules/order-requests/hooks/useDeclineReasons';
import { Link, useNavigate } from 'react-router-dom';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  MessageCircleOff,
  PhoneMissed,
  PhoneOff,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  ThumbsDown,
  Undo2,
  Combine,
  Clock3,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import {
  FOLLOW_UP_DEFER_REASONS,
  formatOperatorCallReason,
  type FollowUpDeferReason,
} from '@/modules/follow-ups/operator-call-reasons';
import { useFormatDate, useTranslation } from '@/i18n';
import { useNow } from '@/hooks/useNow';
import { formatPhoneOrDash, toTelHref } from '@/lib/phone';
import { cn, formatMoney } from '@/lib/utils';
import { OutcomeOptionGrid } from '@/components/follow-ups/OutcomeOptionGrid';
import { useAuthStore } from '@/stores/auth-store';
import { requestDisplayName } from '@/modules/order-requests/utils/request-text';
import {
  buildOrderRequestOrderHref,
  useMarkOrderRequestCalling,
  useOrderRequestOutcome,
  useReleaseOrderRequestCalling,
  useUnblockOrderRequest,
  useAttachOrderRequestPhone,
  type OrderRequest,
  type OrderRequestDeclineReason,
  type OrderRequestOutcomeInput,
  isOperatorCallSource,
  useConfirmOrderRequestMatch,
} from '@/modules/order-requests';
import { InfoCallout } from '@/components/common';

/**
 * «Murojaatlar» ish joyining qismlari: mas'ul chiplari, «Shu odammi?»,
 * mijoz konteksti, ochiq holat izohi, yopilgan natija va natija oynasi
 * (`CallDialog`). Sahifaning o'zi — `pages/OrderRequestsPage.tsx`.
 */

/** Raqam bazadagi boshqa mijozga mos keldi — jimgina emas, operator tasdiqlaydi. */
export function MatchCheck({
  request,
  canWork,
}: {
  request: OrderRequest;
  canWork: boolean;
}) {
  const { t } = useTranslation();
  const confirm = useConfirmOrderRequestMatch();
  const c = request.customer;
  const act = (yes: boolean) =>
    confirm
      .mutateAsync({ id: request.id, confirm: yes })
      .catch((err) => toast.error(err instanceof Error ? err.message : String(err)));
  return (
    <InfoCallout tone="warning" title={t('orderRequests.match.title')}>
      {t('orderRequests.match.body', {
        name: c.fullName || formatPhoneOrDash(c.phoneNumber),
        phone: formatPhoneOrDash(c.phoneNumber),
        orders: c.ordersCount,
      })}
      {canWork ? (
        <span className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" disabled={confirm.isPending} onClick={() => void act(true)}>
            {t('orderRequests.match.yes')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={confirm.isPending}
            onClick={() => void act(false)}
          >
            {t('orderRequests.match.no')}
          </Button>
        </span>
      ) : null}
    </InfoCallout>
  );
}


/** «14:20 da qo'ng'iroq qildi» yoki «3 marta qo'ng'iroq qildi · oxirgisi 14:35». */
export function MissedCallLine({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const count = request.missedCalls ?? 1;
  const time = formatDateTime(request.lastMissedCallAt ?? request.createdAt);
  return (
    <>
      {count > 1
        ? t('orderRequests.call.many', { count, time })
        : t('orderRequests.call.once', { time })}
    </>
  );
}

/** «Yangi mijoz» yoki «Doimiy · 5 ta buyurtma» (+ qarz). */
export function CustomerContext({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const c = request.customer;
  if (c.unknown) {
    return (
      <Badge variant="info" className="gap-1 whitespace-nowrap">
        <Sparkles className="size-3" />
        {t('orderRequests.call.notInBase')}
      </Badge>
    );
  }
  if (c.removed) {
    return (
      <span className="text-xs text-muted-foreground">
        {t('orderRequests.customer.removed')}
      </span>
    );
  }
  return (
    <>
      {c.isNew || c.ordersCount === 0 ? (
        <Badge variant="info" className="gap-1 whitespace-nowrap">
          <Sparkles className="size-3" />
          {t('orderRequests.customer.new')}
        </Badge>
      ) : (
        <Badge variant="muted" className="whitespace-nowrap">
          {t('orderRequests.customer.regularShort', { count: c.ordersCount })}
        </Badge>
      )}
      {c.debt > 0 ? (
        <Badge variant="warning" className="whitespace-nowrap">
          {t('orderRequests.customer.debt', { amount: formatMoney(c.debt) })}
        </Badge>
      ) : null}
    </>
  );
}

/** Ochiq so'rov: kim gaplashyapti, oxirgi urinish — qisqa qatorlar. */
export function OpenState({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  // Oxirgi URINISH (operator qo'ng'iroq qilgan) — «Qo'ng'iroq keldi» emas.
  const last = request.attemptLog.filter((a) => a.result !== 'call_in').at(-1);
  // «Keyinroq» sababi — operator qo'ng'irog'i kartasida o'z qatorida turadi.
  const deferText = isOperatorCallSource(request.source)
    ? null
    : formatOperatorCallReason(
        request.deferReason,
        request.deferReason ? request.note : null,
        t,
        'followUpDeferReasons',
      );
  return (
    <>
      {deferText ? (
        <p className="text-xs text-muted-foreground">
          {t('orderRequests.sourceCall.reason')}: {deferText}
        </p>
      ) : null}
      {request.attempts > 0 && last ? (
        <p className="text-xs text-muted-foreground">
          {t('orderRequests.state.attempts', {
            count: request.attempts,
            max: request.maxAttempts,
          })}
          {', '}
          {formatDateTime(last.at)}
          {last.byName ? ` (${last.byName})` : ''}
          {' — '}
          {/* Qayta qo'ng'iroq vaqti o'ngdagi chipda — bu yerda takrorlanmaydi. */}
          {last.result === 'no_answer'
            ? t('orderRequests.attempt.no_answer')
            : t('orderRequests.attempt.callbackAsked')}
        </p>
      ) : null}
    </>
  );
}

/** Ko'rib chiqilgan so'rov: natija bitta jumla bilan. */
/** Mijoz kartasidagi «Murojaatlar» tabi ham shu ko'rinishni ishlatadi. */
export function ClosedOutcome({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const { name: reasonName } = useDeclineReasons();
  const { formatDateTime, formatDateAbsolute } = useFormatDate();
  const role = useAuthStore((s) => s.user?.role);
  const unblock = useUnblockOrderRequest();
  const meta = [
    request.handledBy?.fullName,
    request.handledAt ? formatDateTime(request.handledAt) : null,
  ]
    .filter(Boolean)
    .join(', ');

  const head = (() => {
    switch (request.status) {
      case 'converted':
        return (
          <span className="flex items-center gap-1.5 font-medium text-primary">
            <CheckCircle2 className="size-4" />
            {t('orderRequests.closed.converted')}
            {request.order ? (
              <Link to={`/orders/${request.order.id}`} className="hover:underline">
                №{'\u00a0'}{request.order.orderNumber}
              </Link>
            ) : null}
          </span>
        );
      case 'declined':
        return (
          <span className="flex flex-wrap items-center gap-x-1.5 font-medium">
            <ThumbsDown className="size-4 text-muted-foreground" />
            {t('orderRequests.closed.declined')}
            {request.declineReason ? (
              <span className="font-normal text-muted-foreground">
                {reasonName(request.declineReason)}
              </span>
            ) : null}
          </span>
        );
      case 'fake':
        return (
          <span className="flex items-center gap-1.5 font-medium text-destructive">
            <ShieldAlert className="size-4" />
            {t('orderRequests.closed.fake')}
          </span>
        );
      case 'not_order':
        return (
          <span className="flex items-center gap-1.5 font-medium">
            <MessageCircleOff className="size-4 text-muted-foreground" />
            {t('orderRequests.notOrder.closed')}
          </span>
        );
      case 'merged':
        return (
          <span className="flex items-center gap-1.5 font-medium">
            <Combine className="size-4 text-muted-foreground" />
            {t('orderRequests.inbox.duplicates.closed')}
          </span>
        );
      case 'unreachable':
        return (
          <span className="flex items-center gap-1.5 font-medium">
            {request.declineReason === 'silent' ? (
              <>
                <MessageCircleOff className="size-4 text-muted-foreground" />
                {t('orderRequests.declineReasons.silent')}
              </>
            ) : (
              <>
                <PhoneMissed className="size-4 text-muted-foreground" />
                {t('orderRequests.closed.unreachable', { count: request.attempts })}
              </>
            )}
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1.5 font-medium">
            <Undo2 className="size-4 text-muted-foreground" />
            {t('orderRequests.closed.cancelled')}
            {/* Mijoz bekor qilgach ixtiyoriy tanlagan sabab (botda / Kabinetda). */}
            {request.declineReason ? (
              <span className="font-normal text-muted-foreground">
                — {reasonName(request.declineReason)}
              </span>
            ) : null}
          </span>
        );
    }
  })();

  return (
    <div className="space-y-1 text-sm">
      {head}
      {meta && request.status !== 'cancelled' ? (
        <p className="text-xs text-muted-foreground">{meta}</p>
      ) : null}
      {request.note ? (
        <p className="text-xs text-muted-foreground">«{request.note}»</p>
      ) : null}
      {request.status === 'fake' && request.blockedUntil ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Ban className="size-3.5" />
          {t('orderRequests.closed.blocked', {
            date: formatDateAbsolute(request.blockedUntil),
          })}
          {role === 'company_admin' ? (
            <Button
              size="sm"
              variant="outline"
              disabled={unblock.isPending}
              onClick={async () => {
                await unblock.mutateAsync(request.id);
                toast.success(t('orderRequests.toast.unblocked'));
              }}
            >
              {t('orderRequests.actions.unblock')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ─── Qo'ng'iroq natijasi oynasi ────────────────────────────────────────
//
// «Qo'ng'iroqlar» sahifasidagi natija oynasi bilan BIR XIL naqsh:
// `OutcomeOptionGrid` + tanlangan natijaning rangli paneli
// (`FollowUpCompleteFields`). Bitta ilovada ikki xil natija oynasi
// bo'lmasin.

type Choice = 'agreed' | 'no_answer' | 'callback' | 'declined' | 'not_order' | 'fake';

const OUTCOME_META = {
  agreed: { icon: ShoppingBag, tone: 'primary' as const },
  callback: { icon: CalendarClock, tone: 'amber' as const },
  declined: { icon: PhoneOff, tone: 'red' as const },
  not_order: { icon: MessageCircleOff, tone: 'slate' as const },
  no_answer: { icon: PhoneMissed, tone: 'slate' as const },
};

/** Qayta qo'ng'iroq soatlari — ish kunining odatiy oralig'i. */
/** Kun ichidagi vaqtlar — har 30 daqiqa, 09:00 … 20:00. */
const CALLBACK_SLOTS: [number, number][] = Array.from({ length: 23 }, (_, i) => [
  9 + Math.floor(i / 2),
  (i % 2) * 30,
]);

/** «Tez orada» — hozirdan keyin, daqiqa. */
const SOON_MINUTES = [
  [15, 'in15'],
  [30, 'in30'],
  [60, 'inHourShort'],
  [120, 'in2h'],
] as const;

function atDayTime(dayOffset: number, hour: number, minute: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/**
 * Qayta qo'ng'iroq / eslatma vaqti — TUGMALAR bilan (brauzerning xom
 * datetime maydoni EMAS). 2026-11-21, rahbar: «faqat soat qilib qo'yma,
 * yaqinroq muddatlar ham bo'lsin»: tepada «Tez orada» (+15 / +30 daqiqa,
 * +1 / +2 soat), ostida kun va har 30 daqiqalik vaqt; bugun o'tib ketgan
 * vaqt ko'rsatilmaydi. Pastda tanlangan vaqt so'z bilan.
 */
export function CallbackPicker({
  value,
  onChange,
  label,
}: {
  value: Date | null;
  onChange: (d: Date) => void;
  /** Yorliq — berilmasa «qayta qo'ng'iroq» savoli. */
  label?: string;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const [day, setDay] = useState(0);
  // Oyna ochilgan payt — «Tez orada» shundan sanaladi (tanlangani belgilansin).
  const [openedAt] = useState(() => new Date());
  const now = useNow();
  const chip = (active: boolean) =>
    cn(
      'h-9 whitespace-nowrap rounded-md border px-1 text-xs font-medium tabular-nums transition-colors',
      active
        ? 'border-amber-400 bg-amber-100 text-amber-800 dark:border-amber-600 dark:bg-amber-400/15 dark:text-amber-300'
        : 'border-border bg-background hover:bg-muted',
    );
  const same = (a: Date | null, b: Date) =>
    !!a && Math.abs(a.getTime() - b.getTime()) < 60_000;
  const soon = SOON_MINUTES.map(
    ([m, key]) => [new Date(openedAt.getTime() + m * 60_000), key] as const,
  );
  const soonPicked = soon.some(([at]) => same(value, at));
  const slots = CALLBACK_SLOTS.map(([h, m]) => atDayTime(day, h, m)).filter(
    (at) => at.getTime() > now,
  );

  return (
    <div className="grid gap-3">
      <label className="block text-xs font-medium text-muted-foreground">
        {label ?? t('orderRequests.outcome.callbackPick')}
      </label>
      <div className="grid gap-1.5">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {t('orderRequests.outcome.pickSoon')}
        </p>
        <div className="grid grid-cols-4 gap-1.5">
          {soon.map(([at, key]) => (
            <button
              key={key}
              type="button"
              className={chip(same(value, at))}
              onClick={() => onChange(at)}
            >
              {t(`orderRequests.outcome.quick.${key}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-1.5">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {t('orderRequests.outcome.pickDay')}
        </p>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
          {[0, 1, 2].map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={day === d}
              className={cn(
                'h-7 rounded-md text-xs font-medium transition-colors',
                day === d
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={() => setDay(d)}
            >
              {t(`orderRequests.outcome.day.d${d}`)}
            </button>
          ))}
        </div>
        {slots.length ? (
          <div className="grid max-h-[8.5rem] grid-cols-5 gap-1.5 sm:grid-cols-6 overflow-y-auto pr-0.5">
            {slots.map((at) => (
              <button
                key={at.getTime()}
                type="button"
                className={chip(!soonPicked && same(value, at))}
                onClick={() => onChange(at)}
              >
                {String(at.getHours()).padStart(2, '0')}:
                {String(at.getMinutes()).padStart(2, '0')}
              </button>
            ))}
          </div>
        ) : (
          <p className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            {t('orderRequests.outcome.pickNoneToday')}
          </p>
        )}
      </div>
      {value ? (
        <p className="flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
          <Clock3 className="size-3.5" />
          {t('orderRequests.outcome.pickChosen', { when: formatDateTime(value.toISOString()) })}
        </p>
      ) : null}
    </div>
  );
}

/**
 * «Natijani yozish»: oyna ochilishi = «qo'ng'iroq qilyapman» (boshqalar
 * kartada ko'radi, to'siq emas). Natijasiz yopilsa belgi OLIB TASHLANADI —
 * aks holda hech kim gaplashmayotgan mijoz 10 daqiqa «band» ko'rinardi.
 */
/**
 * Natija qo'ng'iroqdanmi: qo'ng'iroq manbali murojaat, hozir kimdir telefonda
 * yoki oxirgi voqea «Qo'ng'iroq keldi».
 */
function isCallOutcome(request: OrderRequest): boolean {
  if (['call', 'missed_call', 'outreach'].includes(request.source)) return true;
  if (request.calling) return true;
  return request.attemptLog.at(-1)?.result === 'call_in';
}

export type CallIntent = 'order' | 'later' | 'close';
const INTENT_CHOICES: Record<CallIntent, readonly Choice[]> = {
  order: ['agreed'],
  later: ['callback', 'no_answer'],
  close: ['declined', 'not_order'],
};

export function CallDialog({
  request,
  intent,
  onClose,
  onSaved,
  onAgreed,
}: {
  request: OrderRequest;
  /**
   * Qaysi tugmadan ochildi (egasi tasdiqlagan maket, 2026-12-25): oynada faqat
   * o'sha ishga tegishli javoblar. Berilmasa — hammasi (bosh sahifadagi navbat).
   */
  intent?: CallIntent;
  onClose: () => void;
  /** Natija saqlandi (bekor qilinganda chaqirilmaydi). */
  onSaved?: () => void;
  /**
   * «Kelishildi» — buyurtma formasi shu ish joyida (yon panelda) ochiladi;
   * berilmasa eski yo'l: forma sahifasiga o'tish.
   */
  onAgreed?: (href: string) => void;
}) {
  const { t } = useTranslation();
  const declineReasons = useDeclineReasons();
  const { formatDateTime } = useFormatDate();
  const navigate = useNavigate();
  const markCalling = useMarkOrderRequestCalling();
  const releaseCalling = useReleaseOrderRequestCalling();
  const save = useOrderRequestOutcome();
  // Oldindan hech narsa tanlanmaydi (2026-11-21): «Kelishildi» tanlangan holda
  // ochilganda operator o'ylamay «Buyurtma ochish» ni bosardi.
  const [choice, setChoice] = useState<Choice | null>(
    intent === 'order' ? 'agreed' : intent === 'later' ? 'callback' : null,
  );
  const [callbackAt, setCallbackAt] = useState<Date | null>(null);
  const [reason, setReason] = useState<OrderRequestDeclineReason | null>(null);
  const [deferReason, setDeferReason] = useState<FollowUpDeferReason | null>(null);
  const [note, setNote] = useState('');
  const [name, setName] = useState('');
  const attachPhone = useAttachOrderRequestPhone();
  const [phone, setPhone] = useState('');
  const { mutate: markCallingMutate } = markCalling;
  // Instagram murojaatida qo'ng'iroq yo'q — «qo'ng'iroq qilyapti» belgisi ham.
  const fromInstagram = request.source === 'instagram';
  // Raqamsiz odamga buyurtma ochib bo'lmaydi — «Kelishildi» raqamni so'raydi.
  const needPhone = !request.customer.phoneNumber;

  useEffect(() => {
    // Tugmadan ochilganda qo'ng'iroq belgisi qo'yilmaydi: u murojaatni egallab,
    // oynani bekor qilganda ham mas'ul qoldirardi. Qo'ng'iroq — «Qo'ng'iroq» tugmasida.
    if (!fromInstagram && !intent) markCallingMutate(request.id);
  }, [request.id, markCallingMutate, fromInstagram, intent]);

  const tel = toTelHref(request.customer.phoneNumber);
  const lastAttempt = request.attempts + 1 >= request.maxAttempts;
  const canSave =
    (choice === 'agreed' &&
      (!needPhone || phone.replace(/\D/g, '').length >= 9)) ||
    choice === 'no_answer' ||
    choice === 'fake' ||
    choice === 'not_order' ||
    (choice === 'callback' &&
      !!callbackAt &&
      !!deferReason &&
      (deferReason !== 'other' || !!note.trim())) ||
    (choice === 'declined' && !!reason);

  // Botsiz murojaat (javobsiz qo'ng'iroq, operator qo'ng'irog'i, reja) —
  // mijozga botda xabar ketmaydi, izohlar shuni aytadi.
  const fromCall = request.source !== 'telegram';
  // Ismsiz odam bilan gaplashildi — ismi shu yerda yoziladi, aks holda
  // «Keyinroq»/«Voz kechdi» bilan qolgan qiziqqan odam ismsiz qolardi.
  const askName =
    request.customer.unknown === true &&
    (choice === 'callback' || choice === 'declined' || choice === 'not_order');
  const all = ['agreed', 'callback', 'declined', 'not_order', 'no_answer'] as const;
  const options = all
    .filter((v) => !intent || INTENT_CHOICES[intent].includes(v))
    // Raqami yo'q odamga qo'ng'iroq qilib bo'lmaydi — «ko'tarmadi» ham yo'q.
    .filter((v) => v !== 'no_answer' || (intent ? !needPhone : !fromInstagram))
    .map((value) => ({
    value,
    ...OUTCOME_META[value],
    label:
      value === 'not_order'
        ? t('orderRequests.notOrder.title')
        : t(`orderRequests.outcome.${value}.title`),
  }));

  const dismiss = () => {
    if (!fromInstagram && !intent) releaseCalling.mutate(request.id);
    onClose();
  };

  const submit = async () => {
    if (choice === 'agreed') {
      let target = request;
      if (needPhone) {
        try {
          target = await attachPhone.mutateAsync({ id: request.id, phone });
        } catch (err) {
          toast.error(err instanceof Error ? err.message : String(err));
          return;
        }
      }
      onClose();
      const href = buildOrderRequestOrderHref(target);
      if (onAgreed) onAgreed(href);
      else navigate(href);
      return;
    }
    const customerName = askName && name.trim() ? name.trim() : undefined;
    await save.mutateAsync({
      id: request.id,
      data: {
        customerName,
        ...(choice === 'callback'
          ? {
              result: 'callback' as const,
              callbackAt: callbackAt!.toISOString(),
              deferReason: deferReason!,
              note: note.trim() || undefined,
            }
          : choice === 'declined'
            ? {
                result: 'declined' as const,
                declineReason: reason!,
                note: note.trim() || undefined,
              }
            : choice === 'fake'
              ? { result: 'fake', note: note.trim() || undefined }
              : choice === 'not_order'
                ? { result: 'not_order', note: note.trim() || undefined }
                : { result: 'no_answer' }),
      } as OrderRequestOutcomeInput,
    });
    toast.success(
      choice === 'not_order'
        ? t('orderRequests.notOrder.toast')
        : t(`orderRequests.toast.${choice}`),
    );
    onClose();
    onSaved?.();
  };

  return (
    <Dialog open onOpenChange={(o) => (!o ? dismiss() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {/* Sarlavha kanalga qarab: qo'ng'iroq bo'lsa «Qo'ng'iroq natijasi»,
                yozishmada «Murojaat natijasi». */}
            {intent
              ? t(`orderRequests.inbox.action.title.${intent}`)
              : isCallOutcome(request)
              ? t('orderRequests.outcome.title')
              : t('orderRequests.outcome.titleChat')}
          </DialogTitle>
          <DialogDescription>
            {requestDisplayName(request, t)}
            {tel ? ', ' : null}
            {tel ? (
              <a href={tel} className="font-medium text-primary tabular-nums hover:underline">
                {formatPhoneOrDash(request.customer.phoneNumber)}
              </a>
            ) : null}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          {options.length > 1 ? (
            <OutcomeOptionGrid<Choice>
              value={choice ?? ('' as Choice)}
              onChange={setChoice}
              options={options}
              columns={2}
            />
          ) : null}

          {choice === 'agreed' ? (
            <div className="grid gap-2 rounded-lg border border-primary/25 bg-primary/5 p-3 dark:border-primary/30 dark:bg-primary/10">
              {/* Botda bo'lmagan odamga xabar bormaydi — va'da qilinmaydi. */}
              {request.chatId ? (
                <p className="text-xs text-muted-foreground">
                  {t('orderRequests.outcome.agreed.hint')}
                </p>
              ) : null}
              {needPhone ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {t('orderRequests.instagram.agreedPhone')}
                  </label>
                  <Input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+998 90 123 45 67"
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {choice === 'callback' ? (
            <div className="grid gap-3 rounded-lg border border-amber-200/80 bg-amber-50/50 p-3 dark:border-amber-900/40 dark:bg-amber-400/8">
              <p className="text-xs text-muted-foreground">
                {t('orderRequests.outcome.callback.hint')}
              </p>
              <CallbackPicker value={callbackAt} onChange={setCallbackAt} />
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t('orderRequests.outcome.deferReasonLabel')}
                </label>
                <Select
                  value={deferReason ?? undefined}
                  onValueChange={(v) => setDeferReason(v as FollowUpDeferReason)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t('common.actions.select')} />
                  </SelectTrigger>
                  <SelectContent>
                    {FOLLOW_UP_DEFER_REASONS.map((r) => (
                      <SelectItem key={r} value={r}>
                        {t(`followUpDeferReasons.${r}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {deferReason === 'other' ? (
                <Textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('orderRequests.outcome.notePlaceholder')}
                />
              ) : null}
            </div>
          ) : null}

          {askName ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('orderRequests.outcome.nameLabel')}
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={255}
                placeholder={t('orderRequests.outcome.namePlaceholder')}
              />
            </div>
          ) : null}

          {choice === 'declined' ? (
            <div className="grid gap-3 rounded-lg border border-red-200/80 bg-red-50/50 p-3 dark:border-red-900/40 dark:bg-red-400/8">
              <p className="text-xs text-muted-foreground">
                {fromCall
                  ? t('orderRequests.call.declinedHint')
                  : t('orderRequests.outcome.declined.hint')}
              </p>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t('orderRequests.outcome.reasonLabel')}
                </label>
                <Select
                  value={reason ?? undefined}
                  onValueChange={(v) => setReason(v as OrderRequestDeclineReason)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t('common.actions.select')} />
                  </SelectTrigger>
                  <SelectContent>
                    {declineReasons.options.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('orderRequests.outcome.notePlaceholder')}
              />
            </div>
          ) : null}

          {choice === 'not_order' ? (
            <div className="grid gap-3 rounded-lg border border-slate-200/80 bg-slate-50/50 p-3 dark:border-slate-700/40 dark:bg-slate-400/8">
              <p className="text-xs text-muted-foreground">
                {t('orderRequests.notOrder.hint')}
              </p>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('orderRequests.notOrder.notePlaceholder')}
              />
            </div>
          ) : null}

          {choice === 'no_answer' ? (
            <div className="grid gap-2 rounded-lg border border-slate-200/80 bg-slate-50/50 p-3 dark:border-slate-700/40 dark:bg-slate-400/8">
              <p className="text-xs text-muted-foreground">
                {t(
                  fromCall
                    ? lastAttempt
                      ? 'orderRequests.call.noAnswerHintLast'
                      : 'orderRequests.call.noAnswerHint'
                    : lastAttempt
                      ? 'orderRequests.outcome.no_answer.hintLast'
                      : 'orderRequests.outcome.no_answer.hint',
                  { count: request.attempts + 1, max: request.maxAttempts },
                )}
              </p>
            </div>
          ) : null}

          {choice === 'fake' ? (
            <div className="grid gap-3 rounded-lg border border-red-200/80 bg-red-50/50 p-3 dark:border-red-900/40 dark:bg-red-400/8">
              <p className="text-xs text-muted-foreground">
                {fromCall
                  ? t('orderRequests.call.fakeWarning')
                  : t('orderRequests.outcome.fake.warning')}
              </p>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('orderRequests.outcome.notePlaceholder')}
              />
            </div>
          ) : intent && intent !== 'close' ? null : (
            /* Kamdan-kam kerak va qaytarib bo'lmaydigan oqibatli — asosiy
               to'rda emas, pastda kichik havola. */
            <button
              type="button"
              onClick={() => setChoice('fake')}
              className="inline-flex items-center gap-1.5 justify-self-start text-xs font-medium text-muted-foreground hover:text-destructive"
            >
              <ShieldAlert className="size-3.5" />
              {t('orderRequests.outcome.fake.link')}
            </button>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={dismiss}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            disabled={!canSave || save.isPending || attachPhone.isPending}
            variant={choice === 'fake' ? 'destructive' : 'default'}
            onClick={() => void submit()}
          >
            {choice === 'agreed'
              ? t('orderRequests.outcome.agreed.submit')
              : choice === 'callback' && callbackAt
                ? t('orderRequests.outcome.callbackSubmit', {
                    when: formatDateTime(callbackAt.toISOString()),
                  })
                : t('common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
