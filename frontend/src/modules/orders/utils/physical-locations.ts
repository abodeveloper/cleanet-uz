import { isOrderInWarehouse } from './order-physical-state';

/**
 * Buyum/buyurtmaning jismoniy joylari — backend katalogi bilan bir xil kodlar.
 * Ko'rsatishda har doim «nima + qiymat» (masalan «Quritish joyi: 2-qator»).
 */
export type PhysicalLocationCode =
  | 'intake_location'
  | 'drying_location'
  | 'packaging_rack'
  | 'warehouse_location';

export interface PhysicalLocationEntry {
  code: PhysicalLocationCode;
  value: string;
  /**
   * Buyum HOZIR shu yerda. Qolganlari — o'tgan bosqichlarning izi:
   * ular o'chirilmaydi (buyum qayerlardan o'tgani ko'rinib tursin),
   * lekin joriy joydan ajratib ko'rsatiladi.
   */
  current: boolean;
}

export interface ItemPhysicalLocationSource {
  intakeLocation?: string | null;
  dryingLocation?: string | null;
  rackNumber?: string | null;
  /** Alohida joyning nomi («Nozik qabuli»); `null` — «Umumiy». */
  intakeAreaName?: string | null;
  dryingAreaName?: string | null;
  rackAreaName?: string | null;
}

/**
 * «Nozik qabuli, C» (nuqta bilan ajratish rad — egasi, 2026-12-22). Ikki joyda ham «C» bo'lishi mumkin — yolg'iz kod
 * odamni boshqa joyga yuborardi. Umumiy joyda nom yozilmaydi.
 */
export function placeWithArea(
  code: string | null | undefined,
  areaName: string | null | undefined,
): string {
  const value = code?.trim() ?? '';
  return value && areaName ? `${areaName}, ${value}` : value;
}

export interface CollectItemPhysicalLocationsOptions {
  /** Berilsa — qaysi joy JORIY ekani shu holatdan aniqlanadi. */
  itemStatus?: string | null;
  /**
   * Buyurtma OMBORDA turgan bo'lsa — buyum o'zining birorta joyida ham
   * emas: u qadoqlash javonidan olinib, ombor javoniga ko'chirilgan.
   * Shuning uchun bu yerdagi joylarning hech biri JORIY bo'lmaydi
   * (ombor joyi buyurtma darajasida, alohida qator bo'lib chiqadi).
   * Eski izlar o'chirilmaydi — ular buyum qayerlardan o'tganini
   * ko'rsatadi, lekin so'nik holda.
   */
  orderWarehouseLocation?: string | null;
  /**
   * Omborga qo'yilgan vaqt — ombordaligining ASOSIY belgisi.
   *
   * Ombor joyi maydoni korxona sozlamasida o'chirilgan bo'lishi mumkin va
   * o'shanda joy bo'sh bo'ladi-yu, gilam baribir javonda turadi. Faqat
   * joyga qarasak bunday korxonada eskirgan QADOQLASH javoni «joriy»
   * bo'lib ko'rinardi — buyumni izlagan odam allaqachon bo'shatilgan
   * katakka yuborilardi.
   */
  orderStoredAt?: string | null;
}

/** Sexdagi qabul joyi navbatda / yuvishda dolzarb (qadoqlovchi uchun emas). */
const INTAKE_RELEVANT_STATUSES = new Set(['queued', 'washing', 'pending_intake']);

/** Quritish joyi faqat yuvilgan / qadoqlash bosqichida dolzarb. */
const DRYING_RELEVANT_STATUSES = new Set(['washed', 'packaging']);

/** Javon raqami qadoqlangandan keyin dolzarb. */
const RACK_RELEVANT_STATUSES = new Set([
  'packaged',
  'ready_for_delivery',
  'out_for_delivery',
  'completed',
  'pending_storage',
  'in_storage',
]);

/** Ko‘rsatish yorlig‘i — bosqich aniq bo‘lsin (sozlamadagi qisqa nom emas). */
export function physicalLocationLabelKey(code: PhysicalLocationCode): string {
  return `orderDetail.physicalLocationLabels.${code}`;
}

