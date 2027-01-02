import { useEffect, useState } from 'react';
import { HintTooltip } from '@/components/common/HintTooltip';
import {
  Copy,
  ExternalLink,
  MessageSquare,
  Send,
  Pencil,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/common';
import {
  ClickLogo,
  PaymeLogo,
} from '@/components/subscription/payment-method-logos';
import { RAHMAT_ICON, RAHMAT_PAY_BRANDS } from '@/lib/online-pay-brands';
import { useQueryClient } from '@tanstack/react-query';
import { useCancelAdvance } from '@/modules/payments';
import {
  buildSmsPayLink,
  useClickBotShare,
  useOrderClickCheckout,
  useSendClickToBot,
  withClickReturnUrl,
} from '@/modules/company-click';
import { formatMoney, cn } from '@/lib/utils';

type OnlineProvider = 'click' | 'payme';

/**
 * Telefon/planshetda `my.click.uz` havolasi brauzerda emas, Click ILOVASIDA
 * ochiladi (Universal/App Link) — ya'ni haydovchining o'z akkauntida.
 * Brauzerga buni taqiqlab bo'lmaydi, shuning uchun ogohlantiramiz.
 * Kompyuterda ilova yo'q — izoh ortiqcha.
 */
function isTouchDevice(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)').matches === true
  );
}

/**
 * `navigator.share` faqat HTTPS'da va hamma brauzerda emas (Telegram ichki
 * brauzeri, http orqali ochilgan sahifa). Shuning uchun tugma doim turadi —
 * ulashish bo'lmasa Telegram/SMS tanlovi chiqadi.
 */
function canShare(): boolean {
  return (
    typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  );
}

type LinkProps = {
  paymentUrl: string;
  amount?: string | number | null;
  className?: string;
  provider?: OnlineProvider;
  /** Bekor / summa o‘zgartirish uchun. */
  paymentId?: string;
  orderId?: string;
  asAdvance?: boolean;
  /** Havola ochilgan vaqt — muddat matni uchun. */
  createdAt?: string | null;
  /**
   * Avans dialogi ichida: kichikroq QR, aniq status va
   * «Summani o‘zgartirish / Bekor» ustma-ust (tor ekran).
   */
  compact?: boolean;
  /**
   * Holat qatori. Berilmasa — «Mijoz to'lashi kutilmoqda» (xodim QR
   * ko'rsatgan holat). Mijoz botda ochgan yoki hozir to'layotgan havolada
   * rost matn beriladi (`clickLinkLabelKey`).
   */
  statusLabel?: string | null;
  /** Mijoz raqami — SMS havolani to'g'ridan-to'g'ri unga tayyorlaydi. */
  customerPhone?: string | null;
  /** Havola o‘zgarganda yoki bekor qilinganda (dialogni yopish uchun). */
  onLinkSettled?: (
    next: { paymentUrl: string; amount: string; paymentId: string } | null,
  ) => void;
};

/**
 * QR + nusxa/ochish — uzun URL ko‘rsatilmaydi.
 * `paymentId` berilsa: summani o‘zgartirish va havolani bekor qilish.
 */
