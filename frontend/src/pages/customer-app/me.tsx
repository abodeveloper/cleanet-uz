import { useSearchParams } from 'react-router-dom';
import { GuestScreen, SignInCard } from './sign-in';
import { isAxiosError } from 'axios';
import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Globe,
  MapPin,
  PhoneForwarded,
  RefreshCw,
  Send,
  UserRound,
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
} from 'lucide-react';
import { CodeSheet } from './code-login';
import { localeName, useLanguagePicker } from './language';
import { formatPhoneDisplay } from '@/lib/phone';
import { CUSTOMER_FAMILY_ENABLED, customerAppApi, type CustomerAppOverview, type CustomerAppSavedAddress } from '@/modules/customer-app';
import { ADDRESS_ICON, AddressEditor, addressTitle, addressesKey } from './address-editor';
import { useCatalog } from './info';
import { overviewKey } from './orders';
import { LIVE_REFRESH, Retry, confirmAsk, dayLabel, haptic, money, useApp, useBackButton } from './shared';
import { CardsGroup, FollowersGroup } from './family';
import { BottomSheet, Card, Divider, EmptyCard, Hero, IconBadge, PrimaryButton, Reveal, Row, ScreenSkeleton, SheetHeader, ToggleSwitch } from './ui';

/**
 * «Profil» — mijozning VAZIFALARI bo'yicha (egasi, 2026-12-02): kimman
 * (ism, raqamlar, manzillar), hisobim (qarz, to'lovlar), ilova sozlamasi
 * (til, aksiya xabarlari), korxona. Har ma'lumot BITTA joyda va o'zi
 * tahrirlanadi — ilgari raqam sarlavhada, «Tahrirlash» oynasida va «Telefon
 * raqamim» qatorida uch marta chiqardi, «Xabarnomalar» bitta tugmali alohida
 * blok edi. «Buyurtmalar» qatori (pastki tabning nusxasi) va «Savolingiz
 * bormi?» («Aloqa» sahifasida chat tugmasi bor) olib tashlangan. Mijoz rasmi
 * ATAYLAB yo'q edi (2026-11-22); egasi 2026-12-02 qaytardi — Telegram rasmi,
 * bo'lmasa chizilgan standart avatar (harf emas: «qandaydir rasm tursin»).
 */
