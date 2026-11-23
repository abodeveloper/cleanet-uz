import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useFormContext, useWatch } from 'react-hook-form';
import { Briefcase, Home, MapPin, Pencil, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { hasMapCoordinates, parseMapCoordinate } from '@/lib/map-utils';
import { customersApi, type CustomerSavedAddress } from '@/modules/customers/api/customers.api';
import { isApproxPin } from '@/modules/customers/pin-source';
import {
  addressHeadline,
  composeAddressDetails,
  parseAddressDetails,
  splitFullAddress,
  type AddressParts,
} from '@/modules/customers/address-details';
import { MapPickDialog } from './MapPickDialog';

const LABEL_ICON = { home: Home, work: Briefcase, other: MapPin } as const;

/**
 * Manzil maydonlari — buyurtma formasida ham, mijoz kartasida ham BIR XIL
 * nomda, shuning uchun blok ikkalasida ishlaydi.
 */
type AddressForm = {
  address: string;
  addressDetails: string;
  locationLat?: number;
  locationLng?: number;
  locationSource?: 'search' | 'map' | 'office';
};

/** OSM plitkasi — nuqta kichik rasm o'rtasida turadi (xarita yuklanmaydi). */
function tileOf(lat: number, lng: number, z = 16) {
  const n = 2 ** z;
  const xf = ((lng + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const yf = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const x = Math.floor(xf);
  const y = Math.floor(yf);
  return { url: `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, dx: (xf - x) * 256, dy: (yf - y) * 256 };
}

/**
 * «Qayerdan olib ketamiz?» — Kabinet uslubida: mijoz saqlagan manzillar
 * (bir bosishda), tanlangan manzil kartasi (kichik xarita, nuqta holati,
 * «Xaritada o'zgartirish»), podyezd · qavat · xonadon · mo'ljal alohida
 * maydonlarda. Bazaga avvalgidek BITTA `address_details` matni yoziladi —
 * haydovchi va chek shuni o'qiydi (`composeAddressDetails`).
 */
export function OrderAddressBlock({ customerId }: { customerId?: string | null }) {
  const { t } = useTranslation();
  const form = useFormContext<AddressForm>();
  const address = (useWatch({ control: form.control, name: 'address' }) as string | undefined) ?? '';
  const details = (useWatch({ control: form.control, name: 'addressDetails' }) as string | undefined) ?? '';
  const latRaw = useWatch({ control: form.control, name: 'locationLat' });
  const lngRaw = useWatch({ control: form.control, name: 'locationLng' });
  const source = useWatch({ control: form.control, name: 'locationSource' }) as string | undefined;
  const lat = parseMapCoordinate(latRaw as number | null | undefined);
  const lng = parseMapCoordinate(lngRaw as number | null | undefined);
  const hasPin = hasMapCoordinates(lat, lng);
  const [mapOpen, setMapOpen] = useState(false);
  const [editText, setEditText] = useState(false);
  const parts = parseAddressDetails(details);
  // Kabinet/bot yozgan to'liq matn («ko'cha · podyezd … · Mo'ljal») bitta
  // maydonda turgan bo'lsa — bir marta ko'cha va tafsilotga ajratiladi.
  useEffect(() => {
    if (!address.includes(' · ')) return;
    const split = splitFullAddress(address);
    form.setValue('address', split.address, { shouldDirty: true });
    form.setValue('addressDetails', [split.details, details].filter((x) => x.trim()).join(' · '), { shouldDirty: true });
    // Faqat matn shakli o'zgarganda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);

  const { data: saved = [] } = useQuery({
    queryKey: ['customers', customerId, 'saved-addresses'],
    queryFn: () => customersApi.savedAddresses(customerId!),
    enabled: Boolean(customerId),
    staleTime: 60_000,
  });

  const set = (name: 'address' | 'addressDetails', v: string) =>
    form.setValue(name, v, { shouldDirty: true, shouldValidate: true });
  const setPart = (key: keyof AddressParts, v: string) => set('addressDetails', composeAddressDetails({ ...parts, [key]: v }));
  const setPin = (p: { lat: number; lng: number }, src: 'map' | 'office') => {
    form.setValue('locationLat', p.lat, { shouldDirty: true });
    form.setValue('locationLng', p.lng, { shouldDirty: true });
    form.setValue('locationSource', src, { shouldDirty: true });
  };
  const pickSaved = (a: CustomerSavedAddress) => {
    set('address', a.address);
    set(
      'addressDetails',
      composeAddressDetails({
        entrance: a.entrance ?? '',
        floor: a.floor ?? '',
        apartment: a.apartment ?? '',
        landmark: a.landmark ?? '',
        rest: '',
      }),
    );
    // Mijoz Kabinetda O'ZI belgilagan nuqta — aniq joy.
    setPin(a.location, 'office');
  };
  const isPicked = (a: CustomerSavedAddress) =>
    hasPin && Math.abs(a.location.lat - (lat ?? 0)) < 1e-6 && Math.abs(a.location.lng - (lng ?? 0)) < 1e-6;
  const titleOf = (a: CustomerSavedAddress) =>
    a.label === 'home' ? t('operatorCall.addr.home') : a.label === 'work' ? t('operatorCall.addr.work') : a.name || t('operatorCall.addr.other');

  const head = addressHeadline(address);
  const tile = hasPin ? tileOf(lat!, lng!) : null;
  const preview = [address.trim(), details.trim()].filter(Boolean).join(' · ');

  return (
    <div className="space-y-4">
      {saved.length ? (
        <div className="flex flex-wrap gap-2">
          {saved.map((a) => {
            const Icon = LABEL_ICON[a.label];
            const on = isPicked(a);
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => pickSaved(a)}
                className={cn(
                  'inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm transition-colors',
                  on ? 'border-primary bg-primary/5 font-semibold ring-1 ring-primary' : 'border-border hover:bg-muted/50',
                )}
              >
                <Icon className="size-4" />
                {titleOf(a)}
                {on ? null : <span className="max-w-[12rem] truncate text-xs text-muted-foreground">{a.address}</span>}
              </button>
            );
          })}
          <span className="self-center text-xs text-muted-foreground">{t('operatorCall.addr.savedHint')}</span>
        </div>
      ) : null}

      {address || hasPin ? (
        <div className="flex items-center gap-3.5 rounded-2xl border border-border/70 bg-muted/25 p-3">
          <button
            type="button"
            onClick={() => setMapOpen(true)}
            aria-label={t('operatorCall.addr.changeOnMap')}
            className="relative h-[72px] w-24 shrink-0 overflow-hidden rounded-xl bg-[#e3ebe1]"
          >
            {tile ? (
              <img
                src={tile.url}
                alt=""
                className="pointer-events-none absolute max-w-none"
                style={{ width: 256, height: 256, left: 48 - tile.dx, top: 36 - tile.dy }}
              />
            ) : null}
            <span
              className={cn(
                'absolute left-1/2 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow',
                hasPin ? 'bg-primary' : 'bg-amber-500',
              )}
            />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold">{head.title || t('operatorCall.addr.noText')}</p>
            {head.sub ? <p className="truncate text-sm text-muted-foreground">{head.sub}</p> : null}
            <span
              className={cn(
                'mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                !hasPin
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                  : isApproxPin(source)
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
              )}
            >
              ● {!hasPin ? t('operatorCall.addr.noPin') : isApproxPin(source) ? t('operatorCall.addr.approx') : t('operatorCall.addr.exact')}
            </span>
          </div>
          <div className="flex shrink-0 flex-col gap-1.5">
            <Button type="button" variant="outline" size="sm" onClick={() => setMapOpen(true)}>
              {hasPin ? t('operatorCall.addr.changeOnMap') : t('operatorCall.addr.pickOnMap')}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditText((v) => !v)}>
              <Pencil className="size-3.5" />
              {t('operatorCall.addr.editText')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-amber-400 bg-amber-50/70 p-3.5 dark:bg-amber-500/10">
          <span className="flex size-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/20">
            <MapPin className="size-5" />
          </span>
          <span className="min-w-0 flex-1 text-sm text-amber-900 dark:text-amber-200">{t('operatorCall.addr.emptyHint')}</span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setEditText(true)}>
              {t('operatorCall.addr.typeText')}
            </Button>
            <Button type="button" size="sm" onClick={() => setMapOpen(true)}>
              <Plus className="size-4" />
              {t('operatorCall.addr.pickOnMap')}
            </Button>
          </div>
        </div>
      )}

      {/* Matn — faqat haydovchi o'qiydigan yozuv; qidiruv EMAS (u xarita
          oynasida). Ilgari bu yerda ikkinchi qidiruv ochilib, «topilmadi»
          taklifi bilan xarita bilan chalkashardi. */}
      {editText ? (
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t('operatorCall.addr.textLabel')}</span>
          <Input
            autoFocus
            value={address}
            maxLength={300}
            placeholder={t('customers.fields.addressPlaceholder')}
            onChange={(e) => set('address', e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setEditText(false);
              }
            }}
          />
          <span className="block text-xs text-muted-foreground">{t('operatorCall.addr.textHint')}</span>
        </label>
      ) : null}

      <div className="grid grid-cols-3 gap-2.5">
        {(['entrance', 'floor', 'apartment'] as const).map((k) => (
          <label key={k} className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t(`operatorCall.addr.${k}`)}</span>
            <Input value={parts[k]} inputMode="numeric" maxLength={10} onChange={(e) => setPart(k, e.target.value)} />
          </label>
        ))}
      </div>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-foreground">{t('operatorCall.addr.landmark')}</span>
        <Input
          value={parts.landmark}
          maxLength={150}
          placeholder={t('operatorCall.addr.landmarkPlaceholder')}
          onChange={(e) => setPart('landmark', e.target.value)}
        />
      </label>
      {parts.rest ? (
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t('operatorCall.addr.rest')}</span>
          <Input value={parts.rest} maxLength={200} onChange={(e) => setPart('rest', e.target.value)} />
        </label>
      ) : null}

      {preview ? (
        <p className="rounded-xl bg-muted/50 px-3.5 py-2.5 text-[13px] leading-relaxed text-muted-foreground">
          <b className="text-foreground">{t('operatorCall.addr.driverSees')}</b> {preview}
        </p>
      ) : null}

      {mapOpen ? (
        <MapPickDialog
          initial={hasPin ? { lat: lat!, lng: lng! } : null}
          onClose={() => setMapOpen(false)}
          onPick={(p) => {
            setPin(p, 'map');
            if (p.address) set('address', p.address);
            setMapOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
