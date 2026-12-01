import { useSearchParams } from 'react-router-dom';
import { GuestScreen, SignInCard } from './sign-in';
import { isAxiosError } from 'axios';
import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Clock,
  Globe,
  History,
  Images,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  ReceiptText,
  Wallet,
  HandCoins,
  LogOut,
  Megaphone,
  Phone,
  Users,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import { CodeSheet } from './code-login';
import { cn } from '@/lib/utils';
import { formatPhoneDisplay } from '@/lib/phone';
import { customerAppApi, type CustomerAppLocale, type CustomerAppOverview, type CustomerAppSavedAddress } from '@/modules/customer-app';
import { ADDRESS_ICON, AddressEditor, addressTitle, addressesKey } from './address-editor';
import { useCatalog } from './info';
import { overviewKey } from './orders';
import { LIVE_REFRESH, Retry, backToChat, confirmAsk, dayLabel, haptic, money, useApp, useBackButton } from './shared';
import { CardsGroup, FollowersGroup } from './family';
import { BottomSheet, Card, Chip, Divider, EmptyCard, Hero, IconBadge, PrimaryButton, Reveal, Row, ScreenSkeleton, ToggleSwitch } from './ui';

/**
 * «Men» — mijozning hamma bo'limi bir joyda: buyurtmalar tarixi, baholar,
 * to'lovlar, manzillar, til, korxona (ishlar, aloqa, savol berish). Mijoz
 * rasmi ATAYLAB yo'q — ismi va raqami yetarli (kelishilgan).
 */
