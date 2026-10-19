import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { RefreshCw } from 'lucide-react-native';
import QRCode from 'react-native-qrcode-svg';
import { useQueryClient } from '@tanstack/react-query';
import { useCancelAdvance } from '@/modules/payments';
import {
  clickLinkLabelKey,
  type OnlineClickLinkLike,
} from '@/modules/payments/utils/click-link-state';
import {
  buildSmsPayLink,
  useClickBotShare,
  useOrderClickCheckout,
  useSendClickToBot,
} from '@/modules/company-click';
import {
  Button,
  ConfirmSheet,
  IconButton,
  NumberField,
  Sheet,
  Text,
  appToast,
} from '~/components/ui';
import { ClickBrandBadge } from '~/components/subscription/PaymentBrandBadges';
import {
  ClickPayWebView,
  isClickWebViewAvailable,
} from '~/features/payments/ClickPayWebView';
import { useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';

type Props = {
  orderId: string;
  paymentId: string;
  paymentUrl: string;
  amount?: string | number | null;
  asAdvance?: boolean;
  /** Havola holati — sarlavha shunga qarab (`clickLinkLabelKey`). */
  link?: OnlineClickLinkLike | null;
  /** Mijoz raqami — SMS havola to'g'ridan-to'g'ri unga. */
  customerPhone?: string | null;
};

/**
 * Kartadagi qator + QR sheet: nusxa, ochish, summa o‘zgartirish, bekor.
 */
export function PendingClickPayRow(props: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        className="mt-3 flex-row items-center gap-3 rounded-xl px-1 py-2 active:bg-muted/50"
      >
        <View className="size-8 items-center justify-center overflow-hidden rounded-lg bg-sky-500/15">
          <Image
            source={require('../../../assets/payment-brands/click.png')}
            style={{ width: 22, height: 14 }}
            resizeMode="contain"
          />
        </View>
        <View className="min-w-0 flex-1">
          <Text
            variant="caption"
            className="text-muted-foreground"
            numberOfLines={1}
          >
            {t(clickLinkLabelKey(props.link, props.asAdvance !== false))}
          </Text>
          {props.amount != null && Number(props.amount) > 0 ? (
            <Text
              className="text-sm font-medium tabular-nums"
              numberOfLines={1}
            >
              {formatMoney(props.amount)}
            </Text>
          ) : null}
        </View>
        <ClickBrandBadge compact />
      </Pressable>

      <PendingClickPaySheet
        {...props}
        visible={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

export function PendingClickPaySheet({
  orderId,
  paymentId,
  paymentUrl,
  amount,
  asAdvance = true,
  customerPhone,
  link,
  visible,
  onClose,
  onCancelled,
}: Props & {
  visible: boolean;
  onClose: () => void;
  /** Havola bekor qilinganda (yangi yaratish uchun forma ochilsin). */
  onCancelled?: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const cancel = useCancelAdvance();
  const checkout = useOrderClickCheckout();

  const [url, setUrl] = useState(paymentUrl);
  const [linkAmount, setLinkAmount] = useState(amount);
  const [activePaymentId, setActivePaymentId] = useState(paymentId);
  // Mijoz korxona botiga ulangan bo'lsa — havolani o'sha yerga yuborish.
  const botShare = useClickBotShare(activePaymentId);
  const sendToBot = useSendClickToBot();
  const [editOpen, setEditOpen] = useState(false);
  const [newAmount, setNewAmount] = useState(
    amount != null ? String(Math.round(Number(amount))) : '',
  );
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [recreating, setRecreating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [payInApp, setPayInApp] = useState(false);
  // Holat faqat serverdagi O'SHA havolaga tegishli (web `OrderClickPayPanel`).
  const linkStatus =
    activePaymentId === paymentId && (link?.inProgress || link?.byCustomer)
      ? t(clickLinkLabelKey(link, asAdvance))
      : null;

  useEffect(() => {
    if (!visible) return;
    setUrl(paymentUrl);
    setLinkAmount(amount);
    setActivePaymentId(paymentId);
    setNewAmount(amount != null ? String(Math.round(Number(amount))) : '');
    setEditOpen(false);
    setConfirmCancel(false);
    setRefreshing(false);
  }, [visible, paymentUrl, amount, paymentId]);

  // Webhook kechiksa sheet ochiq turganda kartani yangilab turamiz.
  useEffect(() => {
    if (!visible) return;
    const id = setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    }, 5_000);
    return () => clearInterval(id);
  }, [visible, queryClient]);

  const busy = cancel.isPending || checkout.isPending || recreating;
  const botAvailable = Boolean(botShare.data?.available && activePaymentId);

  const smsLink = buildSmsPayLink(customerPhone, url);

  const closePayInApp = () => {
    setPayInApp(false);
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
  };

  const openEdit = () => {
    setNewAmount(
      linkAmount != null ? String(Math.round(Number(linkAmount))) : '',
    );
    setEditOpen(true);
  };

  const applyNewAmount = async () => {
    const n = toNumberValue(newAmount) ?? 0;
    if (!(n > 0)) {
      appToast.error(t('payment.clickOnline.amountRequired'));
      return;
    }
    setRecreating(true);
    try {
      const res = await checkout.mutateAsync({
        orderId,
        amount: n,
        asAdvance,
      });
      setUrl(res.paymentUrl);
      setLinkAmount(res.amount);
      setActivePaymentId(res.paymentId);
      setNewAmount(String(Math.round(Number(res.amount))));
      setEditOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      appToast.success('payment.clickOnline.created');
    } catch (err) {
      appToast.fromError(err);
    } finally {
      setRecreating(false);
    }
  };

  return (
    <>
      <Sheet
        visible={visible}
        onClose={onClose}
        title={
          asAdvance
            ? t('tasks.driver.onlineAdvancePending')
            : t('tasks.driver.onlinePaymentPending')
        }
        subtitle={t('payment.clickOnline.showQrHint')}
        scrollable
      >
        {/* Web `ClickPayLinkBlock` bilan bir xil ierarxiya: holat → QR →
          BITTA asosiy yuborish → ikkinchi darajali qator → kichik boshqaruv.
          Ilgari yetti tugma ustma-ust, eng baqirog'i — to'liq qizil
          «Bekor qilish» edi. */}
        <View className="flex-row items-center justify-between gap-3 rounded-xl bg-muted/50 px-3.5 py-3">
          <View className="min-w-0 flex-1">
            <Text className="text-sm font-medium">
              {linkStatus ?? t('payment.clickOnline.awaitingCustomer')}
            </Text>
            <Text variant="caption" className="mt-0.5 text-muted-foreground">
              {t('payment.clickOnline.autoRefreshHint')}
            </Text>
          </View>
          {linkAmount != null && Number(linkAmount) > 0 ? (
            <Text className="text-base font-semibold tabular-nums">
              {formatMoney(linkAmount)}
            </Text>
          ) : null}
          <IconButton
            icon={RefreshCw}
            size={36}
            accessibilityLabel={t('payment.clickOnline.refreshStatus')}
            disabled={refreshing}
            onPress={() => {
              if (refreshing) return;
              setRefreshing(true);
              void queryClient.invalidateQueries({ queryKey: ['orders'] });
              setTimeout(() => setRefreshing(false), 900);
            }}
          />
        </View>

        <View className="mt-4 items-center gap-2">
          <ClickBrandBadge />
          <View className="rounded-xl border border-border/60 bg-white p-3">
            <QRCode value={url} size={200} />
          </View>
        </View>

        <View className="mt-4 gap-2">
          {botAvailable ? (
            <Button
              label={t('payment.clickOnline.sendToBot')}
              fullWidth
              disabled={sendToBot.isPending}
              onPress={() =>
                activePaymentId && sendToBot.mutate(activePaymentId)
              }
            />
          ) : smsLink ? (
            <Button
              label={t('payment.clickOnline.smsToCustomer', {
                phone: customerPhone ?? '',
              })}
              fullWidth
              onPress={() => void Linking.openURL(smsLink)}
            />
          ) : null}
          <View className="flex-row gap-2">
            {botAvailable && smsLink ? (
              <View className="flex-1">
                <Button
                  label={t('payment.clickOnline.shareSms')}
                  variant="outline"
                  size="sm"
                  fullWidth
                  onPress={() => void Linking.openURL(smsLink)}
                />
              </View>
            ) : null}
            <View className="flex-1">
              <Button
                label={t('payment.clickOnline.copyShort')}
                variant="outline"
                size="sm"
                fullWidth
                onPress={async () => {
                  await Clipboard.setStringAsync(url);
                  appToast.success('payment.clickOnline.linkCopied');
                }}
              />
            </View>
            <View className="flex-1">
              <Button
                label={t('payment.clickOnline.shareShort')}
                variant="outline"
                size="sm"
                fullWidth
                onPress={() => void Share.share({ message: url })}
              />
            </View>
          </View>
          {/* `Linking.openURL` EMAS — telefonda Click bo'lsa havola haydovchining
            o'z akkauntida ochilardi (ClickPayWebView izohi). */}
          {isClickWebViewAvailable ? (
            <Button
              label={t('mobile.clickPay.payHere')}
              variant="ghost"
              size="sm"
              fullWidth
              onPress={() => setPayInApp(true)}
            />
          ) : null}
          {/* Varaq ICHIDA — iOS yonma-yon ikkinchi Modal'ni ko'rsatmaydi. */}
          <ClickPayWebView
            url={url}
            visible={payInApp}
            onClose={closePayInApp}
          />
        </View>

        <View className="mt-3 flex-row items-center justify-center gap-2 border-t border-border/60 pt-2">
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={openEdit}
            className="min-h-11 justify-center px-3"
          >
            <Text className="text-sm text-muted-foreground">
              {t('payment.clickOnline.changeAmount')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => setConfirmCancel(true)}
            className="min-h-11 justify-center px-3"
          >
            <Text className="text-sm" tone="destructive">
              {t('payment.clickOnline.cancelShort')}
            </Text>
          </Pressable>
        </View>

        <Text
          variant="caption"
          className="mt-4 text-center text-muted-foreground"
        >
          {t('payment.clickOnline.afterCreate')}
        </Text>
      </Sheet>

      <Sheet
        visible={editOpen}
        onClose={() => {
          if (!busy) setEditOpen(false);
        }}
        title={t('payment.clickOnline.changeAmount')}
        subtitle={t('payment.clickOnline.changeAmountDesc')}
      >
        <NumberField
          label={t('common.fields.paymentAmount')}
          value={newAmount}
          onChangeValue={setNewAmount}
          editable={!busy}
        />
        <Button
          label={t('payment.clickOnline.recreateLink')}
          size="lg"
          fullWidth
          loading={busy}
          disabled={busy}
          onPress={() => void applyNewAmount()}
        />
        <Button
          label={t('common.actions.cancel')}
          variant="ghost"
          size="sm"
          fullWidth
          disabled={busy}
          onPress={() => setEditOpen(false)}
        />
      </Sheet>

      <ConfirmSheet
        visible={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title={
          asAdvance
            ? t('tasks.driver.cancelOnlineAdvanceTitle')
            : t('tasks.driver.cancelOnlinePaymentTitle')
        }
        description={t('tasks.driver.cancelOnlineAdvanceDesc')}
        confirmLabel={t('tasks.driver.cancelOnlineAdvance')}
        destructive
        loading={cancel.isPending}
        onConfirm={async () => {
          await cancel.mutateAsync(activePaymentId);
          setConfirmCancel(false);
          onCancelled?.();
          onClose();
        }}
      />
    </>
  );
}
