import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { customerAppApi } from '@/modules/customer-app';
import { CodeSheet } from './code-login';
import { ChevronRight, Package, PartyPopper, Phone, Send, UserRound, X, type LucideIcon } from 'lucide-react';
import { useApp, useBackButton } from './shared';
import { Card, Hero, IconBadge, PrimaryButton } from './ui';

/**
 * Mehmon (raqamini ulashmagan) — shaxsiy bo'lim o'rnida bitta karta: nega
 * kirish kerak va BITTA tugma «Telegram raqami bilan kirish». Kirish va
 * ro'yxatdan o'tish bitta: raqam bazada bo'lsa eski kartaga ulanadi, bo'lmasa
 * hisob ochiladi (server hal qiladi). Parol va kod yo'q. Telegram'da
 * qo'shimcha «Boshqa raqam bilan kirish» (SMS kod, korxona SMS'i yoqilgan
 * bo'lsa): buyurtma Telegram raqamidan boshqa raqam bilan berilgan bo'lishi
 * mumkin — kod tasdiqlansa shu Telegram o'sha kartaga ulanadi.
 */
export function SignInCard({
  icon = UserRound,
  title,
  text,
}: {
  icon?: LucideIcon;
  title: string;
  text: string;
}) {
  const { t, signIn, signInState, canSignIn, web, webApp, locale, askConsent } = useApp();
  const waiting = signInState === 'waiting';
  // Telegram ichida BOSHQA raqam bilan (SMS kod) — buyurtma Telegram'dagidan
  // boshqa raqam bilan berilgan bo'lishi mumkin. Kalit `catalogKey` bilan bir
  // (`info.tsx` ni import qilish aylana bog'lanish berardi).
  const { data: catalog } = useQuery({
    queryKey: ['customer-app', 'catalog', locale],
    queryFn: () => customerAppApi.catalog(locale),
    staleTime: 5 * 60_000,
    enabled: !web,
  });
  const otherNumber = !web && catalog?.smsLogin === true;
  const [otherOpen, setOtherOpen] = useState(false);
  // Brauzer: SMS kod va/yoki Telegram orqali kirish (ikkalasida ham yangi
  // odam ro'yxatdan o'tadi); hech biri yo'q bo'lsa — botga yo'l.
  const webOff = !!web && !web.loginEnabled;
  const webBoth = !!web?.sms && !!web?.telegram;
  const webTgOnly = !!web?.telegram && !web?.sms;
  const note =
    signInState === 'declined'
      ? otherNumber
        ? t('customerApp.signIn.declinedOther')
        : t('customerApp.signIn.declined')
      : signInState === 'slow'
        ? t('customerApp.signIn.slow')
        : null;
  return (
    <Card className="p-5 text-center">
      <span className="mx-auto block w-fit">
        <IconBadge icon={icon} tone="brand" size={56} />
      </span>
      <p className="mt-3 text-[18px] font-extrabold leading-snug">{title}</p>
      <p className="mx-auto mt-1 max-w-[300px] text-[14px] leading-snug text-(--muted)">{text}</p>
      {note ? <p className="mt-3 text-[13.5px] font-semibold">{note}</p> : null}
      <PrimaryButton
        className="mt-4 h-12"
        busy={waiting}
        disabled={waiting}
        onClick={() => (webOff ? webApp.close() : void signIn?.())}
      >
        {web && !webTgOnly ? <Phone className="size-5" /> : <Send className="size-5" />}
        {waiting
          ? t('customerApp.signIn.waiting')
          : webOff
            ? t('customerApp.code.openBot')
            : webBoth
              ? t('customerApp.code.buttonBoth')
              : webTgOnly
                ? t('customerApp.code.tgButton')
                : web
                  ? t('customerApp.code.button')
                  : t('customerApp.signIn.button')}
      </PrimaryButton>
      <p className="mt-2 text-[12px] text-(--muted)">
        {webOff
          ? t('customerApp.code.offNote')
          : webBoth
            ? t('customerApp.code.noteBoth')
            : webTgOnly
              ? t('customerApp.code.noteTg')
              : web
                ? t('customerApp.code.noteSms')
                : canSignIn === false
                  ? t('customerApp.signIn.oldTelegram')
                  : t('customerApp.signIn.noPassword')}
      </p>
      {otherNumber ? (
        <button
          type="button"
          onClick={() =>
            // Boshqa raqam bilan kirish ham — avval rozilik (`consent.tsx`).
            void (askConsent ? askConsent() : Promise.resolve(true)).then((ok) => ok && setOtherOpen(true))
          }
          className="ca-press mt-3 inline-flex items-center gap-1.5 text-[14px] font-bold text-(--accent)"
        >
          <Phone className="size-4" />
          {t('customerApp.signIn.otherNumber')}
        </button>
      ) : null}
      {otherOpen ? (
        <CodeSheet
          title={t('customerApp.signIn.otherTitle')}
          text={t('customerApp.signIn.otherText')}
          codeText={(phone) => t('customerApp.code.loginSentNew', { phone })}
          requestCode={(phone) => customerAppApi.requestTelegramLinkCode(phone)}
          verify={(phone, code) => customerAppApi.verifyTelegramLink(phone, code)}
          // Telegram shu kartaga ulandi — Kabinet oddiy Telegram sessiyasini oladi.
          onDone={() => window.location.reload()}
          onClose={() => setOtherOpen(false)}
          contactHint
        />
      ) : null}
    </Card>
  );
}

