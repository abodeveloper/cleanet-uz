import { useEffect, useId, useRef, useState } from 'react';
import {
  useFormContext,
  useWatch,
  type FieldValues,
  type Path,
  type PathValue,
} from 'react-hook-form';
import { Check, Loader2, MapPin, Search, X } from 'lucide-react';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useAddressSuggestions } from '@/hooks/useAddressSuggestions';
import {
  formatGeocodeHit,
  type GeocodeResult,
} from '@/lib/geocode';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';

type AddressAutocompleteFieldProps<T extends FieldValues> = {
  name?: Path<T>;
  latName?: Path<T>;
  lngName?: Path<T>;
  /** Nuqta manbasi yoziladigan maydon (`pin-source.ts`). */
  sourceName?: Path<T>;
  label: string;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
};

/**
 * Zamonaviy manzil qidiruvi (Google Places / Yandex uslubi):
 * bitta qator, chapda qidiruv ikonkasi, pastda soyali takliflar.
 */
export function AddressAutocompleteField<T extends FieldValues>({
  name = 'address' as Path<T>,
  latName = 'locationLat' as Path<T>,
  lngName = 'locationLng' as Path<T>,
  sourceName = 'locationSource' as Path<T>,
  label,
  placeholder,
  className,
  disabled,
}: AddressAutocompleteFieldProps<T>) {
  const { t } = useTranslation();
  const form = useFormContext<T>();
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [lockedQuery, setLockedQuery] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  /** Matn tahrirlandi, ANIQ nuqta esa joyida qoldi — buni aytib turamiz. */
  const [pinKept, setPinKept] = useState(false);
  /** Oxirgi o'zgarish klaviaturadan — «tashqaridan keldi» deb qulflamaslik. */
  const typedRef = useRef(false);

  const address = useWatch({ control: form.control, name }) as string | undefined;
  const lat = useWatch({ control: form.control, name: latName }) as
    | number
    | null
    | undefined;
  const lng = useWatch({ control: form.control, name: lngName }) as
    | number
    | null
    | undefined;
  const hasPin = lat != null && lng != null && !Number.isNaN(lat) && !Number.isNaN(lng);
  const source = useWatch({ control: form.control, name: sourceName }) as
    | string
    | undefined;
  const setSource = (next: 'search' | undefined) =>
    form.setValue(sourceName, next as PathValue<T, Path<T>>, { shouldDirty: true });

  const { suggestions, searching, clear } = useAddressSuggestions(address ?? '', {
    enabled: !disabled && open && !pinned,
    skipQuery: lockedQuery,
  });

  // Xaritadan belgilanganda manzil tashqaridan keladi — qidiruvni qayta ochmaslik.
  useEffect(() => {
    const typed = typedRef.current;
    typedRef.current = false;
    // Odam yozyapti (aniq nuqta joyida qolgan) — qidiruv ochiq qolsin.
    if (!hasPin || typed) return;
    setPinned(true);
    setOpen(false);
    const trimmed = address?.trim();
    if (trimmed) setLockedQuery(trimmed);
  }, [hasPin, address]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setActiveIdx(-1);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  useEffect(() => {
    setActiveIdx(-1);
  }, [suggestions]);

  const pick = (hit: GeocodeResult) => {
    const labelParts = formatGeocodeHit(hit.displayName);
    form.setValue(name, labelParts.shortAddress as PathValue<T, Path<T>>, {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue(latName, hit.lat as PathValue<T, Path<T>>, { shouldDirty: true });
    form.setValue(lngName, hit.lng as PathValue<T, Path<T>>, { shouldDirty: true });
    // Qidiruv ko'cha yoki mahallani topadi — nuqta TAXMINIY (uyning o'zi emas).
    setSource('search');
    setPinKept(false);
    setLockedQuery(labelParts.shortAddress.trim());
    setPinned(true);
    clear();
    setOpen(false);
    setActiveIdx(-1);
  };

  const clearAll = () => {
    form.setValue(name, '' as PathValue<T, Path<T>>, {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue(latName, undefined as PathValue<T, Path<T>>, { shouldDirty: true });
    form.setValue(lngName, undefined as PathValue<T, Path<T>>, { shouldDirty: true });
    setSource(undefined);
    setPinKept(false);
    setLockedQuery(null);
    setPinned(false);
    clear();
    setOpen(true);
  };

  const queryLen = (address ?? '').trim().length;
  const showList =
    open &&
    !pinned &&
    queryLen >= 3 &&
    (searching || suggestions.length > 0 || (!searching && queryLen >= 3));

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            {/*
              Ro‘yxat ochiqda z-index ko‘tariladi — aks holda pastdagi xarita
              (keyinroq DOM) takliflar ustiga chiqib, tugmalar qatorga tushardi.
            */}
            <div
              ref={wrapRef}
              className={cn('relative', showList && 'z-[2000]')}
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  {...field}
                  value={field.value ?? ''}
                  placeholder={placeholder}
                  disabled={disabled}
                  autoComplete="street-address"
                  aria-autocomplete="list"
                  aria-expanded={showList}
                  aria-controls={showList ? listId : undefined}
                  aria-activedescendant={
                    activeIdx >= 0 ? `${listId}-${activeIdx}` : undefined
                  }
                  className="h-11 pr-10 pl-10"
                  onFocus={() => {
                    if (!pinned) setOpen(true);
                  }}
                  onChange={(event) => {
                    const next = event.target.value;
                    field.onChange(next);
                    setPinned(false);
                    setOpen(true);
                    if (lockedQuery && next.trim() !== lockedQuery) {
                      setLockedQuery(null);
                    }
                    typedRef.current = true;
                    /*
                     * Matn — odam uchun, nuqta — yo'l uchun. Qidiruvdan olingan
                     * TAXMINIY nuqta matnga bog'liq — matn o'zgarsa tozalanadi.
                     * ANIQ nuqta (mijoz yuborgan, xaritada qo'yilgan) imlo
                     * tuzatilgani uchun yo'qolmaydi: yangi joy bo'lsa
                     * ro'yxatdan tanlanadi yoki xaritada belgilanadi.
                     */
                    if (hasPin && source !== 'search') setPinKept(true);
                    if (hasPin && source === 'search') {
                      form.setValue(
                        latName,
                        undefined as PathValue<T, Path<T>>,
                        { shouldDirty: true },
                      );
                      form.setValue(
                        lngName,
                        undefined as PathValue<T, Path<T>>,
                        { shouldDirty: true },
                      );
                      setSource(undefined);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      setOpen(false);
                      setActiveIdx(-1);
                      return;
                    }
                    if (!showList || suggestions.length === 0) return;
                    if (event.key === 'ArrowDown') {
                      event.preventDefault();
                      setActiveIdx((i) => (i + 1) % suggestions.length);
                    } else if (event.key === 'ArrowUp') {
                      event.preventDefault();
                      setActiveIdx((i) =>
                        i <= 0 ? suggestions.length - 1 : i - 1,
                      );
                    } else if (event.key === 'Enter' && activeIdx >= 0) {
                      event.preventDefault();
                      pick(suggestions[activeIdx]);
                    }
                  }}
                />
                <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                  {searching ? (
                    <Loader2 className="size-4 animate-spin text-muted-foreground" />
                  ) : field.value ? (
                    <button
                      type="button"
                      className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label={t('customers.location.clear')}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={clearAll}
                    >
                      <X className="size-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Taxminiy nuqtada «belgilangan» deyilmaydi — holatini xarita aytadi. */}
              {hasPin && pinKept && source !== 'search' ? (
                <p className="mt-1.5 flex items-start gap-1.5 text-xs text-muted-foreground">
                  <MapPin className="mt-0.5 size-3.5 shrink-0" />
                  {t('customers.location.pinKept')}
                </p>
              ) : hasPin && !open && source !== 'search' ? (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                  <Check className="size-3.5 shrink-0" />
                  {address?.trim()
                    ? t('customers.location.pinSet')
                    : t('customers.location.resolvingAddress')}
                </p>
              ) : null}

              {showList ? (
                <div
                  id={listId}
                  role="listbox"
                  className="absolute left-0 right-0 top-full z-10 mt-1.5 w-full overflow-hidden rounded-xl border border-border/60 bg-card shadow-lg shadow-black/10 dark:border-white/10 dark:shadow-black/40"
                >
                  {searching && suggestions.length === 0 ? (
                    <div className="flex items-center gap-2 px-3.5 py-3 text-sm text-muted-foreground">
                      <Loader2 className="size-4 animate-spin" />
                      {t('customers.location.searching')}
                    </div>
                  ) : suggestions.length === 0 ? (
                    <p className="px-3.5 py-3 text-sm text-muted-foreground">
                      {t('customers.location.notFound')}
                    </p>
                  ) : (
                    <ul className="max-h-64 overflow-y-auto py-1">
                      {suggestions.map((hit, index) => {
                        const parts = formatGeocodeHit(hit.displayName);
                        const active = index === activeIdx;
                        return (
                          <li key={`${hit.lat},${hit.lng},${hit.displayName}`}>
                            <button
                              type="button"
                              id={`${listId}-${index}`}
                              role="option"
                              aria-selected={active}
                              className={cn(
                                'flex w-full items-start gap-3 px-3.5 py-2.5 text-left transition-colors',
                                active
                                  ? 'bg-primary/10'
                                  : 'hover:bg-muted/70',
                              )}
                              onMouseDown={(event) => {
                                event.preventDefault();
                                pick(hit);
                              }}
                              onMouseEnter={() => setActiveIdx(index)}
                            >
                              <span
                                className={cn(
                                  'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full',
                                  active
                                    ? 'bg-primary/15 text-primary'
                                    : 'bg-muted text-muted-foreground',
                                )}
                              >
                                <MapPin className="size-3.5" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-foreground">
                                  {parts.primary}
                                </span>
                                {parts.secondary ? (
                                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                                    {parts.secondary}
                                  </span>
                                ) : null}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