function pushIfValue(
  list: PhysicalLocationEntry[],
  code: PhysicalLocationCode,
  raw: string | null | undefined,
  current: boolean,
) {
  const value = raw?.trim();
  if (value) list.push({ code, value, current });
}

/**
 * Buyum qayerlardan o'tgani — jarayon tartibida: qabul → quritish → javon.
 *
 * HAMMA joy qaytariladi, o'tgan bosqichlarniki ham. Ilgari faqat joriy
 * bosqichga mos joy ko'rsatilardi va gilam qadoqlangach «sexdagi joy»
 * bilan «quritishdagi joy» butunlay yo'qolardi — buyum qayerlardan
 * o'tgani jadvaldan bilinmasdi. Endi ular qoladi, faqat JORIY joy
 * `current` bilan ajratiladi.
 */
export function collectItemPhysicalLocations(
  item: ItemPhysicalLocationSource,
  options?: CollectItemPhysicalLocationsOptions,
): PhysicalLocationEntry[] {
  const status = options?.itemStatus ?? null;
  const knownStatus = status != null && status !== '';
  /*
    Omborga ko'chirilgan buyum o'zining birorta joyida ham emas. Qaror
    BITTA joyda — `isOrderInWarehouse`: u joy maydoni o'chirilgan
    korxonani ham to'g'ri o'qiydi (`storedAt`).
  */
  const movedToWarehouse = isOrderInWarehouse({
    storedAt: options?.orderStoredAt,
    warehouseLocation: options?.orderWarehouseLocation,
  });
  const isCurrent = (relevant: Set<string>) =>
    knownStatus && !movedToWarehouse && relevant.has(status);

  const entries: PhysicalLocationEntry[] = [];
  pushIfValue(
    entries,
    'intake_location',
    placeWithArea(item.intakeLocation, item.intakeAreaName),
    isCurrent(INTAKE_RELEVANT_STATUSES),
  );
  pushIfValue(
    entries,
    'drying_location',
    placeWithArea(item.dryingLocation, item.dryingAreaName),
    isCurrent(DRYING_RELEVANT_STATUSES),
  );
  pushIfValue(
    entries,
    'packaging_rack',
    placeWithArea(item.rackNumber, item.rackAreaName),
    isCurrent(RACK_RELEVANT_STATUSES),
  );

  return entries;
}

/**
 * Buyum HOZIR qayerda — faqat JORIY joy.
 *
 * Ish joyi kartalarida (tayyor buyurtma, ombor, haydovchi) odamning
 * yagona savoli «gilamni qayerdan olaman?». O'tgan bosqichlarning izi
 * u yerda javobni ko'mib tashlaydi: qadoqlangan buyumda «sexdagi joy ·
 * quritish joyi · qadoqlash javoni» yonma-yon turib, uchtasidan qaysi
 * biri haqiqiy ekani faqat nuqta belgisidan bilinardi.
 *
 * Izlar YO'QOLMAYDI — ular buyurtma tafsiloti va buyum sahifasida
 * to'liq ko'rinadi (`collectItemPhysicalLocations`), chunki u yerda
 * savol boshqacha: «buyum qayerlardan o'tgan?».
 */
export function currentItemPhysicalLocations(
  item: ItemPhysicalLocationSource,
  options?: CollectItemPhysicalLocationsOptions,
): PhysicalLocationEntry[] {
  return collectItemPhysicalLocations(item, options).filter(
    (entry) => entry.current,
  );
}

/*
  Buyurtma darajasidagi ombor joyi bu yerdan ATAYLAB olib tashlandi.
  Ilgari u alohida `collectOrderPhysicalLocations` + `OrderPhysicalLocationList`
  juftligi edi va HECH QAYERDA ishlatilmasdi: buyum qatorlari «omborga
  ko'chgan» deb so'nar, o'rniga chiqishi kerak bo'lgan ombor qatori esa
  chizilmasdi. Endi ombor holati `order-physical-state.ts` orqali
  hisoblanadi va tafsilotda ombor bloki bo'lib ko'rinadi.
*/

export function formatPhysicalLocationLine(
  t: (key: string) => string,
  entry: PhysicalLocationEntry,
): string {
  return `${t(physicalLocationLabelKey(entry.code))}: ${entry.value}`;
}