/** Ichki shaxsiy ekran (buyurtma, xabarlar, to'lovlar…) — mehmonga. */
export function GuestScreen({
  title,
  cardTitle,
  cardText,
  icon,
  tab = false,
}: {
  title: string;
  cardTitle: string;
  cardText: string;
  icon?: LucideIcon;
  /** Pastki menyu bo'limi — Telegram «Orqaga» tugmasisiz. */
  tab?: boolean;
}) {
  const { go } = useApp();
  const back = useCallback(() => go(), [go]);
  useBackButton(back, !tab);
  return (
    <div className="pb-16">
      <Hero className="pb-16">
        <h1 className="text-[28px] font-extrabold tracking-tight">{title}</h1>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg px-4">
        <SignInCard icon={icon} title={cardTitle} text={cardText} />
      </div>
    </div>
  );
}

/** Bosh sahifa tepasidagi ixcham qator — majburiy emas, ochiq qismlar ostida qoladi. */
export function SignInStrip() {
  const { t, signIn, signInState, web } = useApp();
  const waiting = signInState === 'waiting';
  // Brauzerda SMS kirish o'chiq bo'lsa — qator yo'q (kirib bo'lmaydi).
  if (web && !web.loginEnabled) return null;
  return (
    <button
      type="button"
      disabled={waiting}
      onClick={() => void signIn?.()}
      className="ca-press flex w-full items-center gap-3 rounded-[16px] bg-(--card) p-3.5 text-left shadow-(--shadow)"
    >
      <IconBadge icon={Package} tone="brand" size={40} />
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-bold leading-snug">{t('customerApp.signIn.stripTitle')}</span>
        <span className="block text-[12.5px] leading-snug text-(--muted)">
          {waiting ? t('customerApp.signIn.waiting') : t('customerApp.signIn.stripText')}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-0.5 text-[13.5px] font-bold text-(--accent)">
        {t('customerApp.signIn.short')}
        <ChevronRight className="size-4" />
      </span>
    </button>
  );
}

/** Hozirgina kirdi — eski buyurtmalari topildimi yoki hisob ochildimi. */
export function WelcomeCard({ name, orders }: { name: string; orders: number }) {
  const { t, welcome, clearWelcome, go } = useApp();
  if (!welcome) return null;
  const found = welcome === 'found';
  return (
    <Card className="relative p-4">
      <button
        type="button"
        aria-label={t('customerApp.signIn.close')}
        onClick={() => clearWelcome?.()}
        className="ca-press absolute right-2 top-2 flex size-8 items-center justify-center rounded-full text-(--muted)"
      >
        <X className="size-4" />
      </button>
      <div className="flex items-start gap-3 pr-6">
        <IconBadge icon={PartyPopper} tone="green" size={44} />
        <div className="min-w-0 pt-0.5">
          <p className="text-[16px] font-extrabold leading-snug">
            {found
              ? name
                ? t('customerApp.signIn.welcomeBack', { name })
                : t('customerApp.signIn.welcomeBackNoName')
              : t('customerApp.signIn.created')}
          </p>
          <p className="mt-0.5 text-[13.5px] leading-snug text-(--muted)">
            {found
              ? orders > 0
                ? t('customerApp.signIn.foundOrders', { count: orders })
                : t('customerApp.signIn.foundNoOrders')
              : t('customerApp.signIn.createdText')}
          </p>
        </div>
      </div>
      {!found ? (
        <PrimaryButton
          variant="soft"
          className="mt-3 h-11"
          onClick={() => {
            clearWelcome?.();
            go('me?edit=1');
          }}
        >
          {t('customerApp.signIn.checkName')}
        </PrimaryButton>
      ) : null}
    </Card>
  );
}
