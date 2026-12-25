import { lowerFirst } from '@/modules/text/join-text';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ArrowRight, PhoneCall, ShoppingBag, UserPlus } from 'lucide-react';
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
import { PhoneInput } from '@/components/ui/phone-input';
import { CustomerPerkTags } from '@/components/customers/CustomerPerkTags';
import { LeadAvatar } from '@/components/order-requests/LeadAvatar';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatTimeOfDay } from '@/lib/format-date';
import { extractUzPhoneDigits, formatPhoneOrDash, normalizePhone } from '@/lib/phone';
import {
  usePhoneLookup,
  useStartOrderRequestCall,
  type PhoneLookup,
} from '@/modules/order-requests';

const K = 'orderRequests.inbox.callStart';

/**
 * «Qo'ng'iroq keldi» (2026-11-21, foydalanuvchi bilan kelishilgan: bitta
 * odam → bitta murojaat → bitta ish joyi). Avval qo'ng'iroq ikki ekranga
 * tushardi: ochiq murojaati bor odam — «Murojaatlar»ga, yo'q odam — «Mijoz
 * bilan aloqa» formasiga. Endi raqam yoziladi va har doim O'SHA murojaat
 * ish joyi ochiladi:
 * - raqam bazada, ochiq murojaati bor — o'sha murojaat;
 * - raqam bazada, murojaati yo'q — shu odamga yangi murojaat;
 * - raqam yo'q — bugun/kecha raqamsiz yozganlar taklif qilinadi
 *   («Shu odam» — raqam o'sha Instagram/Telegram murojaatiga bog'lanadi).
 * Natija bu yerda yozilmaydi — ish joyidagi «Natijani yozish» oynasida.
 */