function MeTabInner() {
  const { t, locale, go, webApp, family, web } = useApp();
  const qc = useQueryClient();
  const [followOpen, setFollowOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const { data, isError, refetch } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
    ...LIVE_REFRESH,
  });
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
  const lang = useLanguagePicker();
  // «Ismingizni tekshiring» (kirgandan keyingi karta) — `?edit=1` ism oynasini ochadi.
  const [params] = useSearchParams();
  const [editing, setEditing] = useState<ProfileField | null>(params.get('edit') === '1' ? 'name' : null);
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  const last = payments?.[0];
  // Telegram'dan kelgan ism ba'zan bitta harf («A») — unda sarlavha raqam.
  const phoneText = data.customer.phone ? formatPhoneDisplay(data.customer.phone) : '';
  const name = data.customer.fullName.trim();
  const title = name.length >= 2 || !phoneText ? name : phoneText;
  const notSet = <span className="text-(--muted)">{t('customerApp.me.notSet')}</span>;
  // Oila a'zosining kartasi — ism va raqamlarni faqat karta egasi o'zgartiradi:
  // qatorlar ko'rinadi, lekin bosilmaydi.
  const edit = (field: ProfileField) =>
    family
      ? undefined
      : () => {
          haptic(webApp, 'tap');
          setEditing(field);
        };
  return (
    <div className="pb-32">
      <Hero className="pb-16 pt-4">
        <div className="flex items-center gap-4">
          <ProfileAvatar photo={webApp.initDataUnsafe?.user?.photo_url ?? null} />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-white/75">{t('customerApp.tabs.me')}</p>
            <h1 className="mt-0.5 line-clamp-2 text-[26px] font-extrabold leading-tight tracking-tight text-white">{title}</h1>
          </div>
        </div>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-5 px-4">
        {/* Mening ma'lumotlarim — sarlavhasiz: qizil fonga kirib turadi, ism tagida. */}
        <Group>
          <Row
            onClick={edit('name')}
            before={<IconBadge icon={UserRound} size={40} />}
            title={t('customerApp.profile.name')}
            subtitle={data.customer.nameUnknown || !name ? notSet : <span className="block truncate">{name}</span>}
            chevron={!family}
          />
          <Divider />
          {/* Asosiy raqam faqat tasdiqlangan raqam bilan almashadi (`PhoneSheet`). */}
          <Row
            onClick={
              family
                ? undefined
                : () => {
                    haptic(webApp, 'tap');
                    setPhoneOpen(true);
                  }
            }
            before={<IconBadge icon={Phone} size={40} />}
            title={t('customerApp.profile.phone')}
            subtitle={phoneText ? <span className="tabular-nums">{phoneText}</span> : notSet}
            chevron={!family}
          />
          {family ? null : (
            <>
              <Divider />
              <Row
                onClick={edit('phone2')}
                before={<IconBadge icon={PhoneForwarded} size={40} />}
                title={t('customerApp.profile.phone2')}
                subtitle={
                  data.customer.phone2 ? (
                    <span className="tabular-nums">{formatPhoneDisplay(data.customer.phone2)}</span>
                  ) : (
                    t('customerApp.me.phone2Add')
                  )
                }
                chevron
              />
            </>
          )}
          <Divider />
          <Row
            onClick={() => go('addresses')}
            before={<IconBadge icon={MapPin} size={40} />}
            title={t('customerApp.me.addresses')}
            // «Manzillarim» ro'yxatidan — ichkarida nima tursa, shu (ilgari kartadagi eski manzil chiqardi).
            subtitle={addressSummary ? <span className="block truncate">{addressSummary}</span> : undefined}
            chevron
          />
        </Group>

        <CardsGroup data={data} />
        <FollowersGroup data={data} />

        {data.customer.isNew && data.account.debt <= 0 && data.account.openDue <= 0 ? (
          <Reveal>
            <FreshCard data={data} />
          </Reveal>
        ) : null}

        <Group title={t('customerApp.me.groupAccount')}>
          <AccountRows data={data} />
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

        {/* Sozlamalar — ilova qanday ishlashi: til va aksiya xabarlari bir joyda
            (ilgari «Xabarnomalar» bitta tugmali alohida blok edi). Aksiya
            roziligi faqat o'z kartasida va SMS yoqilgan korxonada. */}
        <Group title={t('customerApp.me.groupMine')}>
          <Row
            onClick={lang.open}
            before={<IconBadge icon={Globe} size={40} />}
            title={t('customerApp.me.language')}
            subtitle={localeName(locale)}
            chevron
          />
          {!family && data.customer.promoSms ? (
            <>
              <Divider />
              <PromoSmsRow state={data.customer.promoSms} />
            </>
          ) : null}
          {/* Yaqinining kartasini kuzatish — kod karta EGASIGA boradi (rozilik). */}
          {family || !CUSTOMER_FAMILY_ENABLED ? null : (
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
        </Group>

        <CompanyGroup privacy={Boolean(data.privacy)} title={data.company.name} />

        {/* Chiqish — alohida, eng pastda: sozlamalar orasida tasodifan bosilardi. */}
        {web || !family ? (
          <Group>
            {/* Chiqish: brauzerda — sessiya yopiladi; Telegram'da — shu Telegram
                hisobdan uziladi (aks holda keyingi ochilishda o'zi qayta kirardi). */}
            {web ? (
              <Row
                onClick={async () => {
                  if (!(await confirmAsk(webApp, { title: t('customerApp.code.signOutConfirm'), confirm: t('customerApp.code.signOut') }))) return;
                  await web.signOut();
                }}
                before={<IconBadge icon={LogOut} size={40} />}
                title={t('customerApp.code.signOut')}
              />
            ) : (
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
            )}
          </Group>
        ) : null}
      </div>
      {editing && !family ? <ProfileSheet data={data} field={editing} onClose={() => setEditing(null)} /> : null}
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
      {lang.sheet}
    </div>
  );
}

/**
 * Korxona — «Biz haqimizda» va siyosat. «Biz haqimizda» sahifasida aloqa
 * tugmalari, ishlar, manzil va ish vaqti bor — ilgari alohida «Ishlarimiz» va
 * «Aloqa» qatorlari edi (bir narsa ikki joyda, egasi 2026-12-02).
 */
/**
 * Profil rasmi: Telegram bergan rasm (faqat Telegram ichida bor), bo'lmasa
 * yoki yuklanmasa — chizilgan odam belgisi. Harf (bosh harf) rad etilgan:
 * egasi «rasm tursin» dedi.
 */
function ProfileAvatar({ photo }: { photo: string | null }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="relative flex size-[68px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/20 ring-[3px] ring-white/35">
      {photo && !broken ? (
        <img src={photo} alt="" onError={() => setBroken(true)} className="size-full object-cover" />
      ) : (
        <svg viewBox="0 0 68 68" className="size-full" aria-hidden>
          <rect width="68" height="68" fill="#fff" />
          <rect width="68" height="68" fill="var(--brand)" opacity="0.14" />
          {/* bo'yin, ustidan yelka (bo'yin kiyim ostiga kirib ketadi) */}
          <path d="M29 42h10v9h-10z" fill="#e9c6a8" />
          <path d="M7 70c1.8-12.5 11.5-19.5 27-19.5S59.2 57.5 61 70z" fill="var(--brand)" />
          <path d="M28 50.6c1.4 3.4 3.4 5 6 5s4.6-1.6 6-5z" fill="#e9c6a8" />
          {/* bosh — pastroq: bo'yin qisqa ko'rinsin */}
          <g transform="translate(0 3.5)">
            <ellipse cx="34" cy="30" rx="10.5" ry="12" fill="#f3d6bd" />
            <ellipse cx="23.6" cy="31" rx="1.8" ry="2.8" fill="#e9c6a8" />
            <ellipse cx="44.4" cy="31" rx="1.8" ry="2.8" fill="#e9c6a8" />
            {/* yuz — ko'z, qosh, tabassum: «shunchaki shakl» bo'lmasin */}
            <circle cx="30" cy="31" r="1.25" fill="#3b2a22" />
            <circle cx="38" cy="31" r="1.25" fill="#3b2a22" />
            <path d="M27.6 27.6q2.4-1.3 4.8 0M35.6 27.6q2.4-1.3 4.8 0" stroke="#3b2a22" strokeWidth="1" strokeLinecap="round" fill="none" />
            <path d="M31 36.4q3 2.2 6 0" stroke="#c98d72" strokeWidth="1.2" strokeLinecap="round" fill="none" />
            {/* soch */}
            <path d="M23.4 28.5c-.6-8.6 4.6-13.5 11.2-13.5 6.4 0 11 4.4 10.2 13-.9-4.2-3.9-6.6-8.4-7-3.4-.3-6.6.6-8.9 2.4-1.9 1.4-3.3 3.1-4.1 5.1z" fill="#3b2a22" />
          </g>
        </svg>
      )}
    </span>
  );
}