function MeTabInner() {
  const { t, locale, go, webApp, setLocale, family, web } = useApp();
  const qc = useQueryClient();
  const [followOpen, setFollowOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const { data, isError, refetch } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
    ...LIVE_REFRESH,
  });
  const { data: catalog } = useCatalog();
  const { data: savedAddresses } = useQuery({ queryKey: addressesKey, queryFn: () => customerAppApi.addresses() });
  const addressSummary = savedAddresses?.length
    ? savedAddresses.length === 1
      ? `${addressTitle(t, savedAddresses[0])} · ${savedAddresses[0].address}`
      : savedAddresses.map((a) => addressTitle(t, a)).join(' · ')
    : (data?.addresses?.[0]?.address ?? null);
  const { data: payments } = useQuery({
    queryKey: ['customer-app', 'payments'],
    queryFn: () => customerAppApi.payments(),
  });
  const [switching, setSwitching] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  // «Ismingizni tekshiring» (kirgandan keyingi karta) — `?edit=1`.
  const [params] = useSearchParams();
  const [profileOpen, setProfileOpen] = useState(params.get('edit') === '1');
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  const toRate = data.orders.filter((o) => o.canRate).length;
  const closed = data.orders.filter((o) => o.closed).length;
  const last = payments?.[0];
  const since = data.customer.since ? new Date(data.customer.since).getFullYear() : null;
  // Telegram'dan kelgan ism ba'zan bitta harf («A») — unda sarlavha raqam.
  const phoneText = data.customer.phone ? formatPhoneDisplay(data.customer.phone) : '';
  const name = data.customer.fullName.trim();
  const title = name.length >= 2 || !phoneText ? name : phoneText;
  const openBot = () => backToChat(webApp);
  const switchLocale = async (next: CustomerAppLocale) => {
    setLangOpen(false);
    if (next === locale) return;
    setSwitching(true);
    try {
      await customerAppApi.setLocale(next);
      haptic(webApp, 'success');
      setLocale(next);
    } finally {
      setSwitching(false);
    }
  };

  // Pul kartasi bo'lmasa sarlavha ostida kontent yashil fonga chiqmasin.
  const moneyShown =
    data.account.debt > 0 || data.account.openDue > 0 || data.customer.isNew;
  return (
    <div className="pb-32">
      <Hero className={moneyShown ? 'pb-20' : 'pb-12'}>
        {/* «… mijozi · 2026-yildan» faqat haqiqatan buyurtma bergan odamga:
            yangi odam botga ulangani bilan mijoz bo'lib qolmaydi. */}
        <p className="text-[13px] font-medium text-white/80">
          {since && !data.customer.isNew
            ? t('customerApp.me.since', { company: data.company.name, year: since })
            : data.company.name}
        </p>
        <div className="mt-1 flex items-center gap-3">
          <h1 className="min-w-0 flex-1 truncate text-[26px] font-extrabold tracking-tight text-white">{title}</h1>
          {/* Oila a'zosining kartasi — ismini va raqamini faqat egasi o'zgartiradi. */}
          {family ? null : (
          <button
            type="button"
            onClick={() => {
              haptic(webApp, 'tap');
              setProfileOpen(true);
            }}
            className="ca-press flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white/18 px-3.5 text-[13.5px] font-bold text-white"
          >
            <Pencil className="size-4" />
            {t('customerApp.profile.edit')}
          </button>
          )}
        </div>
        {data.customer.phone && title !== phoneText ? (
          <p className="mt-0.5 text-[14px] text-white/85">{phoneText}</p>
        ) : null}
      </Hero>
      <div className={cn('relative z-10 mx-auto max-w-lg space-y-5 px-4', moneyShown ? '-mt-12' : 'mt-1')}>
        {moneyShown ? (
          <Reveal>
            <MoneySummary data={data} />
          </Reveal>
        ) : null}

        <CardsGroup data={data} />
        <FollowersGroup data={data} />

        {/* Baholash alohida bo'lim EMAS — baholanmagan buyurtma «Buyurtmalar» da
            o'z tugmasi bilan turadi (foydalanuvchi: «nega alohida?»). */}
        <Group title={t('customerApp.me.groupOrders')}>
          <Row
            onClick={() => go('orders?tab=history')}
            before={<IconBadge icon={History} size={40} />}
            title={t('customerApp.me.history')}
            after={
              toRate ? (
                <Chip tone="warning">{t('customerApp.me.ratingsWaiting', { count: toRate })}</Chip>
              ) : closed ? (
                <span className="text-[13.5px] text-(--muted)">{closed}</span>
              ) : null
            }
            chevron
          />
          <Divider />
          <Row
            onClick={() => go('payments')}
            before={<IconBadge icon={Wallet} tone="green" size={40} />}
            title={t('customerApp.me.payments')}
            subtitle={
              last
                ? t('customerApp.me.paymentsLast', { amount: money(t, last.amount), date: dayLabel(last.at, locale) })
                : undefined
            }
            chevron
          />
        </Group>

        <Group title={t('customerApp.me.groupMine')}>
          <Row
            onClick={() => go('addresses')}
            before={<IconBadge icon={MapPin} size={40} />}
            title={t('customerApp.me.addresses')}
            // «Manzillarim» ro'yxatidan — ichkarida nima tursa, shu (ilgari kartadagi eski manzil chiqardi).
            subtitle={addressSummary ? <span className="block truncate">{addressSummary}</span> : undefined}
            chevron
          />
          {/* Asosiy raqam — Telegram raqami yoki boshqa raqam SMS kod bilan. Oila
              a'zosining kartasida yo'q: raqamni faqat egasi almashtiradi. */}
          {family ? null : (
            <>
              <Divider />
              <Row
                onClick={() => {
                  haptic(webApp, 'tap');
                  setPhoneOpen(true);
                }}
                before={<IconBadge icon={Phone} size={40} />}
                title={t('customerApp.me.phoneRow')}
                subtitle={data.customer.phone ? formatPhoneDisplay(data.customer.phone) : undefined}
                chevron
              />
            </>
          )}
          <Divider />
          <Row
            onClick={() => (switching ? null : setLangOpen(true))}
            before={<IconBadge icon={Globe} size={40} />}
            title={t('customerApp.me.language')}
            subtitle={LANGS.find((l) => l.code === locale)?.name}
            chevron
          />
          {/* Yaqinining kartasini kuzatish — kod karta EGASIGA boradi (rozilik). */}
          {family ? null : (
            <>
              <Divider />
              <Row
                onClick={() => {
                  haptic(webApp, 'tap');
                  setFollowOpen(true);
                }}
                before={<IconBadge icon={Users} size={40} />}
                title={t('customerApp.code.familyRow')}
                subtitle={t('customerApp.code.familyRowText')}
                chevron
              />
            </>
          )}
          {/* Chiqish: brauzerda — sessiya yopiladi; Telegram'da — shu Telegram
              hisobdan uziladi (aks holda keyingi ochilishda o'zi qayta kirardi). */}
          {web ? (
            <>
              <Divider />
              <Row
                onClick={async () => {
                  if (!(await confirmAsk(webApp, { title: t('customerApp.code.signOutConfirm'), confirm: t('customerApp.code.signOut') }))) return;
                  await web.signOut();
                }}
                before={<IconBadge icon={LogOut} size={40} />}
                title={t('customerApp.code.signOut')}
              />
            </>
          ) : family ? null : (
            <>
              <Divider />
              <Row
                onClick={async () => {
                  if (!(await confirmAsk(webApp, { title: t('customerApp.code.signOutConfirm'), text: t('customerApp.code.tgSignOutConfirm'), confirm: t('customerApp.code.signOut') }))) return;
                  try {
                    await customerAppApi.unlinkTelegram();
                  } catch {
                    return;
                  }
                  window.location.reload();
                }}
                before={<IconBadge icon={LogOut} size={40} />}
                title={t('customerApp.code.signOut')}
              />
            </>
          )}
        </Group>

        {/* Ruxsatlar — shaxsiy ma'lumot roziligi, aksiya SMS'i va siyosat
            (2026-12-01). Aksiya — faqat o'z kartasida va SMS yoqilgan korxonada. */}
        {data.privacy || (!family && data.customer.promoSms) ? (
          <Group title={t('customerApp.consent.groupTitle')}>
            {data.privacy ? <PrivacyRow at={data.privacy.at} /> : null}
            {family || !data.customer.promoSms ? null : (
              <>
                {data.privacy ? <Divider /> : null}
                <PromoSmsRow state={data.customer.promoSms} />
              </>
            )}
            {data.privacy ? (
              <>
                <Divider />
                <Row
                  onClick={() => go('privacy')}
                  before={<IconBadge icon={FileText} size={40} />}
                  title={t('customerApp.consent.policyShort')}
                  chevron
                />
              </>
            ) : null}
          </Group>
        ) : null}

        <Group title={data.company.name}>
          <Row
            onClick={() => go('works')}
            before={<IconBadge icon={Images} size={40} />}
            title={t('customerApp.works.title')}
            subtitle={catalog?.portfolio.length ? t('customerApp.works.count', { count: catalog.portfolio.length }) : undefined}
            chevron
          />
          <Divider />
          <Row
            onClick={() => go('contact')}
            before={<IconBadge icon={Clock} size={40} />}
            title={t('customerApp.me.contact')}
            subtitle={catalog?.contact.hours ?? undefined}
            chevron
          />
          {/* Brauzerda chat yo'q — savol korxona botiga (bot bo'lmasa qator yo'q, «Aloqa» bor). */}
          {web && !web.hasBot ? null : (
            <>
              <Divider />
              <Row
                onClick={openBot}
                before={<IconBadge icon={MessageCircle} size={40} />}
                title={t('customerApp.ask.title')}
                subtitle={web ? t('customerApp.code.askText') : t('customerApp.ask.text')}
                chevron
              />
            </>
          )}
        </Group>
      </div>
      {profileOpen && !family ? <ProfileSheet data={data} onClose={() => setProfileOpen(false)} /> : null}
      {phoneOpen && !family ? <PhoneSheet data={data} onClose={() => setPhoneOpen(false)} /> : null}
      {followOpen ? (
        <CodeSheet
          title={t('customerApp.code.familyTitle')}
          text={t('customerApp.code.familyText')}
          phoneLabel={t('customerApp.code.familyPhoneLabel')}
          codeText={(phone) => t('customerApp.code.familySent', { phone })}
          requestCode={(phone) => customerAppApi.requestFamilyCode(phone)}
          verify={(phone, code) => customerAppApi.verifyFamilyCode(phone, code)}
          onDone={() => {
            setFollowOpen(false);
            void qc.invalidateQueries({ queryKey: ['customer-app'] });
          }}
          onClose={() => setFollowOpen(false)}
        />
      ) : null}
      {langOpen ? (
        <LanguageSheet current={locale} onPick={(l) => void switchLocale(l)} onClose={() => setLangOpen(false)} />
      ) : null}
    </div>
  );
}