export function ClickPayLinkBlock({
  statusLabel,
  paymentUrl,
  amount,
  className,
  provider = 'click',
  paymentId,
  orderId,
  asAdvance,
  createdAt,
  compact = false,
  customerPhone,
  onLinkSettled,
}: LinkProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const cancel = useCancelAdvance();
  const checkout = useOrderClickCheckout();
  void createdAt;
  const [url, setUrl] = useState(paymentUrl);
  const [linkAmount, setLinkAmount] = useState(amount);
  const [editOpen, setEditOpen] = useState(false);
  const [newAmount, setNewAmount] = useState(
    amount != null ? String(Math.round(Number(amount))) : '',
  );
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [recreating, setRecreating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activePaymentId, setActivePaymentId] = useState(paymentId);
  // Mijoz korxona botiga ulangan bo'lsa — havolani o'sha yerga yuborish
  // (QR skaner qilish yoki messenjerda qo'lda yuborish shart emas).
  const botShare = useClickBotShare(activePaymentId);
  const sendToBot = useSendClickToBot();

  useEffect(() => {
    setUrl(paymentUrl);
    setLinkAmount(amount);
    setNewAmount(amount != null ? String(Math.round(Number(amount))) : '');
    setEditOpen(false);
    setConfirmCancel(false);
    setActivePaymentId(paymentId);
  }, [paymentUrl, amount, paymentId]);

  // Click webhook kechiksa kartada «kutilmoqda» qotib qolmasin.
  useEffect(() => {
    const id = window.setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    }, 5_000);
    return () => window.clearInterval(id);
  }, [queryClient]);

  const refreshStatus = () => {
    if (refreshing) return;
    setRefreshing(true);
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
    window.setTimeout(() => setRefreshing(false), 900);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      appToast.success('payment.clickOnline.linkCopied');
    } catch {
      appToast.error(t('payment.clickOnline.linkCopyFailed'));
    }
  };

  const [shareFallback, setShareFallback] = useState(false);
  const smsLink = buildSmsPayLink(customerPhone, url);

  const share = async () => {
    if (!canShare()) {
      setShareFallback((v) => !v);
      return;
    }
    try {
      await navigator.share({ url });
    } catch {
      // Foydalanuvchi oynani yopdi — xato emas.
    }
  };

  const busy = cancel.isPending || checkout.isPending || recreating;
  const canManage = Boolean(activePaymentId && orderId);
  const botAvailable = Boolean(botShare.data?.available && activePaymentId);
  // Telefonda havola brauzerda emas, xodimning O'Z Click ilovasida ochiladi —
  // u yerdan to'lash xodimning pulidan ketardi. Shuning uchun «Ochish» faqat
  // kompyuterda (avval telefonda ogohlantirish bilan ko'rsatilardi).
  const showOpen = !isTouchDevice();

  const openEdit = () => {
    setNewAmount(
      linkAmount != null ? String(Math.round(Number(linkAmount))) : '',
    );
    setEditOpen(true);
  };

  const applyNewAmount = async () => {
    if (!activePaymentId || !orderId) return;
    const n = Number(newAmount);
    if (!(n > 0)) {
      appToast.error(t('payment.clickOnline.amountRequired'));
      return;
    }
    setRecreating(true);
    try {
      // Backend o‘zi eski PENDING ni almashtiradi — alohida cancel YO‘Q
      // (aks holda «bekor qilindi» bildirishnomasi ketardi).
      const res = await checkout.mutateAsync({
        orderId,
        amount: n,
        asAdvance: Boolean(asAdvance),
      });
      setUrl(res.paymentUrl);
      setLinkAmount(res.amount);
      setNewAmount(String(Math.round(Number(res.amount))));
      setActivePaymentId(res.paymentId);
      setEditOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      appToast.success('payment.clickOnline.created');
      onLinkSettled?.({
        paymentUrl: res.paymentUrl,
        amount: String(res.amount),
        paymentId: res.paymentId,
      });
    } catch (err) {
      appToast.fromError(err);
    } finally {
      setRecreating(false);
    }
  };

  const doCancel = async () => {
    if (!activePaymentId) return;
    await cancel.mutateAsync(activePaymentId);
    setConfirmCancel(false);
    onLinkSettled?.(null);
  };

  /*
   * Ierarxiya: holat → QR → BITTA asosiy yuborish → ikkinchi darajali
   * qator → kichik boshqaruv havolalari. Ilgari yetti tugma bir xil kenglikda
   * ustma-ust turardi va eng baqiroq tugma — to'liq qizil «Bekor qilish» edi.
   */
  const primary = botAvailable ? (
    <Button
      type="button"
      className="w-full"
      disabled={sendToBot.isPending}
      onClick={() => activePaymentId && sendToBot.mutate(activePaymentId)}
    >
      <Send className="size-4" />
      {t('payment.clickOnline.sendToBot')}
    </Button>
  ) : smsLink ? (
    <Button type="button" className="w-full" asChild>
      <a href={smsLink}>
        <MessageSquare className="size-4" />
        {t('payment.clickOnline.smsToCustomer', { phone: customerPhone ?? '' })}
      </a>
    </Button>
  ) : null;
  const secondaryBtn = 'h-9 flex-1 text-xs sm:text-sm [&_svg]:size-3.5';

  return (
    <div className={cn('space-y-4', className)}>
      <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-medium">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/60" />
              <span className="relative inline-flex size-2 rounded-full bg-primary" />
            </span>
            {statusLabel || t('payment.clickOnline.awaitingCustomer')}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t('payment.clickOnline.autoRefreshHint')}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {linkAmount != null && Number(linkAmount) > 0 ? (
            <span className="text-base font-semibold tabular-nums">
              {formatMoney(String(linkAmount))}
            </span>
          ) : null}
          <HintTooltip label={t('payment.clickOnline.refreshStatus')}>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-muted-foreground"
              disabled={refreshing}
              onClick={refreshStatus}
              aria-label={t('payment.clickOnline.refreshStatus')}
            >
              <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} />
            </Button>
          </HintTooltip>
        </div>
      </div>

      <div className="flex flex-col items-center gap-2">
        {!compact ? (
          provider === 'payme' ? (
            <PaymeLogo className="h-8" />
          ) : isRahmatLink(url) ? (
            <span className="flex items-center gap-2 text-lg font-semibold">
              <img src={RAHMAT_ICON} alt="" className="size-8 rounded-lg" draggable={false} />
              Rahmat
            </span>
          ) : (
            <ClickLogo className="h-8" />
          )
        ) : null}
        <div className="rounded-xl border border-border/60 bg-white p-3">
          <QRCodeSVG
            value={url}
            size={compact ? 168 : 188}
            level="M"
            marginSize={1}
          />
        </div>
        {/* «Payme bilan bo'ladimi?» — xodim javobni shu oynaning o'zida ko'rsatadi. */}
        {isRahmatLink(url) ? (
          <div className="mt-1 flex flex-wrap justify-center gap-1.5">
            {RAHMAT_PAY_BRANDS.map((b) => (
              <img key={b.id} src={b.src} alt={b.name} className="size-7 rounded-[7px]" draggable={false} />
            ))}
          </div>
        ) : null}
        <p className="max-w-[18rem] text-center text-xs text-muted-foreground">
          {t(isRahmatLink(url) ? 'payment.clickOnline.rahmatAccepts' : 'payment.clickOnline.showQrHint')}
        </p>
      </div>

      <div className="space-y-2">
        {primary}
        <div className="flex gap-2">
          {botAvailable && smsLink ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={secondaryBtn}
              asChild
            >
              <a href={smsLink}>
                <MessageSquare />
                {t('payment.clickOnline.shareSms')}
              </a>
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={secondaryBtn}
            onClick={() => void copy()}
          >
            <Copy />
            {t('payment.clickOnline.copyShort')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={secondaryBtn}
            onClick={() => void share()}
          >
            <Share2 />
            {t('payment.clickOnline.shareShort')}
          </Button>
        </div>
        {shareFallback ? (
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={secondaryBtn}
              asChild
            >
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(url)}`}
                target="_blank"
                rel="noreferrer"
              >
                <Send />
                {t('payment.clickOnline.shareTelegram')}
              </a>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={secondaryBtn}
              asChild
            >
              <a href={`sms:?&body=${encodeURIComponent(url)}`}>
                <MessageSquare />
                {t('payment.clickOnline.shareSms')}
              </a>
            </Button>
          </div>
        ) : null}
      </div>

      {canManage || showOpen ? (
        <div className="flex flex-wrap items-center justify-center gap-x-1 border-t border-border/60 pt-3">
          {canManage ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-muted-foreground [&_svg]:size-3.5"
              disabled={busy}
              onClick={openEdit}
            >
              <Pencil />
              {t('payment.clickOnline.changeAmount')}
            </Button>
          ) : null}
          {showOpen ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-muted-foreground [&_svg]:size-3.5"
              asChild
            >
              <a
                href={withClickReturnUrl(url, window.location.href)}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink />
                {t('payment.clickOnline.openLink')}
              </a>
            </Button>
          ) : null}
          {canManage ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-destructive hover:bg-destructive/10 hover:text-destructive [&_svg]:size-3.5"
              disabled={busy}
              onClick={() => setConfirmCancel(true)}
            >
              <X />
              {t('payment.clickOnline.cancelShort')}
            </Button>
          ) : null}
        </div>
      ) : null}

      {!compact ? (
        <p className="text-center text-xs text-muted-foreground">
          {t('payment.clickOnline.afterCreate')}
        </p>
      ) : null}

      <ConfirmDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        title={t('payment.clickOnline.changeAmount')}
        description={t('payment.clickOnline.changeAmountDesc')}
        confirmLabel={
          busy
            ? t('common.actions.saving')
            : t('payment.clickOnline.recreateLink')
        }
        confirmVariant="default"
        isLoading={busy}
        onConfirm={() => void applyNewAmount()}
      >
        <div className="space-y-1.5">
          <label className="text-sm font-medium">
            {t('common.fields.paymentAmount')}
          </label>
          <MoneyInput
            value={newAmount}
            onChange={setNewAmount}
            disabled={busy}
            placeholder={t('common.fields.paymentAmount')}
            className="w-full"
            autoFocus
          />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title={
          asAdvance
            ? t('tasks.driver.cancelOnlineAdvanceTitle')
            : t('tasks.driver.cancelOnlinePaymentTitle')
        }
        description={t('tasks.driver.cancelOnlineAdvanceDesc')}
        confirmLabel={t('tasks.driver.cancelOnlineAdvance')}
        confirmVariant="destructive"
        isLoading={cancel.isPending}
        onConfirm={() => void doCancel()}
      />
    </div>
  );
}

/** Rahmat havolasi — bizning manzilimiz (`RahmatPayController`), Click'niki emas. */
function isRahmatLink(url: string): boolean {
  return url.includes('/rahmat/pay/');
}

type TriggerProps = {
  paymentUrl: string;
  amount?: string | number | null;
  /** InfoRow o‘rniga — yig‘ilgan qator. */
  label?: string;
  className?: string;
  /** Hozircha faqat Click; Payme kelganda brend almashtiriladi. */
  provider?: OnlineProvider;
  paymentId?: string;
  orderId?: string;
  asAdvance?: boolean;
  customerPhone?: string | null;
};

/**
 * Kartada oddiy InfoRow ko‘rinishi — amber «o‘rama» yo‘q.
 * Summa alohida qator; «QR ko‘rsatish» yozuvi YO‘Q — butun qator bosiladi.
 */
export function PendingClickPayTrigger({
  paymentUrl,
  amount,
  label,
  className,
  provider = 'click',
  paymentId,
  orderId,
  asAdvance = true,
  customerPhone,
}: TriggerProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const title =
    label ??
    (provider === 'payme'
      ? t('tasks.driver.onlineAdvancePendingPayme')
      : asAdvance
        ? t('tasks.driver.onlineAdvancePending')
        : t('tasks.driver.onlinePaymentPending'));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/40',
          className,
        )}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/15">
          {isRahmatLink(paymentUrl) ? (
            <img src={RAHMAT_ICON} alt="" className="size-5 rounded-[5px]" draggable={false} />
          ) : (
            <img
              src={
                provider === 'payme'
                  ? '/payment-brands/payme.svg'
                  : '/payment-brands/click-icon.svg'
              }
              alt=""
              className="size-4 object-contain"
              draggable={false}
            />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs leading-snug text-muted-foreground">
            {title}
          </span>
          {amount != null && Number(amount) > 0 ? (
            <span className="mt-0.5 block truncate text-sm font-medium tabular-nums leading-snug">
              {formatMoney(String(amount))}
            </span>
          ) : null}
        </span>
        <span className="flex shrink-0 items-center self-center">
          {provider === 'payme' ? (
            <PaymeLogo className="h-5" />
          ) : isRahmatLink(paymentUrl) ? (
            <span className="text-sm font-semibold">Rahmat</span>
          ) : (
            <ClickLogo className="h-5" />
          )}
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <ClickPayLinkBlock
              paymentUrl={paymentUrl}
              amount={amount}
              provider={provider}
              paymentId={paymentId}
              orderId={orderId}
              asAdvance={asAdvance}
              customerPhone={customerPhone}
              compact
              onLinkSettled={(next) => {
                if (!next) setOpen(false);
              }}
            />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  );
}
