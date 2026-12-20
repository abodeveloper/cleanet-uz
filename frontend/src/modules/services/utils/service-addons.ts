/**
 * Qo'shimcha ish («Yig'ib olish», «Dazmol», «Ilish») — faqat sex buyurtmasida.
 * Mijoz so'raganining narxi birlik narxiga qo'shiladi, doim qilinadigani narx
 * ichida; qoida serverda (`service-addons.util.ts`).
 */
export const ADDON_LEGS = ['pickup', 'before_wash', 'after_wash', 'delivery'] as const;
export type AddonLeg = (typeof ADDON_LEGS)[number];

export type ServiceAddon = {
  id: string;
  name: string;
  price: number;
  leg: AddonLeg;
  always?: boolean;
  /** Odatda qilinadi: buyurtmada belgilangan turadi, mijoz xohlamasa olinadi. */
  usual?: boolean;
  /** Narx buyumning DONASIGA; yo'q — xizmat birligiga (m² / kg). */
  per?: 'piece';
  /** Bajargan xodimga: sexda — birlikka, haydovchida — donaga. */
  pay?: number;
};

export const isWorkshopLeg = (leg: AddonLeg) => leg === 'before_wash' || leg === 'after_wash';

/** Buyurtmada muzlatilgani. */
export type OrderServiceAddon = {
  serviceId: string;
  addonId: string;
  name: string;
  price: string;
  leg: AddonLeg;
  per?: 'piece';
  usual?: boolean;
};
export type OrderAddonPick = { serviceId: string; addonId: string };

export const SERVICE_ADDONS_MAX = 8;

// Nomi hamma tilda o'zbekcha lotin: katalog matni shunday saqlanadi, mijozga
// tarjimani server lug'ati beradi (`localizedAddonName`).
const COLLECT = { name: 'Yig‘ib olish', leg: 'pickup' } as const;
const IRON = { name: 'Dazmol', leg: 'after_wash' } as const;
const LAY = { name: 'Solib berish', leg: 'delivery' } as const;
const HANG = { name: 'Ilish', leg: 'delivery' } as const;

export type AddonPreset = { name: string; leg: AddonLeg };

const PRESETS: Record<string, readonly AddonPreset[]> = {
  carpet: [COLLECT, LAY],
  curtain: [COLLECT, IRON, HANG],
};

/**
 * Bir bosishda qo'shiladigan ishlar — shu buyumga xoslari. Hammasi birdan
 * chiqqanda pardada «Solib berish» (gilamni yerga solish) va «Ilish» yonma-yon
 * turib, farqi tushunilmasdi (egasi, 2026-12-08). «Chang qoqish» yo'q: u
 * yuvishning o'zi ichida (egasi, 2026-12-08). Boshqasi qo'lda yoziladi.
 */
export const addonPresets = (kind: string): readonly AddonPreset[] => PRESETS[kind] ?? [];

export function addonsUnitTotal(addons: OrderServiceAddon[] | null | undefined, serviceId: string | undefined): number {
  if (!addons?.length || !serviceId) return 0;
  // Donasiga narxlangani birlik narxiga kirmaydi (server `addonsUnitTotal`).
  return addons
    .filter((a) => a.serviceId === serviceId && a.per !== 'piece')
    .reduce((sum, a) => sum + (Number(a.price) || 0), 0);
}

export type AddonGroup = {
  serviceId: string;
  serviceName: string;
  unitType: 'sq_meter' | 'piece' | 'kg';
  options: { addonId: string; name: string; price: number; leg: AddonLeg; per?: 'piece'; usual?: boolean }[];
};

/**
 * Tanlanadigan qo'shimchalar, xizmat bo'yicha. Buyurtmada muzlatilgani ustun:
 * katalogdan o'chgan yoki narxi o'zgargan bo'lsa ham kelishilgani ko'rinsin.
 */