/** Kabinet tillari — bot bilan bitta (server matnlari shu tillarda). Har til o'z yozuvida. */
const LANGS: { code: CustomerAppLocale; name: string; hint: string; mark: string }[] = [
  { code: 'uz', name: 'O‘zbekcha', hint: 'Lotin yozuvi', mark: 'UZ' },
  { code: 'uz-new', name: 'Özbek', hint: 'Yangi alifbo', mark: 'ÖZ' },
  { code: 'uz-cyrl', name: 'Ўзбекча', hint: 'Кирилл ёзуви', mark: 'ЎЗ' },
  { code: 'ru', name: 'Русский', hint: 'Русский язык', mark: 'RU' },
  { code: 'en', name: 'English', hint: 'English language', mark: 'EN' },
];

/** Til tanlash — pastdan chiqadigan ro'yxat, tanlangani belgili. */
function LanguageSheet({
  current,
  onPick,
  onClose,
}: {
  current: string;
  onPick: (l: CustomerAppLocale) => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  return (
    <BottomSheet onClose={onClose}>
        <p className="px-1 text-[17px] font-extrabold">{t('customerApp.me.language')}</p>
        <p className="px-1 pb-2 text-[12.5px] text-(--muted)">{t('customerApp.me.languageHint')}</p>
        {LANGS.map((l, i) => (
          <div key={l.code}>
            {i > 0 ? <Divider /> : null}
            <Row
              onClick={() => onPick(l.code)}
              before={
                <span
                  className="flex size-10 items-center justify-center rounded-[12px] text-[13px] font-extrabold"
                  style={current === l.code ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : { background: 'var(--card-2)', color: 'var(--muted)' }}
                >
                  {l.mark}
                </span>
              }
              title={l.name}
              subtitle={l.hint}
              after={
                current === l.code ? (
                  <span className="flex size-6 items-center justify-center rounded-full text-white" style={{ background: 'var(--accent)' }}>
                    <Check className="size-3.5" strokeWidth={3.5} />
                  </span>
                ) : (
                  <span className="size-6 rounded-full" style={{ boxShadow: 'inset 0 0 0 2px var(--line)' }} />
                )
              }
            />
          </div>
        ))}
    </BottomSheet>
  );
}

/**
 * Aksiya va yangilik SMS'iga rozilik — mijozning o'zi yoqadi/o'chiradi.
 * Buyurtma berish rozilik emas (Eskiz shartnomasi). SMS'dan butunlay voz
 * kechgan mijozda o'chirgich yopiq: qaytarish korxona orqali.
 */
/**
 * Shaxsiy ma'lumotlarga rozilik — yoqiq turadi (rozilik bo'lmasa Kabinet
 * ochilmaydi). O'chirish — tasdiq bilan qaytarib olish: ma'lumot o'chmaydi,
 * Kabinet yana rozilik so'raydi.
 */
function PrivacyRow({ at }: { at: string | null }) {
  const { t, locale, webApp } = useApp();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const withdraw = async () => {
    const ok = await confirmAsk(webApp, {
      title: t('customerApp.consent.withdrawTitle'),
      text: t('customerApp.consent.withdrawText'),
      confirm: t('customerApp.consent.withdrawConfirm'),
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await customerAppApi.withdrawPrivacy();
      await qc.invalidateQueries({ queryKey: ['customer-app'] });
    } catch {
      /* rad etildi — rozilik qoladi */
    } finally {
      setBusy(false);
    }
  };
  return (
    <Row
      before={<IconBadge icon={ShieldCheck} size={40} />}
      title={t('customerApp.consent.pdRow')}
      subtitle={at ? t('customerApp.consent.pdRowText', { date: dayLabel(at, locale) }) : undefined}
      after={
        <ToggleSwitch
          checked
          disabled={busy}
          label={t('customerApp.consent.pdRow')}
          onChange={() => void withdraw()}
        />
      }
    />
  );
}

function PromoSmsRow({ state }: { state: { consent: boolean; optedOut: boolean } }) {
  const { t, locale, webApp } = useApp();
  const qc = useQueryClient();
  // Holat serverdan (raqam almashsa rozilik tushadi); faqat so'rov ketayotgan
  // paytdagi tanlov alohida turadi.
  const [pending, setPending] = useState<boolean | null>(null);
  const on = pending ?? state.consent;
  const change = async (next: boolean) => {
    haptic(webApp, 'tap');
    setPending(next);
    try {
      await customerAppApi.setPromoSms(next);
      await qc.invalidateQueries({ queryKey: overviewKey(locale) });
    } catch {
      /* rad etildi — server holati qoladi */
    } finally {
      setPending(null);
    }
  };
  const busy = pending !== null;
  return (
    <Row
      before={<IconBadge icon={Megaphone} size={40} />}
      title={t('customerApp.me.promoRow')}
      subtitle={state.optedOut ? t('customerApp.me.promoOptedOut') : t('customerApp.me.promoRowText')}
      after={
        <ToggleSwitch
          checked={on && !state.optedOut}
          disabled={busy || state.optedOut}
          label={t('customerApp.me.promoRow')}
          onChange={(v) => void change(v)}
        />
      }
    />
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Reveal>
      <p className="mb-2 px-1.5 text-[12.5px] font-bold uppercase tracking-wider text-(--muted)">{title}</p>
      <Card className="px-4 py-1">{children}</Card>
    </Reveal>
  );
}

function MoneySummary({ data }: { data: CustomerAppOverview }) {
  const { t, go, webApp } = useApp();
  const { debt, debtDue, openDue, debtOverdueDays } = data.account;
  const overdue = debt > 0 && debtOverdueDays ? debtOverdueDays : null;
  // Hali buyurtma bermagan odamga qarz/to'lov gapi yolg'on — buyurtmaga chaqiriq.
  if (debt <= 0 && openDue <= 0 && data.customer.isNew) {
    return (
      <Card className="p-4">
        <div className="flex items-center gap-3">
          <IconBadge icon={Wallet} tone="brand" size={44} />
          <div>
            <p className="text-[16px] font-extrabold">{t('customerApp.account.freshTitle')}</p>
            <p className="text-[12.5px] text-(--muted)">{t('customerApp.account.freshText')}</p>
          </div>
        </div>
        {data.ordering && !data.request ? (
          <PrimaryButton
            className="mt-3 h-11"
            onClick={() => {
              haptic(webApp, 'tap');
              go('new');
            }}
          >
            {t('customerApp.newOrder.cta')}
          </PrimaryButton>
        ) : null}
      </Card>
    );
  }
  // Qarz va to'lanadigan summa bo'lmasa — HECH NARSA. «Qarzingiz yo'q»
  // kartasi buyurtmasi hali yakunlanmagan mijozga ham chiqib, qarz mavzusini
  // o'zi ochib yuborardi (foydalanuvchi rad etgan, 2026-11-23): qarz haqida
  // faqat qarz bo'lsa gapiriladi. Bosh sahifadagi `AccountRow` bilan bir qoida.
  if (debt <= 0 && openDue <= 0) return null;
  return (
    <div className="space-y-2.5">
      {debt > 0 ? (
        <Card className="p-4" style={overdue ? { boxShadow: 'inset 0 0 0 1.5px var(--danger), var(--shadow)' } : undefined}>
          <p className={overdue ? 'text-[12.5px] font-semibold text-(--danger)' : 'text-[12.5px] text-(--muted)'}>
            {overdue ? t('customerApp.home.debtOverdue') : t('customerApp.account.debt')}
          </p>
          <p className="mt-0.5 text-[22px] font-extrabold tabular-nums" style={{ color: 'var(--danger)' }}>
            {money(t, debt)}
          </p>
          {debtDue ? (
            <p className="mt-0.5 text-[12.5px] text-(--muted)">
              {overdue
                ? t('customerApp.home.overdueDays', { due: debtDue, days: overdue })
                : t('customerApp.me.until', { due: debtDue })}
            </p>
          ) : null}
        </Card>
      ) : null}
      {openDue > 0 ? (
        <Card className="p-4">
          <p className="text-[12.5px] text-(--muted)">{t('customerApp.account.openDueTitle')}</p>
          <p className="mt-0.5 text-[20px] font-extrabold tabular-nums">{money(t, openDue)}</p>
          <p className="mt-0.5 text-[12.5px] text-(--muted)">{t('customerApp.account.openDueHint')}</p>
        </Card>
      ) : null}
    </div>
  );
}


const KIND_KEYS: Record<string, string> = {
  order: 'customerApp.payments.kind.order',
  advance: 'customerApp.payments.kind.advance',
  debt_repayment: 'customerApp.payments.kind.debt',
};
const METHOD_KEYS: Record<string, string> = {
  cash: 'customerApp.payments.method.cash',
  click: 'customerApp.payments.method.click',
};

/** To'lovlarim — o'z buyurtmalari bo'yicha, eng yangisi tepada. */
function PaymentsScreenInner() {
  const { t, locale, go } = useApp();
  const back = useCallback(() => go('me'), [go]);
  useBackButton(back);
  const { data, isError, refetch } = useQuery({
    queryKey: ['customer-app', 'payments'],
    queryFn: () => customerAppApi.payments(),
  });
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const paidTotal = data.filter((p) => p.status !== 'refunded').reduce((sum, p) => sum + p.amount, 0);
  return (
    <div className="pb-16">
      <Hero className="pb-16">
        <h1 className="text-[28px] font-extrabold tracking-tight text-white">{t('customerApp.me.payments')}</h1>
        {paidTotal > 0 ? (
          <p className="mt-1 text-[14px] text-white/85">
            {t('customerApp.payments.total')}: <b className="tabular-nums">{money(t, paidTotal)}</b>
          </p>
        ) : null}
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg px-4">
        {data.length === 0 ? (
          <EmptyCard scene="moneyEmpty" title={t('customerApp.payments.empty')} text={t('customerApp.blank.paymentsText')} />
        ) : (
          <Card className="px-4 py-1">
            {data.map((p, i) => {
              const refunded = p.status === 'refunded';
              const Icon = p.type === 'advance' ? Wallet : p.type === 'debt_repayment' ? HandCoins : ReceiptText;
              return (
                <div key={p.id}>
                  {i > 0 ? <Divider /> : null}
                  {/* Sarlavha — to'lov TURI, buyurtma raqami ostida: bir nechta
                      buyurtmaning to'lovi bitta ro'yxatda turadi. */}
                  <Row
                    onClick={() => go(`o/${p.orderNumber}`)}
                    before={<IconBadge icon={Icon} tone={refunded ? 'slate' : 'green'} size={40} />}
                    title={t(KIND_KEYS[p.type] ?? 'customerApp.payments.kind.order')}
                    subtitle={
                      // Sana alohida qatorda — bitta qatorda «15-» va «oktabr» bo'linib ketardi.
                      <>
                        <span className="block">{t('customerApp.payments.forOrder', { number: p.orderNumber })}</span>
                        <span className="block whitespace-nowrap">{dayLabel(p.at, locale)}</span>
                      </>
                    }
                    after={
                      <span className="flex flex-col items-end">
                        <span
                          className="text-[15px] font-bold tabular-nums"
                          style={refunded ? { textDecoration: 'line-through', color: 'var(--muted)' } : undefined}
                        >
                          {money(t, p.amount)}
                        </span>
                        <span className="text-[12px] text-(--muted)">
                          {refunded
                            ? t('customerApp.payments.refunded')
                            : METHOD_KEYS[p.method]
                              ? t(METHOD_KEYS[p.method])
                              : null}
                        </span>
                      </span>
                    }
                  />
                </div>
              );
            })}
          </Card>
        )}
      </div>
    </div>
  );
}

/**
 * Manzillarim — mijozning o'zi xaritada belgilab, nomlagan manzillari (Uy,
 * Ishxona…): tahrirlash, o'chirish, yangi qo'shish. Saqlangan manzil yo'q
 * bo'lsa — oldingi buyurtmalardagi manzillar (faqat ko'rish).
 */
function AddressesScreenInner() {
  const { t, locale, go, webApp, family } = useApp();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<CustomerAppSavedAddress | 'new' | null>(null);
  const back = useCallback(() => go('me'), [go]);
  useBackButton(back, editing === null);
  const { data, isError, refetch } = useQuery({ queryKey: addressesKey, queryFn: () => customerAppApi.addresses() });
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const previous = data.length ? [] : (overview?.addresses ?? []);

  const remove = async (a: CustomerAppSavedAddress) => {
    if (!(await confirmAsk(webApp, { title: t('customerApp.address.removeConfirm'), confirm: t('customerApp.address.remove'), danger: true }))) return;
    await customerAppApi.removeAddress(a.id);
    haptic(webApp, 'success');
    await qc.invalidateQueries({ queryKey: addressesKey });
  };

  return (
    <div className="pb-16">
      <Hero className="pb-16">
        <h1 className="text-[28px] font-extrabold tracking-tight text-white">{t('customerApp.me.addresses')}</h1>
        <p className="mt-1 text-[14px] text-white/85">{t('customerApp.address.pickHint')}</p>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-3 px-4">
        {data.length ? (
          <Card className="px-4 py-1">
            {data.map((a, i) => {
              const Icon = ADDRESS_ICON[a.label];
              return (
                <div key={a.id}>
                  {i > 0 ? <Divider /> : null}
                  {/* Ikonka, matn va o'chirish TEPADAN tekis: o'rtada nom, darhol
                      ostida manzil tafsiloti (foydalanuvchi tanlagan). Markazlash
                      ikonkani uzun manzil o'rtasida suzdirardi, tafsilotni ikonka
                      ostiga tushirish esa nom bilan manzilni ajratib yuborardi. */}
                  <div className="flex items-start gap-3 py-3">
                    <button type="button" disabled={family} onClick={() => setEditing(a)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                      <IconBadge icon={Icon} tone={a.label === 'home' ? 'brand' : 'slate'} size={42} />
                      <span className="min-w-0 pt-0.5">
                        <span className="block text-[15.5px] font-extrabold leading-snug">{addressTitle(t, a)}</span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-(--muted)">{a.full}</span>
                      </span>
                    </button>
                    {family ? null : <button
                      type="button"
                      onClick={() => void remove(a)}
                      aria-label={t('customerApp.address.remove')}
                      className="ca-press flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-(--card-2) text-(--muted)"
                    >
                      <Trash2 className="size-4" />
                    </button>}
                  </div>
                </div>
              );
            })}
          </Card>
        ) : (
          <EmptyCard scene="mapEmpty" title={t('customerApp.addresses.empty')} text={t('customerApp.address.pickHint')} />
        )}
        {family ? (
          <p className="text-center text-[12.5px] text-(--muted)">{t('customerApp.family.addressesReadOnly')}</p>
        ) : data.length < 10 ? (
          <button
            type="button"
            onClick={() => {
              haptic(webApp, 'tap');
              setEditing('new');
            }}
            className="ca-press flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-dashed text-[15px] font-bold text-(--accent)"
            style={{ borderColor: 'color-mix(in srgb, var(--accent) 45%, transparent)', background: 'var(--card)' }}
          >
            <Plus className="size-[18px]" />
            {t('customerApp.address.add')}
          </button>
        ) : (
          <p className="text-center text-[12.5px] text-(--muted)">{t('customerApp.address.limit')}</p>
        )}
        {previous.length ? (
          <>
            <p className="px-1.5 pt-3 text-[12.5px] font-bold uppercase tracking-wider text-(--muted)">{t('customerApp.address.previous')}</p>
            <Card className="px-4 py-1">
              {previous.map((a, i) => (
                <div key={a.key}>
                  {i > 0 ? <Divider /> : null}
                  <Row
                    before={<IconBadge icon={MapPin} tone="slate" size={40} />}
                    title={a.address}
                    subtitle={a.kind === 'home' ? t('customerApp.addresses.home') : t('customerApp.addresses.previous')}
                  />
                </div>
              ))}
            </Card>
          </>
        ) : null}
      </div>
      {editing ? (
        <AddressEditor
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onDone={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

/**
 * «Telefon raqamim» — asosiy raqam faqat TASDIQLANGAN raqam bilan almashadi
 * (qo'lda yozilgani karta begona odamga bog'lanib qolardi). Ikki yo'l, qaysi
 * biri bor bo'lsa: Telegram'da o'z kontakti (`requestContact`, bot
 * `CustomerProfileService.changePhone`) va istalgan joyda yangi raqamga SMS
 * kod (`CodeSheet`, server `verifyPhoneChange`; korxona SMS'i yoqilgan bo'lsa).
 */
function PhoneSheet({ data, onClose }: { data: CustomerAppOverview; onClose: () => void }) {
  const { t, webApp, locale } = useApp();
  const qc = useQueryClient();
  const [smsOpen, setSmsOpen] = useState(false);
  const [tgSent, setTgSent] = useState(false);
  const [changed, setChanged] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canTelegram = typeof webApp.requestContact === 'function';
  const canSms = data.customer.phoneChangeSms === true;
  const refresh = () => qc.invalidateQueries({ queryKey: overviewKey(locale) });

  const viaTelegram = async () => {
    haptic(webApp, 'tap');
    setError(null);
    try {
      await customerAppApi.startPhoneChange();
    } catch {
      setError(t('customerApp.profile.saveError'));
      return;
    }
    webApp.requestContact?.((shared) => {
      if (!shared) return;
      setTgSent(true);
      // Bot kontaktni oladi va raqamni almashtiradi — ekran o'zi yangilanadi.
      setTimeout(() => void refresh(), 2000);
      setTimeout(() => void refresh(), 6000);
    });
  };

  if (smsOpen) {
    return (
      <CodeSheet
        title={t('customerApp.code.phoneTitle')}
        text={t('customerApp.code.phoneText')}
        phoneLabel={t('customerApp.code.newPhoneLabel')}
        codeText={(phone) => t('customerApp.code.phoneSent', { phone })}
        requestCode={(phone) => customerAppApi.requestPhoneChangeCode(phone)}
        verify={(phone, code) => customerAppApi.verifyPhoneChange(phone, code)}
        onDone={() => {
          setSmsOpen(false);
          setChanged(true);
          void refresh();
        }}
        onClose={() => setSmsOpen(false)}
      />
    );
  }

  return (
    <BottomSheet onClose={onClose}>
      <p className="px-1 text-[17px] font-extrabold">{t('customerApp.profile.phoneTitle')}</p>
      <div className="mt-3 rounded-[12px] bg-(--card-2) px-3 py-2.5">
        <span className="block text-[11.5px] text-(--muted)">{t('customerApp.profile.phone')}</span>
        <span className="block whitespace-nowrap text-[18px] font-extrabold tabular-nums">
          {data.customer.phone ? formatPhoneDisplay(data.customer.phone) : '—'}
        </span>
      </div>
      {changed || tgSent ? (
        <p className="mt-2 px-1 text-[13px] font-semibold text-(--accent)">
          {changed ? t('customerApp.profile.phoneChanged') : t('customerApp.profile.phoneSent')}
        </p>
      ) : null}
      <div className="mt-3 space-y-2">
        {canTelegram ? (
          <button
            type="button"
            onClick={() => void viaTelegram()}
            className="ca-press w-full rounded-[14px] px-4 py-3 text-left"
            style={{ background: 'var(--accent-soft)' }}
          >
            <span className="block text-[15px] font-bold text-(--accent)">{t('customerApp.profile.phoneChange')}</span>
            <span className="block text-[12.5px] text-(--muted)">{t('customerApp.profile.phoneTgHint')}</span>
          </button>
        ) : null}
        {canSms ? (
          <button
            type="button"
            onClick={() => {
              haptic(webApp, 'tap');
              setSmsOpen(true);
            }}
            className="ca-press w-full rounded-[14px] bg-(--card-2) px-4 py-3 text-left"
          >
            <span className="block text-[15px] font-bold">{t('customerApp.profile.phoneChangeSms')}</span>
            <span className="block text-[12.5px] text-(--muted)">{t('customerApp.profile.phoneSmsHint')}</span>
          </button>
        ) : null}
        {!canTelegram && !canSms ? (
          <p className="px-1 text-[13px] leading-snug text-(--muted)">{t('customerApp.profile.phoneOperator')}</p>
        ) : null}
      </div>
      {error ? <p className="mt-2 px-1 text-[13px] font-semibold text-(--danger)">{error}</p> : null}
      <button
        type="button"
        onClick={onClose}
        className="ca-press mt-4 h-12 w-full rounded-[14px] bg-(--card-2) text-[15px] font-semibold"
      >
        {t('customerApp.code.back')}
      </button>
    </BottomSheet>
  );
}

/**
 * Profilni tahrirlash — ism va QO'SHIMCHA raqam mijozning o'zi yozadi;
 * ASOSIY raqam bu yerda faqat ko'rinadi — almashtirish «Telefon raqamim»
 * da (`PhoneSheet`).
 */
export function ProfileSheet({ data, onClose }: { data: CustomerAppOverview; onClose: () => void }) {
  const { t, webApp, locale } = useApp();
  const qc = useQueryClient();
  const [name, setName] = useState(data.customer.nameUnknown ? '' : data.customer.fullName);
  const [phone2, setPhone2] = useState(data.customer.phone2 ? formatPhoneDisplay(data.customer.phone2) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: overviewKey(locale) });

  const save = async () => {
    const trimmed = name.replace(/\s+/g, ' ').trim();
    if (trimmed.length < 2) {
      setError(t('customerApp.profile.nameError'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await customerAppApi.updateProfile({ fullName: trimmed, phone2: phone2.trim() });
      haptic(webApp, 'success');
      await refresh();
      onClose();
    } catch (e) {
      haptic(webApp, 'error');
      const code = isAxiosError(e) ? (e.response?.data as { code?: string } | undefined)?.code : undefined;
      setError(
        code === 'PROFILE_PHONE2_SAME'
          ? t('customerApp.profile.phone2Same')
          : code === 'PROFILE_PHONE2'
            ? t('customerApp.profile.phone2Error')
            : code === 'PROFILE_NAME'
              ? t('customerApp.profile.nameError')
              : t('customerApp.profile.saveError'),
      );
    } finally {
      setBusy(false);
    }
  };

  const field = (label: string, value: string, onChange: (v: string) => void, opts: { placeholder?: string; tel?: boolean; max: number }) => (
    <label className="block rounded-[12px] bg-(--card-2) px-3 py-2">
      <span className="block text-[11.5px] text-(--muted)">{label}</span>
      <input
        value={value}
        type={opts.tel ? 'tel' : 'text'}
        inputMode={opts.tel ? 'tel' : 'text'}
        autoComplete={opts.tel ? 'tel' : 'name'}
        placeholder={opts.placeholder}
        onChange={(e) => onChange(e.target.value.slice(0, opts.max))}
        className="w-full bg-transparent text-[16px] font-bold outline-none placeholder:font-medium placeholder:text-(--muted)"
      />
    </label>
  );

  return (
    <BottomSheet onClose={onClose}>
      <p className="px-1 text-[17px] font-extrabold">{t('customerApp.profile.title')}</p>
      <p className="px-1 pb-3 pt-0.5 text-[13px] leading-snug text-(--muted)">{t('customerApp.profile.hint')}</p>
      <div className="space-y-2.5">
        {field(t('customerApp.profile.name'), name, setName, { placeholder: t('customerApp.profile.namePlaceholder'), max: 60 })}
        <div className="rounded-[12px] bg-(--card-2) px-3 py-2">
          <span className="block text-[11.5px] text-(--muted)">{t('customerApp.profile.phone')}</span>
          <span className="block whitespace-nowrap text-[16px] font-bold tabular-nums">
            {data.customer.phone ? formatPhoneDisplay(data.customer.phone) : '—'}
          </span>
        </div>
        <p className="px-1 text-[12px] leading-snug text-(--muted)">
          {t('customerApp.profile.phoneWhere')}
        </p>
        {field(t('customerApp.profile.phone2'), phone2, setPhone2, { placeholder: t('customerApp.profile.phone2Placeholder'), tel: true, max: 24 })}
        <p className="px-1 text-[12px] leading-snug text-(--muted)">{t('customerApp.profile.phone2Hint')}</p>
      </div>
      {error ? <p className="mt-2 px-1 text-[13px] font-semibold text-(--danger)">{error}</p> : null}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="ca-press h-12 rounded-[14px] bg-(--card-2) text-[15px] font-semibold disabled:opacity-50"
        >
          {t('customerApp.profile.cancel')}
        </button>
        <PrimaryButton className="h-12" busy={busy} onClick={() => void save()}>
          {t('customerApp.profile.save')}
        </PrimaryButton>
      </div>
    </BottomSheet>
  );
}

/** Mehmon (raqamsiz) — «Kirish» kartasi; mijoz — odatiy ekran. */
export function PaymentsScreen() {
  const { guest, t } = useApp();
  return guest ? <GuestScreen title={t('customerApp.me.payments')} cardTitle={t('customerApp.signIn.paymentsTitle')} cardText={t('customerApp.signIn.paymentsText')} icon={Wallet} /> : <PaymentsScreenInner />;
}

/** Mehmon (raqamsiz) — «Kirish» kartasi; mijoz — odatiy ekran. */
export function AddressesScreen() {
  const { guest, t } = useApp();
  return guest ? <GuestScreen title={t('customerApp.me.addresses')} cardTitle={t('customerApp.signIn.addressesTitle')} cardText={t('customerApp.signIn.addressesText')} icon={MapPin} /> : <AddressesScreenInner />;
}

/** Mehmon (raqamsiz) — «Kirish» kartasi; mijoz — odatiy ekran. */
export function MeTab() {
  const { guest } = useApp();
  return guest ? <GuestMe /> : <MeTabInner />;
}

/**
 * Mehmon «Profil» i — «Kirish» kartasi va mehmonga ham kerak qismlar: til,
 * ishlarimiz, aloqa, savol. Buyurtma, to'lov va manzil — kirgandan keyin.
 */
function GuestMe() {
  const { t, locale, go, webApp, setLocale, web } = useApp();
  const { data: catalog } = useCatalog();
  const [langOpen, setLangOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const switchLocale = async (next: CustomerAppLocale) => {
    setLangOpen(false);
    if (next === locale) return;
    setSwitching(true);
    try {
      await customerAppApi.setLocale(next);
      haptic(webApp, 'success');
      setLocale(next);
    } finally {
      setSwitching(false);
    }
  };
  return (
    <div className="pb-32">
      <Hero className="pb-16">
        <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.tabs.me')}</h1>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-5 px-4">
        <Reveal>
          <SignInCard title={t('customerApp.signIn.profileTitle')} text={t('customerApp.signIn.profileText')} />
        </Reveal>
        <Group title={t('customerApp.me.groupMine')}>
          <Row
            onClick={() => (switching ? null : setLangOpen(true))}
            before={<IconBadge icon={Globe} size={40} />}
            title={t('customerApp.me.language')}
            subtitle={LANGS.find((l) => l.code === locale)?.name}
            chevron
          />
        </Group>
        <Group title={catalog?.contact.name ?? t('customerApp.me.contact')}>
          <Row
            onClick={() => go('works')}
            before={<IconBadge icon={Images} size={40} />}
            title={t('customerApp.works.title')}
            subtitle={catalog?.portfolio.length ? t('customerApp.works.count', { count: catalog.portfolio.length }) : undefined}
            chevron
          />
          <Divider />
          <Row
            onClick={() => go('contact')}
            before={<IconBadge icon={Clock} size={40} />}
            title={t('customerApp.me.contact')}
            subtitle={catalog?.contact.hours ?? undefined}
            chevron
          />
          {web && !web.hasBot ? null : <Divider />}
          {web && !web.hasBot ? null : (
          <Row
            onClick={() => backToChat(webApp)}
            before={<IconBadge icon={MessageCircle} size={40} />}
            title={t('customerApp.ask.title')}
            subtitle={web ? t('customerApp.code.askText') : t('customerApp.ask.text')}
            chevron
          />
          )}
        </Group>
      </div>
      {langOpen ? (
        <LanguageSheet current={locale} onPick={(l) => void switchLocale(l)} onClose={() => setLangOpen(false)} />
      ) : null}
    </div>
  );
}