export function CallStartDialog({
  initialPhone = '',
  auto = false,
  onClose,
  onOpened,
}: {
  initialPhone?: string;
  /**
   * Kiruvchi qo'ng'iroq kartasidan: tanlash kerak bo'lmasa (raqam bazada
   * bor yoki raqamsiz yozganlar yo'q) oyna kutmasdan murojaatni ochadi.
   */
  auto?: boolean;
  onClose: () => void;
  /** `order` — murojaat bilan birga buyurtma oynasi ham ochiladi. */
  onOpened: (requestId: string, order?: boolean) => void;
}) {
  const { t } = useTranslation();
  const [phone, setPhone] = useState(() => normalizePhone(initialPhone));
  const full = extractUzPhoneDigits(phone).length === 9 ? normalizePhone(phone) : null;
  const { data, isFetching } = usePhoneLookup(full);
  const lookup = data && full && data.phone === full ? data : null;
  const start = useStartOrderRequestCall();

  const go = async (requestId?: string, order = false) => {
    if (!full) return;
    try {
      const res = await start.mutateAsync({ phone: full, requestId });
      onOpened(res.id, order);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const autoDone = useRef(false);
  useEffect(() => {
    if (!auto || autoDone.current || !lookup) return;
    if (lookup.customer || !lookup.candidates.length) {
      autoDone.current = true;
      void go();
    }
    // `go` har chizishda yangi — faqat natija kelganda bir marta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, lookup]);

  return (
    <Dialog open onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <span
                aria-hidden
                className="absolute inset-0 animate-ping rounded-full bg-primary/15 motion-reduce:hidden"
                style={{ animationDuration: '2s' }}
              />
              <PhoneCall className="relative size-[18px]" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <DialogTitle>{t(`${K}.title`)}</DialogTitle>
              <DialogDescription>{t(`${K}.subtitle`)}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="call-start-phone" className="text-xs font-medium text-muted-foreground">
              {t(`${K}.phoneLabel`)}
            </label>
            <PhoneInput
              id="call-start-phone"
              autoFocus
              value={phone}
              onChange={setPhone}
              checking={!!full && isFetching}
              className="h-11 text-base tabular-nums"
            />
          </div>
          {full && !lookup ? (
            <p className="text-sm text-muted-foreground">{t(`${K}.checking`)}</p>
          ) : null}
          {lookup ? (
            <LookupResult lookup={lookup} busy={start.isPending} onPick={go} />
          ) : null}
        </DialogBody>
        <DialogFooter>
          {/* Tanilgan mijoz: gap ko'pincha buyurtma haqida — asosiy tugma shu. */}
          {lookup?.customer ? (
            <>
              <Button variant="outline" disabled={start.isPending} onClick={() => go()}>
                {lookup.openRequest ? t(`${K}.open`) : t(`${K}.create`)}
              </Button>
              <Button disabled={start.isPending} onClick={() => go(undefined, true)}>
                <ShoppingBag className="size-4" />
                {t('createOrder.quick.open')}
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
          )}
          {lookup && !lookup.customer && !lookup.candidates.length ? (
            <Button disabled={start.isPending} onClick={() => go()}>
              {t(`${K}.create`)}
              <ArrowRight className="size-4" />
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LookupResult({
  lookup,
  busy,
  onPick,
}: {
  lookup: PhoneLookup;
  busy: boolean;
  onPick: (requestId?: string) => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  if (lookup.customer) {
    const c = lookup.customer;
    return (
      <div className="flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/[0.04] p-3.5 dark:bg-primary/10">
        <LeadAvatar
          name={c.name}
          source={lookup.openRequest?.source ?? 'call'}
          size="lg"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="truncate font-semibold">
            {c.name ?? t(`${K}.foundUnknown`)}
          </p>
          <p className="text-xs tabular-nums text-muted-foreground">
            {formatPhoneOrDash(lookup.phone)}
            {', '}
            {c.ordersCount
              ? lowerFirst(t(`${K}.orders`, { count: c.ordersCount, n: c.lastOrderNumber ?? '—' }))
              : lowerFirst(t(`${K}.noOrders`))}
          </p>
          <p className="flex items-center gap-1.5 pt-0.5 text-sm">
            <span
              aria-hidden
              className={lookup.openRequest ? 'size-1.5 rounded-full bg-amber-500' : 'size-1.5 rounded-full bg-primary'}
            />
            {lookup.openRequest
              ? `${t(`${K}.openReq`, {
                  source: t(`orderRequests.sources.${lookup.openRequest.source}`),
                })}, ${formatDate(lookup.openRequest.createdAt)}`
              : t(`${K}.noOpen`)}
          </p>
          <CustomerPerkTags perks={c.perks} className="pt-1.5" />
        </div>
      </div>
    );
  }
  if (!lookup.candidates.length) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-dashed border-border p-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <UserPlus className="size-4" />
        </span>
        <div className="space-y-0.5 text-sm">
          <p className="font-medium">{t(`${K}.notFound`)}</p>
          <p className="text-muted-foreground">{t(`${K}.newHint`)}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="grid gap-2.5">
      <div className="space-y-0.5">
        <p className="text-sm font-medium">{t(`${K}.notFound`)}</p>
        <p className="text-sm text-muted-foreground">{t(`${K}.candidates`)}</p>
      </div>
      <ul className="grid gap-2">
        {lookup.candidates.map((c) => (
          <Candidate key={c.id} c={c} busy={busy} onPick={() => onPick(c.id)} />
        ))}
      </ul>
      <Button
        variant="ghost"
        className="justify-self-start text-muted-foreground"
        disabled={busy}
        onClick={() => onPick()}
      >
        <UserPlus className="size-4" />
        {t(`${K}.newPerson`)}
      </Button>
    </div>
  );
}

function Candidate({
  c,
  busy,
  onPick,
}: {
  c: PhoneLookup['candidates'][number];
  busy: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const today = new Date(c.at).toDateString() === new Date().toDateString();
  const name = c.name ?? t('orderRequests.inbox.guest');
  return (
    <li className="flex items-center gap-3 rounded-xl border border-border/70 bg-background p-2.5 transition-colors hover:border-primary/40">
      <LeadAvatar name={name} src={c.profilePic} source={c.source} />
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex items-baseline gap-2">
          <span className="truncate text-sm font-semibold">{name}</span>
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {today ? formatTimeOfDay(c.at, locale) : formatDate(c.at)}
          </span>
        </span>
        {c.preview ? (
          <span className="block w-fit max-w-full truncate rounded-lg rounded-tl-sm bg-muted px-2 py-1 text-xs text-foreground/80">
            {c.preview}
          </span>
        ) : null}
      </span>
      <Button size="sm" variant="outline" disabled={busy} onClick={onPick}>
        {t(`${K}.thisPerson`)}
      </Button>
    </li>
  );
}
