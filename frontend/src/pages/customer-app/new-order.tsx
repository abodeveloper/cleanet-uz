import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import L from 'leaflet';
import { useSearchParams } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import { Check, Home, MapPin, Minus, Plus, Truck, X } from 'lucide-react';
import { configureLeafletIcons } from '@/lib/map-utils';
import { cn } from '@/lib/utils';
import { SceneIllustration } from '@/components/illustrations';
import { customerAppApi, type CustomerAppRequestWhen, type CustomerAppSavedAddress } from '@/modules/customer-app';
import { ADDRESS_ICON, AddressEditor, addressTitle, addressesKey } from './address-editor';
import { takeCalcDraft } from './calc-draft';
import { DecimalField, ServiceArt, parseSize } from './art';
import { useCatalog } from './info';
import { offersExpress, priceOf, estimateOf, type OrderType } from './order-type';
import { overviewKey } from './orders';
import { FriendGiftBanner, PromoBonusBanner, PromoCodeField } from './promo-box';
import { promoDiscount, promoRejectionOf, type CheckedPromo } from './promo-rules';
import { groupPrice, groupServices, joinVariants, variantLabel, type ServiceGroup } from './service-groups';
import { addressText } from '@/modules/customers/address-details';
import { Retry, dayLabel, haptic, money, useApp, useBackButton } from './shared';
import {
  Card,
  EmptyCard,
  FloatingAction,
  Hero,
  IconBadge,
  PrimaryButton,
  Reveal,
  ScreenSkeleton,
  SectionTitle,
} from './ui';
import { VariantSheet } from './variant-sheet';

configureLeafletIcons(L);

type Mode = 'workshop' | 'on_site';
type Point = { lat: number; lng: number };

/**
 * Buyurtma berish — botdagi savol-javobning BITTA ekrandagi shakli. Server
 * botdagi bilan AYNAN bir yo'ldan yozadi («Murojaatlar»), xizmat nomi
 * va narxini o'zi oladi — bu yerdan faqat tanlov ketadi.
 *
 * Hamma qadam ixtiyoriy (botdagidek): operator baribir qo'ng'iroq qilib
 * aniqlaydi. Talab qilinsa mijoz o'ylamay biror narsa tanlab o'tardi.
 */