export function addonGroups(
  services: {
    id: string;
    name: string;
    unitType: 'sq_meter' | 'piece' | 'kg';
    fulfillmentScope?: string;
    addons?: ServiceAddon[] | null;
  }[],
  frozen?: OrderServiceAddon[] | null,
): AddonGroup[] {
  return services
    .filter((s) => s.fulfillmentScope !== 'on_site')
    .map((s) => {
      const kept = (frozen ?? []).filter((a) => a.serviceId === s.id);
      return {
        serviceId: s.id,
        serviceName: s.name,
        unitType: s.unitType,
        options: [
          ...kept.map((a) => ({ addonId: a.addonId, name: a.name, price: Number(a.price), leg: a.leg, per: a.per, usual: a.usual })),
          ...(s.addons ?? [])
            .filter((a) => !a.always && !kept.some((k) => k.addonId === a.id))
            .map((a) => ({ addonId: a.id, name: a.name, price: a.price, leg: a.leg, per: a.per, usual: a.usual })),
        ],
      };
    })
    .filter((g) => g.options.length > 0);
}

/**
 * «Odatda qilinadi» ishlari — yangi buyurtmada oldindan belgilangan turadi.
 * `asked` — mijoz Kabinetda o'zi tanlagan xizmatlar: ishni ko'rib, belgilamagan
 * va narxni usiz bilgan, unga qo'shib qo'yilmaydi.
 */
export const usualPicks = (groups: AddonGroup[], asked: string[] = []): OrderAddonPick[] =>
  groups.filter((g) => !asked.includes(g.serviceId)).flatMap((g) => g.options.filter((o) => o.usual).map((o) => ({ serviceId: g.serviceId, addonId: o.addonId })));

/**
 * Oldindan belgilangan ish formadagi HAMMA xizmatga yoziladi, shuning uchun
 * faqat buyumi bori ko'rinadi (server `shownAddons` bilan bir): gilam
 * buyurtmasida «Dazmol — Parda» turmasin.
 */
export const shownAddons = (
  addons: OrderServiceAddon[] | null | undefined,
  items: { serviceId?: string | null }[] | null | undefined,
): OrderServiceAddon[] =>
  (addons ?? []).filter((a) => !a.usual || items?.some((i) => i.serviceId === a.serviceId));

/** Mijoz so'rovda belgilagani — faqat katalogda HALI bori (aks holda server rad etadi). */
export function picksFromRequest(
  requested: { id: string; addons?: { id: string }[] }[],
  services: { id: string; addons?: ServiceAddon[] | null }[],
): OrderAddonPick[] {
  return requested.flatMap((r) =>
    (r.addons ?? [])
      .filter((a) => services.find((s) => s.id === r.id)?.addons?.some((x) => x.id === a.id && !x.always))
      .map((a) => ({ serviceId: r.id, addonId: a.id })),
  );
}

/** «Yig'ib olish, Solib berish — Gilam yuvish»: ish va qaysi xizmatga. */
export function describeAddons(
  addons: OrderServiceAddon[],
  services: { id: string; name: string }[],
  leg?: AddonLeg,
): string {
  const byService = new Map<string, string[]>();
  for (const a of addons) {
    if (leg && a.leg !== leg) continue;
    byService.set(a.serviceId, [...(byService.get(a.serviceId) ?? []), a.name]);
  }
  return [...byService]
    .map(([id, names]) => {
      const service = services.find((s) => s.id === id)?.name;
      return service ? `${names.join(', ')} — ${service}` : names.join(', ');
    })
    .join('; ');
}

/** Nom bir xilmi — tutuq belgisi va harf kattaligi farqsiz (server bilan bir qoida). */
export function sameAddonName(a: string, b: string): boolean {
  const norm = (v: string) => v.toLowerCase().replace(/['‘’`ʻʼ´]/g, '').replace(/\s+/g, ' ').trim();
  return norm(a) === norm(b);
}