function CompanyGroup({ title, privacy }: { title: string; privacy: boolean }) {
  const { t, go } = useApp();
  return (
    <Group title={title}>
      <Row
        onClick={() => go('contact')}
        before={<IconBadge icon={Building2} size={40} />}
        title={t('customerApp.about.title')}
        subtitle={t('customerApp.about.rowHint')}
        chevron
      />
      {/* Siyosat — korxona ma'lumoti yonida (eski serverda sahifa yo'q). */}
      {privacy ? (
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
  );
}

/**
 * Aksiya va yangilik SMS'iga rozilik — mijozning o'zi yoqadi/o'chiradi.
 * Buyurtma berish rozilik emas (Eskiz shartnomasi). SMS'dan butunlay voz
 * kechgan mijozda o'chirgich yopiq: qaytarish korxona orqali.
 */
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

function Group({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <Reveal>
      {title ? <p className="mb-2 px-1.5 text-[12.5px] font-bold uppercase tracking-wider text-(--muted)">{title}</p> : null}
      <Card className="px-4 py-1">{children}</Card>
    </Reveal>
  );
}

/** Hali buyurtma bermagan odamga qarz/to'lov gapi yolg'on — buyurtmaga chaqiriq. */
function FreshCard({ data }: { data: CustomerAppOverview }) {
  const { t, go, webApp } = useApp();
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

/**
 * «Hisob» kartasining qarz va joriy summa qatorlari — «To'lovlarim» bilan
 * bitta kartada (pul bir joyda). Qarz va to'lanadigan summa bo'lmasa — HECH
 * NARSA: «Qarzingiz yo'q» qatori buyurtmasi hali yakunlanmagan mijozga ham
 * qarz mavzusini ochib yuborardi (foydalanuvchi rad etgan, 2026-11-23).
 * Bosh sahifadagi `AccountRow` bilan bir qoida.
 */
function AccountRows({ data }: { data: CustomerAppOverview }) {
  const { t } = useApp();
  const { debt, debtDue, openDue, debtOverdueDays } = data.account;
  const overdue = debt > 0 && debtOverdueDays ? debtOverdueDays : null;
  const amount = (value: number, color?: string) => (
    <span className="whitespace-nowrap text-[15.5px] font-extrabold tabular-nums" style={color ? { color } : undefined}>
      {money(t, value)}
    </span>
  );
  return (
    <>
      {debt > 0 ? (
        <>
          <Row
            before={<IconBadge icon={HandCoins} tone="red" size={40} />}
            title={overdue ? <span className="text-(--danger)">{t('customerApp.home.debtOverdue')}</span> : t('customerApp.account.debt')}
            subtitle={
              debtDue
                ? overdue
                  ? t('customerApp.home.overdueDays', { due: debtDue, days: overdue })
                  : t('customerApp.me.until', { due: debtDue })
                : undefined
            }
            after={amount(debt, 'var(--danger)')}
          />
          <Divider />
        </>
      ) : null}
      {openDue > 0 ? (
        <>
          <Row
            before={<IconBadge icon={ReceiptText} size={40} />}
            title={t('customerApp.account.openDueTitle')}
            subtitle={t('customerApp.account.openDueHint')}
            after={amount(openDue)}
          />
          <Divider />
        </>
      ) : null}
    </>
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
      {/* Ilgari almashtirish yo'llari kulrang matn-kartadek turardi — egasi
          «tugma yo'q, shunchaki matn» degan (2026-12-02). Endi asosiy yo'l —
          haqiqiy tugma, izoh ostida; yopish — ✕. */}
      <SheetHeader title={t('customerApp.profile.phone')} onClose={onClose} />
      <div className="mt-1 flex items-center gap-3 rounded-[14px] bg-(--card-2) px-3.5 py-3">
        <Phone className="size-5 shrink-0 text-(--muted)" />
        <span className="whitespace-nowrap text-[19px] font-extrabold tabular-nums">
          {data.customer.phone ? formatPhoneDisplay(data.customer.phone) : '—'}
        </span>
      </div>
      {changed || tgSent ? (
        <p className="mt-2 px-1 text-[13px] font-semibold text-(--accent)">
          {changed ? t('customerApp.profile.phoneChanged') : t('customerApp.profile.phoneSent')}
        </p>
      ) : null}
      <div className="mt-4 space-y-2.5">
        {canSms ? (
          <>
            <PrimaryButton
              className="h-12"
              onClick={() => {
                haptic(webApp, 'tap');
                setSmsOpen(true);
              }}
            >
              <RefreshCw className="size-[18px]" />
              {t('customerApp.profile.phoneChangeSms')}
            </PrimaryButton>
            <p className="px-1 text-center text-[12.5px] leading-snug text-(--muted)">{t('customerApp.profile.phoneSmsHint')}</p>
          </>
        ) : null}
        {canTelegram ? (
          <PrimaryButton variant={canSms ? 'soft' : 'brand'} className="h-12" onClick={() => void viaTelegram()}>
            <Send className="size-[18px]" />
            {t('customerApp.profile.phoneChange')}
          </PrimaryButton>
        ) : null}
        {!canTelegram && !canSms ? (
          <p className="px-1 text-[13px] leading-snug text-(--muted)">{t('customerApp.profile.phoneOperator')}</p>
        ) : null}
      </div>
      {error ? <p className="mt-2 px-1 text-[13px] font-semibold text-(--danger)">{error}</p> : null}
    </BottomSheet>
  );
}

export type ProfileField = 'name' | 'phone2';

/**
 * Bitta ma'lumotni tahrirlash — bosilgan qatorning o'zi: ism YOKI qo'shimcha
 * raqam. Ilgari bitta «Ma'lumotlarim» oynasida ism, o'zgartirib bo'lmaydigan
 * asosiy raqam («Profil → Telefon raqamim da almashtirasiz») va qo'shimcha
 * raqam birga turardi — egasi «tushunarsiz» degan (2026-12-02). Server qisman
 * saqlaydi: faqat shu maydon yuboriladi. Asosiy raqam — `PhoneSheet`.
 */
export function ProfileSheet({ data, field, onClose }: { data: CustomerAppOverview; field: ProfileField; onClose: () => void }) {
  const { t, webApp, locale } = useApp();
  const qc = useQueryClient();
  const isName = field === 'name';
  const [value, setValue] = useState(
    isName
      ? data.customer.nameUnknown
        ? ''
        : data.customer.fullName
      : data.customer.phone2
        ? formatPhoneDisplay(data.customer.phone2)
        : '',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const trimmed = isName ? value.replace(/\s+/g, ' ').trim() : value.trim();
    if (isName && trimmed.length < 2) {
      setError(t('customerApp.profile.nameError'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await customerAppApi.updateProfile(isName ? { fullName: trimmed } : { phone2: trimmed });
      haptic(webApp, 'success');
      await qc.invalidateQueries({ queryKey: overviewKey(locale) });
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

  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader
        title={isName ? t('customerApp.profile.name') : t('customerApp.profile.phone2')}
        text={isName ? t('customerApp.profile.hint') : t('customerApp.profile.phone2Hint')}
        onClose={onClose}
      />
      <div className="h-1" />
      <input
        value={value}
        autoFocus
        type={isName ? 'text' : 'tel'}
        inputMode={isName ? 'text' : 'tel'}
        autoComplete={isName ? 'name' : 'tel'}
        aria-label={isName ? t('customerApp.profile.name') : t('customerApp.profile.phone2')}
        placeholder={isName ? t('customerApp.profile.namePlaceholder') : '+998 90 123 45 67'}
        onChange={(e) => {
          setValue(e.target.value.slice(0, isName ? 60 : 24));
          setError(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void save();
        }}
        className="h-13 w-full rounded-[12px] bg-(--card-2) px-3.5 text-[17px] font-bold outline-none placeholder:font-medium placeholder:text-(--muted)"
      />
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
 * ishlarimiz, aloqa. Buyurtma, to'lov va manzil — kirgandan keyin.
 */
function GuestMe() {
  const { t, locale } = useApp();
  const { data: catalog } = useCatalog();
  const lang = useLanguagePicker();
  return (
    <div className="pb-32">
      <Hero className="pb-16 pt-2">
        <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.tabs.me')}</h1>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-5 px-4">
        <Reveal>
          <SignInCard title={t('customerApp.signIn.profileTitle')} text={t('customerApp.signIn.profileText')} />
        </Reveal>
        <Group title={t('customerApp.me.groupMine')}>
          <Row
            onClick={lang.open}
            before={<IconBadge icon={Globe} size={40} />}
            title={t('customerApp.me.language')}
            subtitle={localeName(locale)}
            chevron
          />
        </Group>
        <CompanyGroup title={catalog?.contact.name ?? t('customerApp.me.contact')} privacy={false} />
      </div>
      {lang.sheet}
    </div>
  );
}
