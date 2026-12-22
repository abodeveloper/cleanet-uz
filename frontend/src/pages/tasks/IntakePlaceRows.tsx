import { lowerFirst } from '@/modules/text/join-text';
import { useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  isExpressSlot,
  isSlotLayoutConfigured,
  slotKey,
  slotList,
  suggestExpressSlot,
  useIntakeLocations,
  type SlotMap,
} from '@/modules/orders';
import type { IntakeOrder, OrderFormService } from '@/modules/orders/types/order.types';
import { formatShortId } from '@/modules/orders/utils/short-id';

type IntakeItem = NonNullable<IntakeOrder['items']>[number];

export type IntakePlaceGroup = {
  id: string;
  /** `null` — «Umumiy» (nomi so'ralmaydi). */
  name: string | null;
  required: boolean;
  items: IntakeItem[];
};

type Props = {
  groups: IntakePlaceGroup[];
  services: OrderFormService[];
  /** Tezkor yoki shoshilinch — «tezkor uchun» o'rin birinchi taklif. */
  fast: boolean;
  /** Buyum id → joy. Yo'q kalit — hali tanlanmagan (taklif qo'yiladi). */
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
};

/**
 * Sexga qabulda joy BUYUM bo'yicha (egasi, 2026-12-12, maket
 * `docs/mockups/2026-12-12-qabul-joyi.png`): har guruhda qaysi buyumlar
 * borligi ko'rinadi, bir xil buyumlar bitta qator, sozlamada shu buyumga
 * belgilangan o'rin oldindan tanlanadi. Rad etilgan: guruhga BITTA joy —
 * parda va adyol bitta joyga yozilib, aslida qayerda turgani yo'qolardi.
 */
export function IntakePlaceRows({ groups, ...props }: Props) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <GroupBlock
          key={group.id}
          group={group}
          // Bir nechta joy bo'lsa umumiysi ham O'Z NOMI bilan: maydon nomi
          // («Sexdagi qabul joyi») «Nozik qabuli» yonida boshqa narsadek
          // o'qilardi (egasi, 2026-12-15).
          title={
            group.name ??
            t(groups.length > 1 ? 'placeAreas.defaultName.intake' : 'tasks.intake.locationLabel')
          }
          {...props}
        />
      ))}
    </div>
  );
}

/** Qatordagi buyum nomi — «joy tanlang» izohi ham shu nom bilan. */
export function intakeItemName(item: IntakeItem, services: OrderFormService[]): string {
  return services.find((s) => s.id === item.serviceId)?.itemName?.trim() || item.serviceName;
}

type Row = { key: string; name: string; service?: OrderFormService; items: IntakeItem[] };

function rowsOf(items: IntakeItem[], services: OrderFormService[]): Row[] {
  const rows = new Map<string, Row>();
  for (const item of [...items].sort((a, b) =>
    a.shortId.localeCompare(b.shortId, undefined, { numeric: true }),
  )) {
    const service = services.find((s) => s.id === item.serviceId);
    const name = intakeItemName(item, services);
    const key = name.toLocaleLowerCase('uz');
    const row = rows.get(key) ?? { key, name, service, items: [] };
    row.items.push(item);
    rows.set(key, row);
  }
  return [...rows.values()];
}

/** O'rin shu buyumga belgilanganmi — nom bo'yicha, registrga qaramay. */
function kindSlot(map: SlotMap | undefined, name: string): string {
  const key = name.toLocaleLowerCase('uz');
  const hit = Object.entries(map?.kinds ?? {}).find(([, names]) =>
    names.some((n) => n.toLocaleLowerCase('uz') === key),
  );
  return hit && slotList(map).some((s) => slotKey(s.code) === slotKey(hit[0])) ? hit[0] : '';
}

