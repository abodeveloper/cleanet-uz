import { useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { MapPin, MoreHorizontal, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/common';
import { OrderAddressBlock } from '@/components/orders/address/OrderAddressBlock';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import { buildMapLink } from '@/lib/map-utils';
import { cn } from '@/lib/utils';
import { useCustomerAddressActions, useCustomerAddresses } from '@/modules/customers';
import {
  addressText,
  composeAddressDetails,
  osmTileOf,
  parseAddressDetails,
} from '@/modules/customers/address-details';
import type { CustomerSavedAddress } from '@/modules/customers/api/customers.api';

const K = 'customers.addresses';
const LIMIT = 10;
type T = (key: string) => string;

/** «Uy», «Ishxona» yoki o'z nomi; nomsizida nom yozilmaydi. */
const titleOf = (a: CustomerSavedAddress, t: T) =>
  a.label === 'home'
    ? t('operatorCall.addr.home')
    : a.label === 'work'
      ? t('operatorCall.addr.work')
      : a.name || null;

/**
 * «Manzillari» — mijoz ilovasidagi «Manzillarim» ning O'ZI (egasi tasdiqlagan
 * maket, 2026-12-25). Ilgari sahifada bitta karta manzili, ilovada alohida
 * ro'yxat turar, xodim va mijoz ikki xil joyni ko'rardi.
 */
export function CustomerAddressesCard({
  customerId,
  canEdit,
}: {
  customerId: string;
  canEdit: boolean;
}) {
  const { t } = useTranslation();
  const { data } = useCustomerAddresses(customerId);
  const { makeMain, remove } = useCustomerAddressActions(customerId);
  const [editing, setEditing] = useState<CustomerSavedAddress | 'new' | null>(null);
  const [removing, setRemoving] = useState<CustomerSavedAddress | null>(null);

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex min-h-9 items-center gap-3">
        <h2 className="min-w-0 flex-1 font-semibold">{t(`${K}.title`)}</h2>
        {canEdit && data && data.length < LIMIT ? (
          <Button
            variant="ghost"
            className="-mr-3 h-11 text-emerald-800 dark:text-emerald-300"
            onClick={() => setEditing('new')}
          >
            <Plus className="size-4" />
            {t(`${K}.add`)}
          </Button>
        ) : null}
      </div>
      {data?.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">{t(`${K}.empty`)}</p>
      ) : (
        <ul className="divide-y divide-border/60">
          {(data ?? []).map((a) => {
            const title = titleOf(a, t);
            const text = addressText([a.full]);
            return (
              <li key={a.id} className="flex items-start gap-3 py-3 first:pt-2 last:pb-0">
                <MapThumb location={a.location} exact={a.exact} />
                <div className="min-w-0 flex-1 text-sm">
                  {title || a.main ? (
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold">
                      {title}
                      {a.main ? (
                        <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                          {t(`${K}.main`)}
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                  <p className="break-words">{text || t('operatorCall.addr.noText')}</p>
                  <p
                    className={cn(
                      'text-xs',
                      a.location && a.exact
                        ? 'text-emerald-800 dark:text-emerald-300'
                        : 'text-amber-700 dark:text-amber-400',
                    )}
                  >
                    {t(
                      !a.location
                        ? 'operatorCall.addr.noPin'
                        : a.exact
                          ? 'operatorCall.addr.exact'
                          : `${K}.approx`,
                    )}
                  </p>
                </div>
                {canEdit ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="-mr-2 size-11 shrink-0"
                        aria-label={`${title ?? a.address}: ${t('common.fields.actions')}`}
                      >
                        <MoreHorizontal className="size-5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      <DropdownMenuItem className="min-h-10" onSelect={() => setEditing(a)}>
                        <Pencil className="size-4" />
                        {t('common.actions.edit')}
                      </DropdownMenuItem>
                      {a.main ? null : (
                        <DropdownMenuItem
                          className="min-h-10"
                          onSelect={() => makeMain.mutate(a.id)}
                        >
                          <Star className="size-4" />
                          {t(`${K}.makeMain`)}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        className="min-h-10 text-destructive focus:text-destructive"
                        onSelect={() => setRemoving(a)}
                      >
                        <Trash2 className="size-4" />
                        {t('common.actions.delete')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {editing ? (
        <AddressDialog
          customerId={customerId}
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => (!o ? setRemoving(null) : undefined)}
        title={t(`${K}.removeTitle`)}
        description={t(`${K}.removeText`)}
        isLoading={remove.isPending}
        onConfirm={() =>
          removing
            ? remove.mutate(removing.id, { onSuccess: () => setRemoving(null) })
            : undefined
        }
      />
    </Card>
  );
}

/** Kichik xarita — bosilsa xarita ilovasi ochiladi. */
function MapThumb({
  location,
  exact,
}: {
  location: CustomerSavedAddress['location'];
  exact: boolean;
}) {
  const { t } = useTranslation();
  const box = 'relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted sm:size-[4.5rem]';
  if (!location)
    return (
      <span className={cn(box, 'flex items-center justify-center text-muted-foreground')}>
        <MapPin className="size-5" />
      </span>
    );
  const tile = osmTileOf(location.lat, location.lng);
  return (
    <a
      href={buildMapLink(location.lat, location.lng)}
      target="_blank"
      rel="noreferrer"
      aria-label={t('customers.location.openInMaps')}
      className={box}
    >
      <img
        src={tile.url}
        alt=""
        className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
        style={{ width: 256, height: 256, marginLeft: -tile.dx, marginTop: -tile.dy }}
      />
      <span
        aria-hidden
        className={cn(
          'absolute left-1/2 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow',
          exact ? 'bg-primary' : 'bg-amber-500',
        )}
      />
    </a>
  );
}

type FormValues = {
  address: string;
  addressDetails: string;
  locationLat?: number;
  locationLng?: number;
  locationSource?: 'search' | 'map' | 'office';
};

/** Manzil maydonlari — buyurtma formasidagi blokning o'zi, ustiga nomi. */
function AddressDialog({
  customerId,
  initial,
  onClose,
}: {
  customerId: string;
  initial: CustomerSavedAddress | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { save } = useCustomerAddressActions(customerId);
  const [label, setLabel] = useState<CustomerSavedAddress['label']>(initial?.label ?? 'home');
  const [name, setName] = useState(initial?.name ?? '');
  const form = useForm<FormValues>({
    defaultValues: {
      address: initial?.address ?? '',
      addressDetails: composeAddressDetails({
        entrance: initial?.entrance ?? '',
        floor: initial?.floor ?? '',
        apartment: initial?.apartment ?? '',
        landmark: initial?.landmark ?? '',
        rest: '',
      }),
      locationLat: initial?.location?.lat,
      locationLng: initial?.location?.lng,
      locationSource: initial?.location ? (initial.exact ? 'office' : 'map') : undefined,
    },
  });
  const [missing, setMissing] = useState(false);

  const submit = form.handleSubmit((v) => {
    if (!v.address.trim()) return setMissing(true);
    const d = parseAddressDetails(v.addressDetails);
    const hasPin = v.locationLat != null && v.locationLng != null;
    save.mutate(
      {
        addressId: initial?.id,
        input: {
          label,
          name: label === 'other' ? name.trim() || null : null,
          address: v.address.trim(),
          lat: hasPin ? v.locationLat! : null,
          lng: hasPin ? v.locationLng! : null,
          pinSource: hasPin ? (v.locationSource ?? 'map') : null,
          entrance: d.entrance || null,
          floor: d.floor || null,
          apartment: d.apartment || null,
          landmark: [d.rest, d.landmark].filter(Boolean).join(', ') || null,
        },
      },
      { onSuccess: onClose },
    );
  });

  return (
    <Dialog open onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(initial ? `${K}.editTitle` : `${K}.addTitle`)}</DialogTitle>
        </DialogHeader>
        <FormProvider {...form}>
          <form onSubmit={(e) => void submit(e)} className="contents">
            <DialogBody className="grid gap-4">
              <div role="radiogroup" aria-label={t(`${K}.name`)} className="flex gap-2">
                {(['home', 'work', 'other'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    role="radio"
                    aria-checked={label === l}
                    onClick={() => setLabel(l)}
                    className={cn(
                      'min-h-11 flex-1 rounded-md border px-3 text-sm font-medium',
                      label === l
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-card hover:bg-muted/50',
                    )}
                  >
                    {t(l === 'other' ? `${K}.otherName` : `operatorCall.addr.${l}`)}
                  </button>
                ))}
              </div>
              {label === 'other' ? (
                <Input
                  value={name}
                  maxLength={40}
                  onChange={(e) => setName(e.target.value)}
                  aria-label={t(`${K}.name`)}
                  placeholder={t(`${K}.namePlaceholder`)}
                />
              ) : null}
              <OrderAddressBlock />
              {missing ? (
                <p role="alert" className="text-sm text-destructive">
                  {t(`${K}.needText`)}
                </p>
              ) : null}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t('common.actions.cancel')}
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {t('common.actions.save')}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