export function NewOrderScreen() {
  const { t, webApp, locale, go, guest, signIn, canSignIn, family } = useApp();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  // «Xizmatlar» kartasidan ochilgan — orqaga ham o'sha ro'yxatga.
  const fromPrices = params.get('from') === 'prices';
  const back = useCallback(() => (fromPrices ? go('prices') : go()), [fromPrices, go]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [variants, setVariants] = useState<ServiceGroup | null>(null);
  useBackButton(back, !editorOpen);
  const { data, isError, refetch } = useCatalog();
  // Har ochilishda YANGIDAN: eski bo'sh kesh (manzil qo'shishdan oldin ochilgan
  // forma) bilan oldingi buyurtma manzili tanlanib qolardi.
  // Mehmonda saqlangan manzil yo'q (shaxsiy endpoint) — manzil shu so'rovda qoladi.
  const savedQ = useQuery({
    queryKey: addressesKey,
    queryFn: () => customerAppApi.addresses(),
    refetchOnMount: 'always',
    enabled: !guest,
  });
  const saved = savedQ.isFetchedAfterMount ? savedQ.data : undefined;

  // «Ishlarimiz» dan «Shunday buyurtma berish» — xizmat oldindan tanlanadi.
  const preset = params.get('service');
  // E'lon va maqola BUYUM haqida: havoladagi xizmat shu buyumning birortasi, xolos.
  // Turi ko'p bo'lsa o'zi belgilanmaydi — boshqa narxdagi tur ketib qolmasin, turlar oynasi ochiladi.
  const byItem = params.has('ann') || params.has('art');
  // E'londagi «Buyurtma berish» (Kabinet yoki bot tugmasi) — bosish natijaga yoziladi.
  const fromAnnouncement = params.get('ann');
  useEffect(() => {
    if (fromAnnouncement && /^[0-9a-f-]{36}$/i.test(fromAnnouncement)) {
      void customerAppApi.announcementSeen(fromAnnouncement, true);
    }
  }, [fromAnnouncement]);
  // Maqola ostidagi «Buyurtma berish» — murojaatga qaysi maqola ekani yoziladi.
  const fromArticle = params.get('art');
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  // Hisoblagichdan yoki AI suhbatidan — tanlangan buyumlar, soni va o'lchamlari (bir marta).
  const [calc] = useState(() => (params.get('from_calc') ? takeCalcDraft() : null));
  const [mode, setMode] = useState<Mode | null>(calc?.mode ?? null);
  const [wantedType, setWantedType] = useState<OrderType>(calc?.express ? 'express' : 'standard');
  const [when, setWhen] = useState<CustomerAppRequestWhen>(calc?.when ?? 'agree');
  const [comment, setComment] = useState(calc?.comment ?? '');
  // Aksiya SMS'iga rozilik — standartda BELGILANMAGAN: rozilikni mijozning o'zi beradi.
  const [promoSms, setPromoSms] = useState(false);
  const [promo, setPromo] = useState<CheckedPromo | null>(null);
  const [sizes, setSizes] = useState<Record<string, { w: string; l: string }[]>>(calc?.sizes ?? {});
  const [addons, setAddons] = useState<Record<string, string[]>>(calc?.addons ?? {});
  const [counts, setCounts] = useState<Record<string, string>>(calc?.counts ?? {});
  // O'lcham — HAR GILAMNING O'ZIDA: biri ma'lum, biri noma'lum bo'lishi mumkin (egasi,
  // 2026-12-01). Ilgari bitta «O'lchamini bilaman» hamma gilamga birdan qo'llanardi.
  // Qator ochiq — mijoz «O'lchamini yozish» ni bosgan yoki qiymat bor (hisoblagich, tahrir).
  const [opened, setOpened] = useState<Record<string, boolean[]>>({});
  const [serviceIds, setServiceIds] = useState<string[]>(calc?.serviceIds ?? (preset && !byItem ? [preset] : []));
  const [point, setPoint] = useState<Point | null>(null);
  const [address, setAddress] = useState('');
  const [addrKey, setAddrKey] = useState<string | null>(null);
  const addresses = overview?.addresses ?? [];
  // Savol faqat SMS yoqilgan korxonada, hali rozi bo'lmagan va voz kechmagan mijozga.
  const promoState = overview?.customer?.promoSms;
  const askPromo = Boolean(promoState && !promoState.consent && !promoState.optedOut);
  // Tahrir: so'rovning o'z qiymatlari bilan (faqat operator hali bog'lanmagan bo'lsa).
  const editId = params.get('edit');
  const editing = Boolean(editId && overview?.request?.id === editId && overview.request.canEdit);
  // Bonus va kod — faqat YANGI so'rovda (tahrir kodni o'zgartirmaydi; mehmonda
  // mijoz hali noma'lum — «birinchi buyurtma»ni bilib bo'lmaydi).
  const promoOn = !guest && !editing;
  const { data: offers } = useQuery({
    queryKey: ['customer-app', 'promo-bonus'],
    queryFn: () => customerAppApi.promoBonus(),
    enabled: promoOn,
    staleTime: 60_000,
  });
  const bonus = offers?.bonus ?? null;
  const friend = offers?.friend ?? null;
  const draft = editing ? overview!.request!.draft : undefined;
  const [draftSeeded, setDraftSeeded] = useState(false);
  if (draft && !draftSeeded) {
    setDraftSeeded(true);
    setMode(draft.fulfillmentMode);
    setWantedType(draft.orderType ?? 'standard');
    setServiceIds(draft.serviceIds);
    setSizes(
      Object.fromEntries(
        draft.items
          .filter((i) => i.sizes.length)
          .map((i) => [i.serviceId, i.sizes.map((z) => ({ w: String(z.w).replace('.', ','), l: String(z.l).replace('.', ',') }))]),
      ),
    );
    setCounts(Object.fromEntries(draft.items.filter((i) => i.count).map((i) => [i.serviceId, String(i.count)])));
    setAddons(Object.fromEntries(draft.items.map((i) => [i.serviceId, i.addonIds ?? []])));
    setWhen(draft.when);
    setComment(draft.comment ?? '');
    if (draft.addressText || draft.location) {
      setAddrKey('draft');
      setAddress(draft.addressText ?? '');
      setPoint(draft.location);
    }
  }
  // Mehmon xaritada belgilagan manzil — faqat shu so'rovda (saqlanmaydi).
  const [localAddr, setLocalAddr] = useState<{ text: string; location: Point | null } | null>(null);
  const draftAddress =
    localAddr ?? (draft?.addressText ? { text: draft.addressText, location: draft.location } : null);
  // Saqlangan manzil bo'lsa — birinchisi (Uy) oldindan tanlangan; bo'lmasa oldingi buyurtmadagi.
  if (addrKey === null && !editId && saved && (saved.length || addresses.length)) {
    if (saved.length) {
      setAddrKey(`s:${saved[0].id}`);
      setAddress(saved[0].full);
      setPoint(saved[0].location);
    } else {
      setAddrKey(addresses[0].key);
      setAddress(addresses[0].address);
      setPoint(addresses[0].location);
    }
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const both = Boolean(data && data.workshop.length > 0 && data.onSite.length > 0);
  // Bitta tur bo'lsa savol berilmaydi — u o'zi tanlangan.
  const presetMode: Mode | null =
    !data || !preset
      ? null
      : // Bir xizmat ikkala turda bo'lishi mumkin — «Joyida» ro'yxatidan bosilgani joyida ochilsin.
        params.get('mode') === 'on_site' && data.onSite.some((s) => s.id === preset)
        ? 'on_site'
        : data.workshop.some((s) => s.id === preset)
        ? 'workshop'
        : data.onSite.some((s) => s.id === preset)
          ? 'on_site'
          : null;
  const effectiveMode: Mode | null = !data
    ? null
    : (mode ??
      presetMode ??
      (both ? null : data.onSite.length && !data.workshop.length ? 'on_site' : 'workshop'));
  const services = !data ? [] : effectiveMode === 'on_site' ? data.onSite : data.workshop;
  const chosen = services.filter((s) => serviceIds.includes(s.id));
  const [itemOpened, setItemOpened] = useState(false);
  if (byItem && preset && !calc && data && !itemOpened) {
    setItemOpened(true);
    const g = groupServices(services).find((x) => x.services.some((s) => s.id === preset));
    if (g?.services.length === 1) setServiceIds([preset]);
    else if (g) setVariants(g);
  }
  // Tanlov saqlanadi, lekin tezkor bo'lmaydigan holatda (joyida, narxi yo'q) amal qilmaydi.
  const canExpress = offersExpress(effectiveMode, chosen);
  const orderType: OrderType = canExpress ? wantedType : 'standard';
  // Har xizmatning buyumlari: m² — har gilam o'lchami, dona/kg — soni.

  /** Nechta buyum (dona) — gilamda ham: o'lchamsiz ham «3 ta gilam» deyish mumkin. */
  const piecesOf = (id: string) => {
    const n = Math.round(parseSize(counts[id] ?? '') ?? 0);
    return n > 0 ? n : Math.max(1, (sizes[id] ?? []).length);
  };
  /** Har gilamga bitta qator — soni bo'yicha (tahrirda soni 3, o'lcham 1 bo'lishi mumkin). */
  const sizesOf = (id: string) =>
    Array.from({ length: piecesOf(id) }, (_, i) => sizes[id]?.[i] ?? { w: '', l: '' });
  const setPieces = (id: string, n: number) => {
    const v = Math.min(20, Math.max(1, n));
    setCounts((m) => ({ ...m, [id]: String(v) }));
    setSizes((m) => {
      const cur = m[id] ?? [];
      return { ...m, [id]: cur.length >= v ? cur.slice(0, v) : [...cur, ...Array.from({ length: v - cur.length }, () => ({ w: '', l: '' }))] };
    });
  };
  const rowOpen = (id: string, idx: number, r: { w: string; l: string }) =>
    Boolean(opened[id]?.[idx] || r.w || r.l);
  const setRowOpen = (id: string, idx: number, on: boolean) => {
    setOpened((m) => {
      const cur = [...(m[id] ?? [])];
      cur[idx] = on;
      return { ...m, [id]: cur };
    });
    if (!on) setSizes((m) => ({ ...m, [id]: sizesOf(id).map((x, k) => (k === idx ? { w: '', l: '' } : x)) }));
  };
  /** Gilamning hamma o'lchami ma'lummi — aks holda narx hisoblanmaydi (qisman narx — yolg'on). */
  const sizedRows = (id: string) =>
    sizesOf(id)
      .slice(0, piecesOf(id))
      .map((r) => ({ w: parseSize(r.w) ?? 0, l: parseSize(r.l) ?? 0 }))
      .filter((r) => r.w > 0 && r.l > 0);
  const qtyOf = (sv: (typeof chosen)[number]) =>
    sv.unit === 'sq_meter'
      ? sizedRows(sv.id).length === piecesOf(sv.id)
        ? sizedRows(sv.id).reduce((a, r) => a + r.w * r.l, 0)
        : 0
      : sv.unit === 'kg'
        ? (parseSize(counts[sv.id] ?? '') ?? 0)
        : piecesOf(sv.id);
  const sumOf = (sv: (typeof chosen)[number], type: OrderType) =>
    estimateOf(sv, type, addons[sv.id], qtyOf(sv), sv.unit === 'kg' ? 1 : piecesOf(sv.id));
  // Jami — faqat HAMMA narxli buyum hisoblansa: bittasi noma'lum bo'lsa jami kam chiqib aldardi.
  const estimateFor = (type: OrderType) =>
    chosen.every((sv) => !sv.rate || qtyOf(sv) > 0)
      ? chosen.reduce((sum, sv) => sum + sumOf(sv, type), 0)
      : 0;
  const estimate = estimateFor(orderType);
  // Kod qo'llansa taxminiy narx shu yerda kamayadi. Bonus / do'st sovg'asi
  // bor mijozda emas: chegirmalar qo'shilmaydi, qaysi biri foydaliroq —
  // yakuniy narxda server tanlaydi (bu yerda aytib bo'lmaydi).
  const discount = promo && !bonus && !friend ? promoDiscount(estimate, promo.promotion) : 0;
  const modeKey = effectiveMode ?? 'workshop';

  const submit = async () => {
    if (!effectiveMode) return;
    setError(null);
    // Mehmon — raqam FAQAT shu yerda so'raladi; forma to'ldirilganicha qoladi,
    // kirgach so'rov o'zi ketadi (qayta to'ldirish shart emas).
    if (guest) {
      // Eski Telegram raqam oynasini ochmaydi — ilovani yopish formani o'chirardi.
      if (canSignIn === false) {
        setError(t('customerApp.signIn.oldTelegram'));
        return;
      }
      setBusy(true);
      const ok = (await signIn?.()) ?? false;
      setBusy(false);
      if (!ok) {
        setError(t('customerApp.signIn.neededToSend'));
        return;
      }
    }
    setBusy(true);
    try {
      const payload = {
        fulfillmentMode: effectiveMode,
        ...(canExpress ? { orderType } : {}),
        serviceIds: serviceIds.filter((id) => services.some((s) => s.id === id)),
        location: point,
        addressText: address.trim() || null,
        when,
        comment: comment.trim().slice(0, 500) || null,
        // Miqdor so'rovning o'zida (xizmat yonida) — operator ham, mijoz ham ko'radi.
        items: chosen.map((sv) => ({
          ...(sv.addons?.some((a) => addons[sv.id]?.includes(a.id))
            ? { addonIds: sv.addons.filter((a) => addons[sv.id].includes(a.id)).map((a) => a.id) }
            : {}),
          ...(sv.unit === 'sq_meter'
            ? {
                serviceId: sv.id,
                count: piecesOf(sv.id),
                sizes: sizedRows(sv.id),
              }
            : sv.unit === 'kg'
              ? { serviceId: sv.id, count: Math.round(parseSize(counts[sv.id] ?? '') ?? 0) || undefined }
              : { serviceId: sv.id, count: piecesOf(sv.id) }),
        })),
      };
      if (editing && editId) await customerAppApi.updateRequest(editId, payload);
      else
        await customerAppApi.submitRequest({
          ...payload,
          // E'londagi «Buyurtma berish» dan ochilgan — murojaatga e'lon yoziladi.
          ...(fromAnnouncement && /^[0-9a-f-]{36}$/i.test(fromAnnouncement)
            ? { announcementId: fromAnnouncement }
            : {}),
          ...(fromArticle && /^[0-9a-f-]{36}$/i.test(fromArticle) ? { articleId: fromArticle } : {}),
          ...(askPromo && promoSms ? { promoSms: true } : {}),
          ...(promoOn && promo ? { promoCode: promo.code } : {}),
        });
      haptic(webApp, 'success');
      await qc.invalidateQueries({ queryKey: overviewKey(locale) });
      // Tahrirdan keyin — bosh sahifadagi yangilangan so'rov kartasiga.
      if (editing) go();
      else setSent(true);
    } catch (e) {
      haptic(webApp, 'error');
      const status = isAxiosError(e) ? e.response?.status : undefined;
      const code = isAxiosError(e)
        ? (e.response?.data as { code?: string } | undefined)?.code
        : undefined;
      // Kod tekshiruvdan keyin yaramay qoldi (oraliqda aksiya tugagan).
      const promoReason = promoRejectionOf(e);
      if (promoReason) setPromo(null);
      setError(
        promoReason
          ? t(`customerApp.newOrder.promo.rejection.${promoReason}`)
          : code === 'REQUEST_LOCKED'
          ? t('customerApp.newOrder.errorLocked')
          : code === 'OUTSIDE_SERVICE_AREA'
          ? t('customerApp.newOrder.errorOutsideArea')
          : status === 409
          ? t('customerApp.newOrder.errorPending')
          : status === 403
            ? t('customerApp.newOrder.errorDisabled')
            : t('customerApp.error'),
      );
    } finally {
      setBusy(false);
    }
  };

  if (sent) return <SentScreen />;
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  // Buyurtma qabul qilinmaydi yoki ochiq so'rov bor — forma ochilmaydi
  // (server ham rad etardi; mijoz to'ldirib bo'lgach bilmasin).
  if (overview && !editing && (!overview.ordering || overview.request)) {
    return (
      <div className="pb-16">
        <Hero className="pb-16">
          <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.newOrder.title')}</h1>
        </Hero>
        <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-4 px-4">
          {/* Holatga mos personaj: so'rov bor — garniturali operator (u qo'ng'iroq
              qiladi); qabul yopiq — oddiy rasm va korxonaga qo'ng'iroq. */}
          <EmptyCard
            scene={overview.request ? 'heroOperator' : 'empty'}
            title={overview.request ? t('customerApp.request.title') : t('customerApp.newOrder.closedTitle')}
            text={overview.request ? t('customerApp.newOrder.errorPending') : t('customerApp.newOrder.errorDisabled')}
            action={{ label: t('customerApp.newOrder.toHome'), onClick: () => go() }}
          />
        </div>
      </div>
    );
  }

  const toggle = (id: string) => {
    haptic(webApp, 'select');
    setServiceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  };

  const groups = groupServices(services);
  // Yana qo'shsa bo'ladigan buyum — hali tanlanmagan turi bori ham.
  const addable = groups.filter((g) => g.services.some((s) => !serviceIds.includes(s.id)));
  const pickGroup = (g: ServiceGroup) => {
    if (g.services.length === 1) return toggle(g.services[0].id);
    haptic(webApp, 'tap');
    setVariants(g);
  };

  return (
    <div className="pb-40">
      <Hero className="pb-16">
        <h1 className="text-[28px] font-extrabold tracking-tight">
          {editing ? t('customerApp.newOrder.editTitle') : t('customerApp.newOrder.title')}
        </h1>
        <p className="mt-1 text-[14px] text-white/85">
          {editing ? t('customerApp.newOrder.editSubtitle') : t('customerApp.newOrder.subtitle')}
        </p>
      </Hero>

      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-6 px-5">
        {/* Ikkalasi bo'lsa — do'st sovg'asi: mijoz aynan shuni kutib kelgan.
            Qo'shilmaydi; qaysi biri qo'llanishini server hal qiladi (foydalirog'i). */}
        {promoOn && (friend || bonus) ? (
          <Reveal>
            {friend ? <FriendGiftBanner t={t} friend={friend} /> : <PromoBonusBanner t={t} bonus={bonus!} />}
          </Reveal>
        ) : null}
        {both ? (
          <Reveal>
            <div className="grid grid-cols-2 gap-3.5">
              {(['workshop', 'on_site'] as const).map((m) => {
                const on = effectiveMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      haptic(webApp, 'select');
                      setMode(m);
                      // Shu turda ham bor buyumlar qoladi: hisoblagich yoki AI suhbatidan
                      // kelgan tanlov tur tanlanganda yo'qolardi (2026-12-07).
                      const fit = new Set((m === 'on_site' ? data!.onSite : data!.workshop).map((x) => x.id));
                      setServiceIds((ids) => ids.filter((id) => fit.has(id)));
                    }}
                    className={cn(
                      'ca-press relative flex flex-col items-start gap-2 rounded-[16px] bg-(--card) p-4 text-left shadow-(--shadow) transition-shadow',
                    )}
                    style={on ? { boxShadow: '0 0 0 2.5px var(--accent), var(--shadow)' } : undefined}
                  >
                    {on ? (
                      <span
                        className="ca-pop absolute right-3 top-3 flex size-6 items-center justify-center rounded-full text-white"
                        style={{ background: 'var(--accent)' }}
                      >
                        <Check className="size-3.5" strokeWidth={3} />
                      </span>
                    ) : null}
                    <IconBadge
                      icon={m === 'workshop' ? Truck : Home}
                      
                      size={46}
                    />
                    <span className="text-[15.5px] font-bold leading-tight">
                      {t(`customerApp.newOrder.mode.${m}`)}
                    </span>
                    <span className="text-[12.5px] leading-snug text-(--muted)">
                      {t(`customerApp.newOrder.modeHint.${m}`)}
                    </span>
                  </button>
                );
              })}
            </div>
          </Reveal>
        ) : null}

        {effectiveMode && services.length ? (
          <Reveal delay={60}>
            <SectionTitle>{t('customerApp.newOrder.servicesQ')}</SectionTitle>
            {groups.length > 1 ? (
              <p className="-mt-1.5 mb-2.5 px-1 text-[13px] text-(--muted)">{t('customerApp.newOrder.servicesMulti')}</p>
            ) : null}
            <div className="grid grid-cols-2 gap-2.5">
              {groups.map((g) => {
                const picked = g.services.filter((s) => serviceIds.includes(s.id));
                const on = picked.length > 0;
                const many = g.services.length > 1;
                const low = groupPrice(g);
                return (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => pickGroup(g)}
                    className="ca-press relative flex flex-col items-start rounded-[16px] bg-(--card) p-3.5 text-left shadow-(--shadow) transition-all"
                    style={on ? { boxShadow: '0 0 0 2.5px var(--accent), var(--shadow)' } : undefined}
                  >
                    {/* Belgi tanlanmagan kartada ham — bir nechtasini tanlash mumkinligi ko'rinsin. */}
                    {on ? (
                      <span
                        className="ca-pop absolute right-2.5 top-2.5 flex size-6 items-center justify-center rounded-full text-white"
                        style={{ background: 'var(--accent)' }}
                      >
                        <Check className="size-3.5" strokeWidth={3} />
                      </span>
                    ) : (
                      <span
                        className="absolute right-2.5 top-2.5 size-6 rounded-full"
                        style={{ boxShadow: 'inset 0 0 0 2px var(--line)' }}
                      />
                    )}
                    <ServiceArt name={g.name} kind={g.kind} size={46} />
                    <span className="mt-2 text-[15px] font-bold leading-tight">{g.name}</span>
                    {many ? (
                      <>
                        <span className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-(--muted)">
                          {on ? joinVariants(picked.map(variantLabel)) : t('customerApp.prices.variants', { count: g.services.length })}
                        </span>
                        {low && !on ? (
                          <span className="mt-0.5 text-[12.5px] text-(--muted)">
                            {low.from ? `${t('customerApp.prices.from')} ${low.price}` : low.price}
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <span className="mt-0.5 text-[12.5px] text-(--muted)">
                        {priceOf(g.services[0], orderType) ?? t('customerApp.prices.byAgreement')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </Reveal>
        ) : null}

        {chosen.length ? (
          <Reveal delay={90}>
            <SectionTitle>{t('customerApp.newOrder.itemsQ')}</SectionTitle>
            <div className="space-y-2.5">
              {chosen.map((sv) => (
                <Card key={sv.id} className="p-3.5">
                  <div className="flex items-center gap-2.5">
                    <ServiceArt name={sv.name} kind={sv.kind} size={40} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15.5px] font-bold">{sv.name}</span>
                      {/* Taxminiy narx — faqat hisoblab bo'lsa («≈ 0 so'm» ko'rsatilmaydi). */}
                      {sv.rate && qtyOf(sv) > 0 ? (
                        <span className="block text-[12.5px] font-semibold tabular-nums text-(--muted)">
                          ≈ {money(t, Math.round(sumOf(sv, orderType)))}
                        </span>
                      ) : null}
                    </span>
                    {sv.unit === 'kg' ? null : (
                      <Stepper
                        value={piecesOf(sv.id)}
                        onChange={(n) => {
                          haptic(webApp, 'tap');
                          setPieces(sv.id, n);
                        }}
                        label={t('customerApp.calc.pieces')}
                      />
                    )}
                  </div>
                  {sv.unit === 'kg' ? (
                    <div className="mt-3">
                      <DecimalField
                        label={t('customerApp.calc.weight')}
                        value={counts[sv.id] ?? ''}
                        suffix={t('customerApp.calc.kgUnit')}
                        onChange={(v) => setCounts((m) => ({ ...m, [sv.id]: v }))}
                      />
                    </div>
                  ) : null}
                  {sv.unit === 'sq_meter' ? (
                    <div className="mt-3 divide-y divide-(--line) border-t border-(--line)">
                      {sizesOf(sv.id)
                        .slice(0, piecesOf(sv.id))
                        .map((r, idx) => (
                          <div key={idx} className="flex min-h-[52px] items-center gap-2 py-2">
                            {piecesOf(sv.id) > 1 ? (
                              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-(--card-2) text-[12px] font-bold text-(--muted)">
                                {idx + 1}
                              </span>
                            ) : null}
                            {rowOpen(sv.id, idx, r) ? (
                              <>
                                <div className="grid flex-1 grid-cols-2 gap-2">
                                  <DecimalField
                                    label={t('customerApp.calc.width')}
                                    value={r.w}
                                    suffix={t('customerApp.calc.meter')}
                                    onChange={(v) => setSizes((m) => ({ ...m, [sv.id]: sizesOf(sv.id).map((x, k) => (k === idx ? { ...x, w: v } : x)) }))}
                                  />
                                  <DecimalField
                                    label={t('customerApp.calc.length')}
                                    value={r.l}
                                    suffix={t('customerApp.calc.meter')}
                                    onChange={(v) => setSizes((m) => ({ ...m, [sv.id]: sizesOf(sv.id).map((x, k) => (k === idx ? { ...x, l: v } : x)) }))}
                                  />
                                </div>
                                <button
                                  type="button"
                                  aria-label={t('customerApp.newOrder.sizeClear')}
                                  onClick={() => setRowOpen(sv.id, idx, false)}
                                  className="ca-press flex size-9 shrink-0 items-center justify-center rounded-[10px] text-(--muted)"
                                >
                                  <X className="size-4" />
                                </button>
                              </>
                            ) : (
                              <>
                                <span className="flex-1 text-[14px] text-(--muted)">{t('customerApp.newOrder.sizeUnknown')}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    haptic(webApp, 'tap');
                                    setRowOpen(sv.id, idx, true);
                                  }}
                                  className="ca-press shrink-0 rounded-[10px] px-2.5 py-1.5 text-[13.5px] font-bold text-(--accent)"
                                >
                                  {t('customerApp.newOrder.sizeAdd')}
                                </button>
                              </>
                            )}
                          </div>
                        ))}
                    </div>
                  ) : null}
                  {sv.addons?.length ? (
                    <div className="mt-2 space-y-1 border-t border-(--line) pt-2">
                      {sv.addons.map((a) => {
                        const on = addons[sv.id]?.includes(a.id) ?? false;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            role="checkbox"
                            aria-checked={on}
                            onClick={() => {
                              haptic(webApp, 'select');
                              setAddons((m) => {
                                const cur = m[sv.id] ?? [];
                                return { ...m, [sv.id]: on ? cur.filter((x) => x !== a.id) : [...cur, a.id] };
                              });
                            }}
                            className="ca-press flex min-h-11 w-full items-center gap-2.5 text-left"
                          >
                            <span
                              className="flex size-[22px] shrink-0 items-center justify-center rounded-[7px] text-white"
                              style={on ? { background: 'var(--accent)' } : { boxShadow: 'inset 0 0 0 2px var(--line)' }}
                            >
                              {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                            </span>
                            <span className="flex-1 text-[14.5px] font-semibold">{a.name}</span>
                            <span className="text-[13px] tabular-nums text-(--muted)">+{a.price}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </Card>
              ))}
              {/* Boshqa buyum turi shu yerdan ham qo'shiladi — tepaga qaytish shart emas. */}
              {addable.length ? (
                <div className="flex flex-wrap gap-2">
                  {addable.map((g) => (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => pickGroup(g)}
                      className="ca-press inline-flex items-center gap-1.5 rounded-[12px] px-3 py-2 text-[13.5px] font-bold text-(--accent)"
                      style={{ background: 'var(--accent-soft)' }}
                    >
                      <Plus className="size-4" />
                      {g.name}
                    </button>
                  ))}
                </div>
              ) : null}
              {canExpress ? (
                <OrderTypeChoice
                  value={orderType}
                  onChange={(v) => {
                    haptic(webApp, 'select');
                    setWantedType(v);
                  }}
                  leadDays={data.leadDays}
                  // Jami ma'lum bo'lsa — jami, aks holda bitta buyumning birlik narxi.
                  priceFor={(v) =>
                    estimateFor(v) > 0
                      ? `≈ ${money(t, Math.round(estimateFor(v)))}`
                      : chosen.length === 1
                        ? priceOf(chosen[0], v)
                        : null
                  }
                />
              ) : null}
              {estimate > 0 ? (
                <div className="rounded-[14px] px-4 py-3" style={{ background: 'var(--accent-soft)' }}>
                  {discount > 0 ? (
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px] font-semibold text-[#16a34a]">
                      <span>
                        {t('customerApp.newOrder.promo.title')} <span className="tracking-wide">{promo?.code}</span>
                      </span>
                      <span className="tabular-nums">−{money(t, discount)}</span>
                    </div>
                  ) : null}
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[14px] font-semibold">{t('customerApp.newOrder.estimate')}</span>
                    <span className="text-right">
                      {discount > 0 ? (
                        <s className="mr-1.5 text-[13px] tabular-nums text-(--muted)">{money(t, Math.round(estimate))}</s>
                      ) : null}
                      <span className="text-[20px] font-extrabold tabular-nums text-(--accent)">
                        ≈ {money(t, Math.round(estimate) - discount)}
                      </span>
                    </span>
                  </div>
                </div>
              ) : null}
              {estimate > 0 ? <p className="px-1 text-[12px] leading-snug text-(--muted)">{t('customerApp.calc.note')}</p> : null}
            </div>
          </Reveal>
        ) : null}

        {effectiveMode ? (
          <>
            <Reveal delay={120}>
              <SectionTitle>{t(`customerApp.newOrder.placeQ.${modeKey}`)}</SectionTitle>
              <AddressChooser
                saved={saved ?? []}
                previous={saved && !saved.length ? addresses : []}
                selected={addrKey}
                draftAddress={draftAddress}
                onPick={(key, text, p) => {
                  haptic(webApp, 'select');
                  setAddrKey(key);
                  setAddress(text);
                  setPoint(p);
                }}
                onAdd={() => setEditorOpen(true)}
              />
            </Reveal>

            <Reveal delay={160}>
              <SectionTitle>{t(`customerApp.newOrder.whenQ.${modeKey}`)}</SectionTitle>
              {/* Kun kartalari — sanasi bilan («Bugun · 2-dekabr»): uch so'zli tugmalar qatori
                  birinchi marta buyurtma berayotganga tushunarsiz edi (egasi, 2026-12-01).
                  Bo'lmaydigan kun (dam olish, bayram, ish vaqti tugagan) kartasi YO'Q — bot
                  «Qachon?» qadami bilan bir qoida (`customerSchedule`). */}
              <div className="grid grid-cols-3 gap-2">
                {(['today', 'tomorrow', 'agree'] as const)
                  .filter(
                    (w) =>
                      (w !== 'today' || data.pickup?.canToday !== false) &&
                      (w !== 'tomorrow' || data.pickup?.canTomorrow !== false),
                  )
                  .map((w) => {
                    const on = when === w;
                    const sub =
                      w === 'agree'
                        ? t('customerApp.newOrder.whenAgreeHint')
                        : dayLabel(new Date(Date.now() + (w === 'tomorrow' ? 86_400_000 : 0)).toISOString(), locale);
                    return (
                      <button
                        key={w}
                        type="button"
                        onClick={() => {
                          haptic(webApp, 'select');
                          setWhen(w);
                        }}
                        className={cn(
                          'ca-press flex flex-col items-start justify-start rounded-[16px] border-2 bg-(--card) px-3 py-2.5 text-left',
                          on ? 'border-(--accent)' : 'border-transparent shadow-(--shadow)',
                        )}
                      >
                        <span className="text-[15px] font-extrabold" style={on ? { color: 'var(--accent)' } : undefined}>
                          {t(`customerApp.newOrder.when.${w}`)}
                        </span>
                        <span className="mt-0.5 text-[12px] leading-snug text-(--muted)">{sub}</span>
                      </button>
                    );
                  })}
              </div>
              {data.pickup?.note ? (
                <p className="mt-2 px-1 text-[13px] text-(--muted)">{data.pickup.note}</p>
              ) : null}
            </Reveal>

            <Reveal delay={200}>
              <SectionTitle>{t('customerApp.newOrder.commentQ')}</SectionTitle>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value.slice(0, 500))}
                rows={3}
                placeholder={t('customerApp.newOrder.commentPlaceholder')}
                className="w-full resize-none rounded-[16px] bg-(--card) px-4 py-3.5 text-[15px] shadow-(--shadow) outline-none placeholder:text-(--muted)"
              />
            </Reveal>

            {promoOn ? (
              <Reveal delay={220}>
                <PromoCodeField t={t} value={promo} onChange={setPromo} hasBonus={Boolean(bonus || friend)} discount={discount} estimate={estimate} />
              </Reveal>
            ) : null}

            {askPromo && !editing ? (
              <Reveal delay={240}>
                <label className="flex cursor-pointer items-start gap-3 rounded-[16px] bg-(--card) px-4 py-3.5 shadow-(--shadow)">
                  <input
                    type="checkbox"
                    checked={promoSms}
                    onChange={(e) => setPromoSms(e.target.checked)}
                    className="mt-0.5 size-5 shrink-0 accent-(--accent)"
                  />
                  <span className="text-[14px] leading-snug">
                    {t('customerApp.newOrder.promoSms')}
                    <span className="mt-0.5 block text-[12.5px] text-(--muted)">{t('customerApp.newOrder.promoSmsHint')}</span>
                  </span>
                </label>
              </Reveal>
            ) : null}
          </>
        ) : null}
      </div>

      <FloatingAction>
        {error ? <p className="mb-2 text-center text-[13.5px] text-[#f43f5e]">{error}</p> : null}
        <PrimaryButton busy={busy} disabled={!effectiveMode} onClick={() => void submit()}>
          {editing ? t('customerApp.newOrder.saveEdit') : t('customerApp.newOrder.submit')}
        </PrimaryButton>
        <p className="mt-2 text-center text-[12px] text-(--muted)">
          {t('customerApp.newOrder.submitHint')}
        </p>
      </FloatingAction>
      {variants ? (
        <VariantSheet
          group={variants}
          orderType={orderType}
          selected={serviceIds}
          onPick={toggle}
          onClose={() => setVariants(null)}
        />
      ) : null}
      {editorOpen ? (
        <AddressEditor
          local={guest || family}
          onClose={() => setEditorOpen(false)}
          onDone={(a) => {
            setEditorOpen(false);
            if (a.id === 'local') setLocalAddr({ text: a.full, location: a.location });
            setAddrKey(a.id === 'local' ? 'draft' : `s:${a.id}`);
            setAddress(a.full);
            setPoint(a.location);
          }}
        />
      ) : null}
    </div>
  );
}


/** Standart yoki tezkor — muddati va narxi yonma-yon, farqi bir qarashda ko'rinsin. */
function OrderTypeChoice({
  value,
  onChange,
  leadDays,
  priceFor,
}: {
  value: OrderType;
  onChange: (v: OrderType) => void;
  leadDays?: { standard: number | null; express: number | null };
  priceFor: (v: OrderType) => string | null;
}) {
  const { t } = useApp();
  // Kun faqat tezkor HAQIQATAN tezroq bo'lsa yoziladi — bir xil kun tanlovni ma'nosiz qilardi.
  const faster = leadDays?.standard != null && leadDays.express != null && leadDays.express < leadDays.standard;
  return (
    <div className="pt-3.5">
      <SectionTitle>{t('customerApp.newOrder.typeQ')}</SectionTitle>
      <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label={t('customerApp.newOrder.typeQ')}>
        {(['standard', 'express'] as const).map((v) => {
          const on = value === v;
          const days = faster ? leadDays![v]! : null;
          const price = priceFor(v);
          return (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(v)}
              className={cn(
                'ca-press flex flex-col items-start rounded-[16px] border-2 bg-(--card) px-3.5 py-3 text-left',
                on ? 'border-(--accent)' : 'border-transparent shadow-(--shadow)',
              )}
            >
              <span className="text-[15px] font-extrabold" style={on ? { color: 'var(--accent)' } : undefined}>
                {t(`customerApp.newOrder.type.${v}`)}
              </span>
              {days != null ? (
                <span className="mt-0.5 text-[12.5px] leading-snug text-(--muted)">
                  {days === 0 ? t('customerApp.newOrder.typeSameDay') : t('customerApp.newOrder.typeDays', { days })}
                </span>
              ) : null}
              {price ? <span className="mt-1.5 text-[14px] font-bold tabular-nums">{price}</span> : null}
            </button>
          );
        })}
      </div>
      <p className="mt-2 px-1 text-[12px] leading-snug text-(--muted)">
        {t(faster ? 'customerApp.newOrder.typeHintDays' : 'customerApp.newOrder.typeHint')}
      </p>
    </div>
  );
}

/** Soni — «− 2 +». Gilamda ham: o'lchamni bilmasa ham nechta ekanini aytadi. */
function Stepper({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-[14px] bg-(--card-2) p-1">
      <button
        type="button"
        aria-label="−"
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        className="ca-press flex size-9 items-center justify-center rounded-[11px] bg-(--card) text-(--text) shadow-sm disabled:opacity-40"
      >
        <Minus className="size-4" />
      </button>
      <span className="min-w-[3.25rem] text-center text-[15px] font-extrabold tabular-nums">
        {value} <span className="text-[12px] font-semibold text-(--muted)">{label}</span>
      </span>
      <button
        type="button"
        aria-label="+"
        disabled={value >= 20}
        onClick={() => onChange(value + 1)}
        className="ca-press flex size-9 items-center justify-center rounded-[11px] bg-(--card) text-(--accent) shadow-sm disabled:opacity-40"
      >
        <Plus className="size-4" />
      </button>
    </span>
  );
}
function SentScreen() {
  const { t, go } = useApp();
  return (
    <div className="ca-center flex flex-col items-center justify-center px-8 pb-28 text-center">
      {/* Operator qo'ng'iroq qiladi — garniturali personaj (emoji emas). */}
      <SceneIllustration scene="heroOperator" blob={false} className="ca-pop w-full max-w-[260px]" />
      <h1 className="mt-4 text-[26px] font-extrabold tracking-tight">{t('customerApp.newOrder.sentTitle')}</h1>
      <p className="mt-2 text-[15.5px] text-(--muted)">{t('customerApp.newOrder.sentText')}</p>
      <FloatingAction>
        <PrimaryButton onClick={() => go()}>{t('customerApp.newOrder.toHome')}</PrimaryButton>
      </FloatingAction>
    </div>
  );
}

/**
 * Manzil tanlovi — saqlangan manzillar (Uy, Ishxona…) bir bosishda, yangisi
 * xaritada (`AddressEditor`). Saqlangan yo'q bo'lsa — oldingi buyurtmadagi
 * manzillar va «Manzilni xaritada belgilash».
 */
function AddressChooser({
  saved,
  previous,
  selected,
  draftAddress,
  onPick,
  onAdd,
}: {
  saved: CustomerAppSavedAddress[];
  previous: { key: string; kind?: 'home' | 'previous'; address: string; location: Point | null }[];
  selected: string | null;
  draftAddress: { text: string; location: Point | null } | null;
  onPick: (key: string, text: string, point: Point | null) => void;
  onAdd: () => void;
}) {
  const { t } = useApp();
  const option = (key: string, title: string, sub: string, Icon: typeof MapPin, p: Point | null, text: string) => {
    const on = selected === key;
    return (
      <button
        key={key}
        type="button"
        onClick={() => onPick(key, text, p)}
        className="ca-press flex w-full items-center gap-3 rounded-[14px] bg-(--card) p-3 text-left shadow-(--shadow)"
        style={on ? { boxShadow: '0 0 0 2.5px var(--accent), var(--shadow)' } : undefined}
      >
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-[12px]"
          style={on ? { background: 'var(--accent)', color: '#fff' } : { background: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <Icon className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-bold">{title}</span>
          <span className="block text-[12.5px] leading-snug text-(--muted)">{addressText([sub])}</span>
        </span>
      </button>
    );
  };
  return (
    <div className="space-y-2">
      {draftAddress ? option('draft', t('customerApp.address.title'), draftAddress.text, MapPin, draftAddress.location, draftAddress.text) : null}
      {saved.map((a) => option(`s:${a.id}`, addressTitle(t, a), a.full, ADDRESS_ICON[a.label], a.location, a.full))}
      {previous.map((a) =>
        option(a.key, a.kind === 'home' ? t('customerApp.addresses.home') : t('customerApp.addresses.previous'), a.address, MapPin, a.location, a.address),
      )}
      <button
        type="button"
        onClick={onAdd}
        className="ca-press flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-dashed text-[14.5px] font-bold text-(--accent)"
        style={{ borderColor: 'color-mix(in srgb, var(--accent) 45%, transparent)', background: 'var(--card)' }}
      >
        <Plus className="size-[18px]" />
        {saved.length || previous.length ? t('customerApp.address.add') : t('customerApp.address.pickOnMap')}
      </button>
    </div>
  );
}
