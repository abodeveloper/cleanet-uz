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
  MoreHorizontal,
  Pencil,
  Star,
  ReceiptText,
  Wallet,
  HandCoins,
  LogOut,
  Megaphone,
  Phone,
  Users,
} from 'lucide-react';
import { CodeSheet } from './code-login';
import { localeName, useLanguagePicker } from './language';
import { formatPhoneDisplay } from '@/lib/phone';
import { addressText, osmTileOf } from '@/modules/customers/address-details';
import { InstagramGlyph } from '@/components/common/social-icons';
import { CUSTOMER_FAMILY_ENABLED, customerAppApi, type CustomerAppOverview, type CustomerAppSavedAddress } from '@/modules/customer-app';
import { ADDRESS_ICON, AddressEditor, addressTitle, addressesKey } from './address-editor';
import { useCatalog } from './info';
import { overviewKey } from './orders';
import { LIVE_REFRESH, Retry, confirmAsk, dayLabel, haptic, money, useApp, useBackButton } from './shared';
import { CardsGroup, FollowersGroup } from './family';
import { PayBrandLogo } from './pay-brands';
import { PAY_BRANDS } from './pay-brand-data';
import { DebtBlock } from './debt';
import { BonusRow } from './bonus';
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
      ? `${addressTitle(t, savedAddresses[0])}: ${savedAddresses[0].address}`
      : savedAddresses.map((a) => addressTitle(t, a)).join(', ')
    : addressText([data?.addresses?.[0]?.address]) || null;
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
          {/* Bonus — pul bilan bir guruhda; yaqinining kartasida bonus yo'q. */}
          {family ? null : <BonusRow />}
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

        <CompanyGroup title={data.company.name} />

        {/* Chiqish — alohida, eng pastda: sozlamalar orasida tasodifan bosilardi.
            Qizil matn, o'rtada, ko'rsatkichsiz — boshqa qatorlar «ochadi», bu esa
            «tugatadi» (iOS Sozlamalar, Telegram, bank ilovalari shunday). Egasi
            2026-12-02: oddiy qator ko'rinishida «ajralib turmaydi» degan. */}
        {web || !family ? (
          <SignOutButton
            label={t('customerApp.code.signOut')}
            onClick={async () => {
              // Brauzerda — sessiya yopiladi; Telegram'da — shu Telegram hisobdan
              // uziladi (aks holda keyingi ochilishda o'zi qayta kirardi).
              if (web) {
                if (!(await confirmAsk(webApp, { title: t('customerApp.code.signOutConfirm'), confirm: t('customerApp.code.signOut') }))) return;
                await web.signOut();
                return;
              }
              if (!(await confirmAsk(webApp, { title: t('customerApp.code.signOutConfirm'), text: t('customerApp.code.tgSignOutConfirm'), confirm: t('customerApp.code.signOut') }))) return;
              try {
                await customerAppApi.unlinkTelegram();
              } catch {
                return;
              }
              window.location.reload();
            }}
          />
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
 * Profil rasmi: Telegram bergan rasm (faqat Telegram ichida bor), bo'lmasa
 * yoki yuklanmasa — oddiy odam belgisi. Shakli sarlavhadagi logotip kabi oq
 * yumaloq-burchakli plastinka (egasi 2026-12-02 tanladi, A variant). Rad
 * etilgan: chizilgan odam («odamga o'xshamaydi, xunuk») va bosh harf.
 */
function ProfileAvatar({ photo }: { photo: string | null }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-[20px] bg-white shadow-sm">
      {photo && !broken ? (
        <img src={photo} alt="" onError={() => setBroken(true)} className="size-full object-cover" />
      ) : (
        <UserRound className="size-8" strokeWidth={1.9} style={{ color: 'var(--brand)' }} aria-hidden />
      )}
    </span>
  );
}

/**
 * Korxona — bitta «Biz haqimizda» qatori: u sahifada aloqa tugmalari, ishlar,
 * manzil, ish vaqti va (eng pastda) «Maxfiylik siyosati» havolasi bor. Ilgari
 * alohida «Ishlarimiz», «Aloqa» va siyosat qatorlari edi (egasi, 2026-12-02:
 * siyosat boshqa ilovalarda ham menyuda emas, «haqida» sahifasi oxirida).
 */
function CompanyGroup({ title }: { title: string }) {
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

function SignOutButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Reveal>
      <Card className="p-0">
        <button
          type="button"
          onClick={onClick}
          className="ca-press flex w-full items-center justify-center gap-2 py-4 text-[15.5px] font-semibold text-[#e11d48]"
        >
          <LogOut className="size-5" />
          {label}
        </button>
      </Card>
    </Reveal>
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
  const { debt, openDue } = data.account;
  // Summa o'ngda EMAS, yorliq ostida: o'ngdagi «1 250 000 so'm» tor telefonda
  // chapdagi matnni 3 qatorli ustunga siqardi (egasi, 2026-12-02: «sig'mayapti»).
  // Bosh sahifadagi `AccountRow` bilan bir tuzilish: yorliq → summa → izoh.
  const title = (label: string, value: number) => (
    <>
      <span className="block text-[13px] font-medium text-(--muted)">{label}</span>
      <span className="block whitespace-nowrap text-[18px] font-extrabold leading-tight tabular-nums">
        {money(t, value)}
      </span>
    </>
  );
  return (
    <>
      {debt > 0 ? (
        <>
          {/* Bosh sahifa va To'lovlarim bilan bitta blok — «To'lash» shu yerda ham. */}
          <div className="py-3.5">
            <DebtBlock data={data} />
          </div>
          <Divider />
        </>
      ) : null}
      {openDue > 0 ? (
        <>
          <Row
            before={<IconBadge icon={ReceiptText} size={40} />}
            title={title(t('customerApp.account.openDueTitle'), openDue)}
            subtitle={t('customerApp.account.openDueHint')}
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
  rahmat: 'customerApp.payments.method.rahmat',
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
  // Qarz — to'lovlar tarixi ustida, «To'lash» bilan: tarixni ko'rgan mijoz qolganini
  // ham shu yerda to'laydi (egasi, 2026-12-02: «nega faqat bosh sahifada»).
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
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
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-3 px-4">
        {overview && overview.account.debt > 0 ? (
          <Card className="p-4">
            <DebtBlock data={overview} />
          </Card>
        ) : null}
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
                  {/* Tur → SUMMA → buyurtma va sana; o'ngda faqat to'lov usuli (kichik).
                      Summa o'ngda bo'lganda «To'lov turi» ikki qatorga siqilardi, katta
                      summada yanada yomon (egasi, 2026-12-02: «sig'mayapti»). «Hisob»
                      qatorlari bilan bir tuzilish. */}
                  <Row
                    onClick={() => go(`o/${p.orderNumber}`)}
                    before={<IconBadge icon={Icon} tone={refunded ? 'slate' : 'green'} size={40} />}
                    title={
                      <>
                        <span className="block text-[13px] font-medium text-(--muted)">
                          {t(KIND_KEYS[p.type] ?? 'customerApp.payments.kind.order')}
                        </span>
                        <span
                          className="block whitespace-nowrap text-[17px] font-extrabold leading-tight tabular-nums"
                          style={refunded ? { textDecoration: 'line-through', color: 'var(--muted)' } : undefined}
                        >
                          {money(t, p.amount)}
                        </span>
                      </>
                    }
                    subtitle={
                      <span className="block">
                        {t('customerApp.payments.forOrder', { number: p.orderNumber })}
                        {', '}
                        <span className="whitespace-nowrap">{dayLabel(p.at, locale)}</span>
                      </span>
                    }
                    after={
                      // Onlayn tizim — logotipi bilan (Kabinetdagi «Qanday to'laysiz?» bilan bir xil).
                      !refunded && PAY_BRANDS[p.method] ? (
                        <PayBrandLogo id={p.method} size="sm" />
                      ) : (
                        <span className="whitespace-nowrap text-[12.5px] text-(--muted)">
                          {refunded
                            ? t('customerApp.payments.refunded')
                            : METHOD_KEYS[p.method]
                              ? t(METHOD_KEYS[p.method])
                              : null}
                        </span>
                      )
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
function Linked() {
  const { t } = useApp();
  return (
    <span className="text-[13.5px] font-semibold text-emerald-700 dark:text-emerald-400">
      {t('customerApp.links.linked')}
    </span>
  );
}

/** Kichik xarita; nuqtasiz manzilda — nomining belgisi. */
function AddressThumb({ address: a }: { address: CustomerAppSavedAddress }) {
  if (!a.location) return <IconBadge icon={ADDRESS_ICON[a.label]} tone="slate" size={56} />;
  const tile = osmTileOf(a.location.lat, a.location.lng);
  return (
    <span aria-hidden className="relative size-14 shrink-0 overflow-hidden rounded-[14px] bg-(--card-2)">
      <img
        src={tile.url}
        alt=""
        className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
        style={{ width: 256, height: 256, marginLeft: -tile.dx, marginTop: -tile.dy }}
      />
      <span className="absolute left-1/2 top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-(--accent) shadow" />
    </span>
  );
}

function AddressesScreenInner() {
  const { t, locale, go, webApp, family } = useApp();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<CustomerAppSavedAddress | 'new' | null>(null);
  const [acting, setActing] = useState<CustomerAppSavedAddress | null>(null);
  const back = useCallback(() => (acting ? setActing(null) : go('me')), [acting, go]);
  useBackButton(back, editing === null);
  // Yaqinining kartasida hisoblari ko'rsatilmaydi — ular uniki.
  const { data: links } = useQuery({
    queryKey: ['customer-app', 'links'],
    queryFn: () => customerAppApi.links(),
    enabled: !family,
  });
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
  const makeMain = async (a: CustomerAppSavedAddress) => {
    setActing(null);
    await customerAppApi.makeMainAddress(a.id);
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
              return (
                <div key={a.id}>
                  {i > 0 ? <Divider /> : null}
                  {/* Nom, belgi va manzil TEPADAN tekis: markazlash rasmni uzun
                      manzil o'rtasida suzdirardi. */}
                  <div className="flex items-start gap-3 py-3">
                    <button
                      type="button"
                      disabled={family}
                      onClick={() => setEditing(a)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      <AddressThumb address={a} />
                      <span className="min-w-0 pt-0.5">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[15.5px] font-extrabold leading-snug">
                          {addressTitle(t, a)}
                          {a.main ? (
                            <span className="rounded-[8px] bg-(--card-2) px-2 py-0.5 text-[12px] font-semibold text-(--muted)">
                              {t('customerApp.address.main')}
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-(--muted)">
                          {addressText([a.full])}
                        </span>
                      </span>
                    </button>
                    {family ? null : (
                      <button
                        type="button"
                        onClick={() => {
                          haptic(webApp, 'tap');
                          setActing(a);
                        }}
                        aria-label={`${addressTitle(t, a)}: ${t('customerApp.address.actions')}`}
                        className="ca-press -mr-1 flex size-11 shrink-0 items-center justify-center rounded-[12px] text-(--muted)"
                      >
                        <MoreHorizontal className="size-5" />
                      </button>
                    )}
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
                    title={addressText([a.address])}
                    subtitle={a.kind === 'home' ? t('customerApp.addresses.home') : t('customerApp.addresses.previous')}
                  />
                </div>
              ))}
            </Card>
          </>
        ) : null}
        {links && (links.telegram || links.instagram.length) ? (
          <Card className="px-4 py-1">
            <p className="pb-1 pt-3 text-[15.5px] font-extrabold">{t('customerApp.links.title')}</p>
            {links.telegram ? (
              <Row
                before={<IconBadge icon={Send} tone="slate" size={40} />}
                title="Telegram"
                subtitle={links.telegram.username ? `@${links.telegram.username}` : undefined}
                after={<Linked />}
              />
            ) : null}
            {links.instagram.map((name, i) => (
              <div key={name}>
                {i > 0 || links.telegram ? <Divider /> : null}
                <Row
                  before={
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-(--card-2) text-(--muted)">
                      <InstagramGlyph className="size-[19px]" />
                    </span>
                  }
                  title="Instagram"
                  subtitle={`@${name}`}
                  after={<Linked />}
                />
              </div>
            ))}
          </Card>
        ) : null}
      </div>
      {acting ? (
        <BottomSheet onClose={() => setActing(null)}>
          <SheetHeader
            title={addressTitle(t, acting)}
            text={addressText([acting.full])}
            onClose={() => setActing(null)}
          />
          <Row
            before={<IconBadge icon={Pencil} tone="slate" size={40} />}
            title={t('customerApp.address.edit')}
            onClick={() => {
              setEditing(acting);
              setActing(null);
            }}
          />
          {acting.main ? null : (
            <>
              <Divider />
              <Row
                before={<IconBadge icon={Star} tone="slate" size={40} />}
                title={t('customerApp.address.makeMain')}
                subtitle={t('customerApp.address.makeMainText')}
                onClick={() => void makeMain(acting)}
              />
            </>
          )}
          <Divider />
          <Row
            before={<IconBadge icon={Trash2} tone="slate" size={40} />}
            title={t('customerApp.address.remove')}
            onClick={() => {
              setActing(null);
              void remove(acting);
            }}
          />
        </BottomSheet>
      ) : null}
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
        <CompanyGroup title={catalog?.contact.name ?? t('customerApp.me.contact')} />
      </div>
      {lang.sheet}
    </div>
  );
}