function GroupBlock({
  group,
  title,
  services,
  fast,
  value,
  onChange,
}: { group: IntakePlaceGroup; title: string } & Omit<Props, 'groups'>) {
  const { t } = useTranslation();
  const { data: map } = useIntakeLocations(true, group.id);
  const rows = rowsOf(group.items, services);
  const configured = isSlotLayoutConfigured(map);
  const slots = configured ? slotList(map) : [];

  // Taklif: tezkor buyurtmada «tezkor uchun» o'rin, so'ng buyumga belgilangani.
  const suggestionOf = (row: Row) =>
    (fast ? suggestExpressSlot(map) : '') || kindSlot(map, row.name);
  const whyOf = (row: Row, code: string) => {
    if (!code || slotKey(code) !== slotKey(suggestionOf(row))) return null;
    if (fast && slotKey(code) === slotKey(suggestExpressSlot(map)))
      return t('rackPicker.expressSuggested', { code });
    const names = map?.kinds?.[Object.keys(map?.kinds ?? {}).find((c) => slotKey(c) === slotKey(code)) ?? ''];
    return names?.length
      ? t('tasks.intake.placeKindWhy', { code, names: names.join(', ').toLocaleLowerCase('uz') })
      : null;
  };

  // Taklif OLDINDAN tanlanadi — xodim tegmagan buyumga (sxema yuklangach).
  useEffect(() => {
    if (!configured) return;
    const next = { ...value };
    let changed = false;
    for (const row of rows) {
      const suggestion = suggestionOf(row);
      if (!suggestion) continue;
      for (const item of row.items) {
        if (next[item.id] === undefined) {
          next[item.id] = suggestion;
          changed = true;
        }
      }
    }
    if (changed) onChange(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- faqat sxema kelganda bir marta
  }, [configured, map]);

  const setRow = (row: Row, code: string) =>
    onChange({ ...value, ...Object.fromEntries(row.items.map((i) => [i.id, code])) });
  const setAll = (code: string) =>
    onChange({ ...value, ...Object.fromEntries(group.items.map((i) => [i.id, code])) });
  const labelOf = (code: string) => {
    const names = map?.kinds?.[code];
    if (names?.length) return names.length > 1 ? `${names[0]!.toLocaleLowerCase('uz')}…` : names[0]!.toLocaleLowerCase('uz');
    return isExpressSlot(map, code) ? t('tasks.intake.placeExpressShort') : null;
  };

  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="flex items-center justify-between gap-3 border-b bg-muted/30 px-3 py-2">
        <p className="text-sm font-medium">
          {title}
          <span className="font-normal text-muted-foreground">
            {', '}
            {lowerFirst(t('tasks.intake.areaItemCount', { count: group.items.length }))}
          </span>
          {group.required ? <span className="text-destructive"> *</span> : null}
        </p>
        {rows.length > 1 && slots.length ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="sm" variant="outline" className="h-8 bg-card shadow-none">
                {t('tasks.intake.placeAllOne')}
                <ChevronDown className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {slots.map((slot) => (
                <DropdownMenuItem key={slot.code} onSelect={() => setAll(slot.code)}>
                  {slot.code}
                  {labelOf(slot.code) ? (
                    <span className="ml-auto pl-3 text-xs text-muted-foreground">{labelOf(slot.code)}</span>
                  ) : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      <div className="divide-y">
        {rows.map((row) => {
          const current = value[row.items[0]!.id] ?? '';
          const why = whyOf(row, current);
          const many = row.items.length > 1;
          return (
            <div key={row.key} className="space-y-1.5 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <ServiceArt flat name={row.name} kind={row.service?.itemKind} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
                    {many ? null : (
                      <span className="font-mono text-xs font-semibold text-primary">
                        {formatShortId(row.items[0]!.shortId)}
                      </span>
                    )}
                    {row.name}
                    {many ? <span className="font-medium">× {row.items.length}</span> : null}
                  </p>
                  {many ? (
                    <p className="font-mono text-xs font-semibold text-primary">
                      {row.items.length > 3
                        ? `${formatShortId(row.items[0]!.shortId)} … ${formatShortId(row.items.at(-1)!.shortId)}`
                        : row.items.map((i) => formatShortId(i.shortId)).join(', ')}
                    </p>
                  ) : null}
                </div>
                {configured ? (
                  <div className="flex flex-wrap gap-1.5">
                    {slots.map((slot) => {
                      const on = slotKey(slot.code) === slotKey(current);
                      const label = labelOf(slot.code);
                      return (
                        <button
                          key={slot.code}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setRow(row, slot.code)}
                          className={cn(
                            'flex h-11 min-w-11 flex-col items-center justify-center whitespace-nowrap rounded-lg border px-2 text-sm font-semibold transition-colors',
                            on
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border bg-card hover:bg-muted/60',
                          )}
                        >
                          {slot.code}
                          {label ? (
                            <span
                              className={cn(
                                'max-w-16 truncate text-[10px] font-normal leading-tight',
                                on ? 'text-primary-foreground/80' : 'text-muted-foreground',
                              )}
                            >
                              {label}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <Input
                    value={current}
                    onChange={(e) => setRow(row, e.target.value)}
                    placeholder={t('itemWorkflow.rackPlaceholder')}
                    maxLength={50}
                    className="h-10 w-full sm:w-44"
                  />
                )}
              </div>
              {why ? <p className="pl-[2.875rem] text-xs text-muted-foreground">{why}</p> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
