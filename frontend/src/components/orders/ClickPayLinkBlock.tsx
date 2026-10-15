import { useEffect, useState } from 'react';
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
import { ConfirmDialog, InfoCallout } from '@/components/common';
import {
  ClickLogo,
  PaymeLogo,
} from '@/components/subscription/payment-method-logos';
import { useQueryClient } from '@tanstack/react-query';
import { useCancelAdvance } from '@/modules/payments';
import {
  buildSmsPayLink,
  useClickBotShare,
  useOrderClickCheckout,
  useSendClickToBot,
  withClickReturnUrl,
} from '@/modules/company-click';
import { useCompanyBranding } from '@/modules/companies/hooks/useCompanyBranding';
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
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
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
  const { data: branding } = useCompanyBranding();
  const cancel = useCancelAdvance();
  const checkout = useOrderClickCheckout();
  const linkTtlMinutes = Number(branding?.timingRules?.click_link_minutes ?? 60);
  const ttlHint =
    linkTtlMinutes > 0
      ? t('payment.clickOnline.validForMinutes', { minutes: linkTtlMinutes })
      : null;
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
  const actionBtn =
    'h-9 w-full text-xs sm:text-sm [&_svg]:size-3.5 whitespace-normal leading-snug';
  const manageStack = 'flex flex-col gap-2';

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

  return (
    <div className={cn('space-y-3', className)}>
      <div className="rounded-lg border border-amber-200/80 bg-amber-50 px-3 py-2 text-center text-sm text-amber-950 dark:border-amber-800/40 dark:bg-amber-950/30 dark:text-amber-100">
        <p className="font-medium">
          {t('payment.clickOnline.waitingConfirm')}
        </p>
        {linkAmount != null && Number(linkAmount) > 0 ? (
          <p className="mt-0.5 text-base font-semibold tabular-nums">
            {formatMoney(String(linkAmount))}
          </p>
        ) : null}
        {ttlHint ? (
          <p className="mt-1 text-xs text-amber-900/70 dark:text-amber-200/70">
            {ttlHint}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col items-center gap-3">
        {!compact ? (
          <div className="flex justify-center">
            {provider === 'payme' ? (
              <PaymeLogo className="h-8" />
            ) : (
              <ClickLogo className="h-8" />
            )}
          </div>
        ) : null}
        <div className="rounded-xl bg-white p-3 shadow-sm">
          <QRCodeSVG
            value={url}
            size={compact ? 148 : 180}
            level="M"
            marginSize={1}
          />
        </div>
        <p className="max-w-[16rem] text-center text-xs text-muted-foreground">
          {t('payment.clickOnline.showQrHint')}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className={actionBtn}
          onClick={() => void copy()}
        >
          <Copy className="size-3.5" />
          {t('payment.clickOnline.copyLink')}
        </Button>
        {botShare.data?.available && activePaymentId ? (
          <Button
            type="button"
            variant="default"
            size="sm"
            className={actionBtn}
            disabled={sendToBot.isPending}
            onClick={() => sendToBot.mutate(activePaymentId)}
          >
            <Send className="size-3.5" />
            {t('payment.clickOnline.sendToBot')}
          </Button>
        ) : null}
        {smsLink ? (
          <Button
            type="button"
            variant="default"
            size="sm"
            className={actionBtn}
            asChild
          >
            <a href={smsLink}>
              <MessageSquare className="size-3.5" />
              {t('payment.clickOnline.smsToCustomer', {
                phone: customerPhone ?? "",
              })}
            </a>
          </Button>
        ) : null}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className={actionBtn}
          onClick={() => void share()}
        >
          <Share2 className="size-3.5" />
          {t('payment.clickOnline.shareLink')}
        </Button>
        {shareFallback ? (
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={actionBtn}
              asChild
            >
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(url)}`}
                target="_blank"
                rel="noreferrer"
              >
                <Send className="size-3.5" />
                {t('payment.clickOnline.shareTelegram')}
              </a>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={actionBtn}
              asChild
            >
              <a href={`sms:?&body=${encodeURIComponent(url)}`}>
                <MessageSquare className="size-3.5" />
                {t('payment.clickOnline.shareSms')}
              </a>
            </Button>
          </div>
        ) : null}
        {isTouchDevice() ? (
          <InfoCallout tone="warning">
            {t('payment.clickOnline.ownAppWarning')}
          </InfoCallout>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={actionBtn}
          asChild
        >
          <a
            href={withClickReturnUrl(url, window.location.href)}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink className="size-3.5" />
            {t('payment.clickOnline.openLink')}
          </a>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn(actionBtn, 'text-muted-foreground')}
          disabled={refreshing}
          onClick={refreshStatus}
        >
          <RefreshCw
            className={cn('size-3.5', refreshing && 'animate-spin')}
          />
          {t('payment.clickOnline.refreshStatus')}
        </Button>
      </div>

      {canManage ? (
        <div className={cn(manageStack, 'border-t border-border/60 pt-3')}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={actionBtn}
            disabled={busy}
            onClick={openEdit}
          >
            <Pencil className="size-3.5" />
            {t('payment.clickOnline.changeAmount')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            className={actionBtn}
            disabled={busy}
            onClick={() => setConfirmCancel(true)}
          >
            <X className="size-3.5" />
            {t('tasks.driver.cancelOnlineAdvance')}
          </Button>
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
