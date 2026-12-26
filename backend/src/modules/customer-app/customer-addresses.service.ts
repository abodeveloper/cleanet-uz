import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import {
  addressKey,
  cardPlaceAppliesSql,
} from '../../common/utils/order-service-address.util';
import {
  pinMoved,
  pinQuality,
  staffPinSource,
} from '../../common/utils/pin-source.util';
import {
  CustomerAddress,
  type CustomerAddressLabel,
} from '../../entities/customer-address.entity';
import {
  CustomerLocationSource,
  CustomerLocationUpdate,
} from '../../entities/customer-location-update.entity';
import { Customer } from '../../entities/customer.entity';

/** Bir mijozda ko'pi bilan shuncha saqlangan manzil. */
export const CUSTOMER_ADDRESS_LIMIT = 10;

/** Kartada bor, ro'yxatga nomi bilan saqlanmagan manzilning id si. */
export const CARD_ADDRESS_ID = 'card';

export type CustomerAddressInput = {
  label: CustomerAddressLabel;
  name?: string | null;
  address: string;
  /** Nuqta: xodimda ixtiyoriy, mijoz ilovasida DTO majburiy qiladi. */
  lat?: number | null;
  lng?: number | null;
  entrance?: string | null;
  floor?: string | null;
  apartment?: string | null;
  landmark?: string | null;
  hasLift?: boolean | null;
  /** Xodim: nuqta qanday topilgani (qidiruv, xarita, atayin «aniq»). */
  pinSource?: string | null;
};

/** Kim yozyapti: nuqtaning ishonchliligi va ochiq buyurtmalar shunga qarab. */
export type AddressActor =
  { kind: 'customer' } | { kind: 'staff'; userId: string };

export type CustomerAddressView = {
  id: string;
  label: CustomerAddressLabel;
  name: string | null;
  address: string;
  location: { lat: number; lng: number } | null;
  /** Nuqta aniqmi (mijoz yoki haydovchi belgilagan) yoki taxminiy. */
  exact: boolean;
  /** Asosiy — mijoz kartasidagi manzil, haydovchi odatda shu yerga boradi. */
  main: boolean;
  entrance: string | null;
  floor: string | null;
  apartment: string | null;
  landmark: string | null;
  hasLift: boolean | null;
  /** Haydovchi o'qiydigan to'liq matn — so'rovga shu ketadi. */
  full: string;
};

type Details = Pick<
  CustomerAddressView,
  'entrance' | 'floor' | 'apartment' | 'landmark'
>;
type Row = Pick<
  CustomerAddress,
  'id' | 'label' | 'name' | 'address' | 'lat' | 'lng' | 'pinSource' | 'hasLift'
> &
  Details;
type Card = Pick<
  Customer,
  | 'address'
  | 'addressDetails'
  | 'locationLat'
  | 'locationLng'
  | 'locationSource'
>;

const clean = (v: string | null | undefined, max: number) => {
  const t = (v ?? '').trim().slice(0, max);
  return t || null;
};

function detailsText(a: Details): string | null {
  const parts = [
    a.entrance ? `${a.entrance}-podyezd` : null,
    a.floor ? `${a.floor}-qavat` : null,
    a.apartment ? `${a.apartment}-xonadon` : null,
  ].filter(Boolean);
  return (
    [
      parts.length ? parts.join(', ') : null,
      a.landmark ? `Mo‘ljal: ${a.landmark}` : null,
    ]
      .filter(Boolean)
      .join(' · ') || null
  );
}

/** `detailsText` ning teskarisi (xodim formasi ham shu shaklda yozadi). */
function parseDetails(text: string | null | undefined): Details {
  const out: Details = {
    entrance: null,
    floor: null,
    apartment: null,
    landmark: null,
  };
  const rest: string[] = [];
  const [head, ...tail] = (text ?? '').split(/(?=mo['‘’`ʻ]?ljal\s*:)/i);
  const landmark = tail
    .join('')
    .replace(/^mo['‘’`ʻ]?ljal\s*:\s*/i, '')
    .trim();
  for (const seg of head.split(/\s*[·,]\s*/)) {
    const s = seg.trim();
    if (!s) continue;
    const m = /^([^\s-]+)\s*-?\s*(podyezd|qavat|xonadon)$/i.exec(s);
    if (!m) rest.push(s);
    else if (m[2].toLowerCase() === 'podyezd') out.entrance = m[1];
    else if (m[2].toLowerCase() === 'qavat') out.floor = m[1];
    else out.apartment = m[1];
  }
  out.landmark = clean([...rest, landmark].filter(Boolean).join(', '), 150);
  return out;
}

/**
 * Haydovchi uchun to'liq manzil: «Uzar ko‘chasi, 62 · 2-podyezd, 5-qavat,
 * 34-xonadon · Mo‘ljal: Makro yonida». So'rov matni o'zbekcha —
 * operator o'qiydi (Kabinetda kirillga o'giriladi).
 */
export function fullAddressText(a: { address: string } & Details): string {
  return [a.address, detailsText(a)].filter(Boolean).join(' · ').slice(0, 300);
}

/** ~10 metr: bitta uy, qayta belgilangan nuqta. */
const NEAR = 1e-4;
const near = (row: Pick<Row, 'lat' | 'lng'>, card: Card) =>
  row.lat != null &&
  row.lng != null &&
  card.locationLat != null &&
  card.locationLng != null &&
  Math.abs(Number(row.lat) - Number(card.locationLat)) < NEAR &&
  Math.abs(Number(row.lng) - Number(card.locationLng)) < NEAR;

const hasPlace = (card: Card) =>
  !!card.address?.trim() || card.locationLat != null;

/**
 * Ro'yxatdagi qaysi manzil — kartadagi (asosiy). Alohida belgi saqlanmaydi:
 * kartani buyurtma formasi, bot va haydovchi ham yozadi, belgi ulardan ortda
 * qolib «asosiy» deb boshqa joyni ko'rsatardi.
 */
export function mainAddressId(rows: Row[], card: Card): string | null {
  if (!hasPlace(card)) return null;
  const cardFull = addressKey(card.address, card.addressDetails);
  const cardShort = addressKey(card.address);
  const score = (r: Row) => {
    const text =
      !!cardShort &&
      [cardShort, cardFull].some(
        (k) =>
          k === addressKey(r.address) || k === addressKey(fullAddressText(r)),
      );
    if (cardFull && cardFull === addressKey(fullAddressText(r))) return 4;
    if (text) return near(r, card) ? 3 : 1;
    // Matni boshqacha yozilgan, joyi o'sha.
    return near(r, card) ? 2 : 0;
  };
  let best: { id: string; score: number } | null = null;
  for (const r of rows) {
    const s = score(r);
    if (s > (best?.score ?? 0)) best = { id: r.id, score: s };
  }
  return best?.id ?? null;
}

const RANK: Record<string, number> = { home: 0, work: 1, other: 2 };

/** Ro'yxat: asosiysi birinchi, keyin uy, ishxona va boshqalar. */
export function addressViews(rows: Row[], card: Card): CustomerAddressView[] {
  const mainId = mainAddressId(rows, card);
  const view = (r: Row, main: boolean): CustomerAddressView => {
    // Asosiysining joyi kartadan: haydovchi eshik oldida aniqlagan nuqta va
    // buyurtma formasida yozilgan mo'ljal o'sha yerda turadi.
    const cardPin =
      main && card.locationLat != null && card.locationLng != null;
    const details =
      main && card.addressDetails?.trim()
        ? parseDetails(card.addressDetails)
        : r;
    const lat = cardPin ? card.locationLat : r.lat;
    const lng = cardPin ? card.locationLng : r.lng;
    const v = {
      id: r.id,
      label: r.label,
      name: r.name,
      address: r.address,
      location:
        lat != null && lng != null
          ? { lat: Number(lat), lng: Number(lng) }
          : null,
      exact:
        lat != null &&
        pinQuality(cardPin ? card.locationSource : r.pinSource) === 'exact',
      main,
      entrance: details.entrance,
      floor: details.floor,
      apartment: details.apartment,
      landmark: details.landmark,
      hasLift: r.hasLift,
    };
    return { ...v, full: fullAddressText(v) };
  };
  const out = rows.map((r) => view(r, r.id === mainId));
  if (!mainId && hasPlace(card)) out.push(view(cardRow(card), true));
  return out.sort(
    (a, b) =>
      Number(b.main) - Number(a.main) ||
      (RANK[a.label] ?? 3) - (RANK[b.label] ?? 3),
  );
}

/** Kartadagi manzil ro'yxat qatori ko'rinishida. */
function cardRow(card: Card): Row {
  const [address = '', ...more] = (card.address ?? '').split(' · ');
  return {
    id: CARD_ADDRESS_ID,
    label: 'other',
    name: null,
    address: address.trim(),
    lat: card.locationLat,
    lng: card.locationLng,
    pinSource: card.locationSource ?? null,
    hasLift: null,
    ...parseDetails(
      [...more, card.addressDetails].filter((x) => x?.trim()).join(' · '),
    ),
  };
}

/**
 * Mijoz manzillari — xodim va mijoz uchun BITTA ro'yxat (korxona + mijoz bilan
 * chegaralangan). Asosiysi o'zgarsa karta ham shu tranzaksiyada yoziladi.
 */
@Injectable()
export class CustomerAddressesService {
  constructor(
    @InjectRepository(CustomerAddress)
    private readonly repo: Repository<CustomerAddress>,
  ) {}

  get manager(): EntityManager {
    return this.repo.manager;
  }

  async list(
    companyId: string,
    customerId: string,
  ): Promise<CustomerAddressView[]> {
    const m = this.repo.manager;
    const card = await m.findOne(Customer, {
      where: { id: customerId, companyId },
    });
    if (!card) throw new NotFoundException('Mijoz topilmadi');
    return addressViews(await this.rows(m, companyId, customerId), card);
  }

  /**
   * Botdagi tugmalar — nomi va nuqtasi bor manzillar. Kartadagi nomsiz manzil
   * u yerda alohida tugma («oldingi joy»), takrorlanmasin.
   */
  async named(companyId: string, customerId: string) {
    return (await this.list(companyId, customerId)).flatMap((a) =>
      a.id !== CARD_ADDRESS_ID && a.location
        ? [{ ...a, location: a.location }]
        : [],
    );
  }

  create(
    companyId: string,
    customerId: string,
    input: CustomerAddressInput,
    actor: AddressActor = { kind: 'customer' },
  ): Promise<CustomerAddressView> {
    return this.change(companyId, customerId, async (m, card) => {
      const saved = await this.insert(m, card, input, actor);
      // Kartada manzil yo'q edi — birinchisi asosiy bo'ladi.
      if (!hasPlace(card)) await this.writeCard(m, card, saved, actor);
      return saved.id;
    });
  }

  update(
    companyId: string,
    customerId: string,
    id: string,
    input: CustomerAddressInput,
    actor: AddressActor = { kind: 'customer' },
  ): Promise<CustomerAddressView> {
    return this.change(companyId, customerId, async (m, card) => {
      const rows = await this.rows(m, companyId, customerId);
      if (id === CARD_ADDRESS_ID) {
        if (!hasPlace(card) || mainAddressId(rows, card))
          throw new NotFoundException('Manzil topilmadi');
        // Nomsiz karta manzili tahrirlandi — endi ro'yxatda o'z nomi bilan.
        const saved = await this.insert(m, card, input, actor);
        await this.writeCard(m, card, saved, actor);
        return saved.id;
      }
      const row = rows.find((r) => r.id === id);
      if (!row) throw new NotFoundException('Manzil topilmadi');
      const wasMain = mainAddressId(rows, card) === id;
      // Asosiysining nuqtasi kartada yangiroq bo'lishi mumkin (haydovchi).
      const prev = wasMain && card.locationLat != null ? cardRow(card) : row;
      await m.save(Object.assign(row, this.values(input, prev, actor)));
      if (wasMain) await this.writeCard(m, card, row, actor);
      return row.id;
    });
  }

  /** Boshqa manzilni asosiy qilish. Oldingisi ro'yxatda qoladi. */
  makeMain(
    companyId: string,
    customerId: string,
    id: string,
    actor: AddressActor = { kind: 'customer' },
  ): Promise<CustomerAddressView> {
    return this.change(companyId, customerId, async (m, card) => {
      const rows = await this.rows(m, companyId, customerId);
      const row = rows.find((r) => r.id === id);
      if (!row) throw new NotFoundException('Manzil topilmadi');
      const mainId = mainAddressId(rows, card);
      if (mainId === id) return id;
      const old = cardRow(card);
      if (!mainId && old.address) {
        await m.save(
          m.create(CustomerAddress, {
            ...old,
            id: undefined,
            companyId,
            customerId,
            name: null,
          }),
        );
      }
      await this.writeCard(m, card, row, actor, true);
      return id;
    });
  }

  async remove(
    companyId: string,
    customerId: string,
    id: string,
    actor: AddressActor = { kind: 'customer' },
  ): Promise<{ ok: true }> {
    await this.locked(companyId, customerId, async (m, card) => {
      const rows = await this.rows(m, companyId, customerId);
      const mainId = mainAddressId(rows, card) ?? CARD_ADDRESS_ID;
      if (id !== CARD_ADDRESS_ID && !rows.some((r) => r.id === id))
        throw new NotFoundException('Manzil topilmadi');
      if (id === CARD_ADDRESS_ID && (mainId !== id || !hasPlace(card)))
        throw new NotFoundException('Manzil topilmadi');
      if (id !== CARD_ADDRESS_ID)
        await m.delete(CustomerAddress, { id, companyId, customerId });
      if (id !== mainId) return;
      // Asosiysi o'chdi — keyingisi asosiy; qolmasa karta ham bo'shaydi, aks
      // holda o'chirilgan manzil ro'yxatda yana paydo bo'lardi.
      const next = rows
        .filter((r) => r.id !== id)
        .sort((a, b) => (RANK[a.label] ?? 3) - (RANK[b.label] ?? 3))[0];
      await this.writeCard(m, card, next ?? null, actor, true);
    });
    return { ok: true };
  }

  /**
   * Botdagi «📍» — joy + nom. «Uy» va «Ishxona» bittadan: shu nomli manzil
   * bo'lsa NUQTASI yangilanadi (podyezd va mo'ljal qoladi), aks holda yangisi.
   */
  async saveFromBot(
    companyId: string,
    customerId: string,
    input: {
      label: CustomerAddressLabel;
      name: string | null;
      address: string;
      lat: number;
      lng: number;
    },
  ): Promise<CustomerAddressView> {
    if (input.label !== 'other') {
      const row = (await this.list(companyId, customerId)).find(
        (a) => a.id !== CARD_ADDRESS_ID && a.label === input.label,
      );
      if (row)
        return this.update(companyId, customerId, row.id, {
          ...row,
          ...input,
          name: null,
        });
    }
    return this.create(companyId, customerId, input);
  }

  // ─── ichki ───────────────────────────────────────────────────────────

  private rows(m: EntityManager, companyId: string, customerId: string) {
    return m.find(CustomerAddress, {
      where: { companyId, customerId },
      order: { createdAt: 'ASC' },
    });
  }

  /** Karta qulflanadi: ikki kishi birdan o'zgartirsa biri ikkinchisini bosmaydi. */
  private locked<T>(
    companyId: string,
    customerId: string,
    run: (m: EntityManager, card: Customer) => Promise<T>,
  ): Promise<T> {
    return this.repo.manager.transaction(async (m) => {
      const card = await m.findOne(Customer, {
        where: { id: customerId, companyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!card) throw new NotFoundException('Mijoz topilmadi');
      return run(m, card);
    });
  }

  private async change(
    companyId: string,
    customerId: string,
    run: (m: EntityManager, card: Customer) => Promise<string>,
  ): Promise<CustomerAddressView> {
    const id = await this.locked(companyId, customerId, run);
    const view = (await this.list(companyId, customerId)).find(
      (a) => a.id === id,
    );
    if (!view) throw new NotFoundException('Manzil topilmadi');
    return view;
  }

  private async insert(
    m: EntityManager,
    card: Customer,
    input: CustomerAddressInput,
    actor: AddressActor,
  ) {
    const where = { companyId: card.companyId, customerId: card.id };
    if ((await m.count(CustomerAddress, { where })) >= CUSTOMER_ADDRESS_LIMIT)
      throw new BadRequestException(
        `Ko‘pi bilan ${CUSTOMER_ADDRESS_LIMIT} ta manzil saqlash mumkin`,
      );
    return m.save(
      m.create(CustomerAddress, {
        ...where,
        ...this.values(input, null, actor),
      }),
    );
  }

  private values(
    input: CustomerAddressInput,
    prev: Row | null,
    actor: AddressActor,
  ) {
    const hasPin = input.lat != null && input.lng != null;
    if (hasPin && !(Number.isFinite(input.lat) && Number.isFinite(input.lng)))
      throw new BadRequestException('Xaritadagi nuqta kerak');
    if (!hasPin && actor.kind === 'customer')
      throw new BadRequestException('Xaritadagi nuqta kerak');
    const address = clean(input.address, 300);
    if (!address) throw new BadRequestException('Manzil kerak');
    const lat = hasPin ? input.lat!.toFixed(7) : null;
    const lng = hasPin ? input.lng!.toFixed(7) : null;
    const pin = {
      prevLat: prev?.lat ?? null,
      prevLng: prev?.lng ?? null,
      lat,
      lng,
    };
    return {
      label: input.label,
      name: input.label === 'other' ? clean(input.name, 40) : null,
      address,
      lat,
      lng,
      // Xodim xaritada qo'ygani — taxminiy; joyida qolgan nuqta esa mijoz yoki
      // haydovchi belgilaganicha aniq qoladi (karta bilan bir qoida).
      pinSource:
        actor.kind === 'staff'
          ? staffPinSource({
              ...pin,
              prevSource: prev?.pinSource ?? null,
              requested: input.pinSource ?? 'map',
            })
          : pinMoved(pin)
            ? 'customer'
            : (prev?.pinSource ?? 'customer'),
      entrance: clean(input.entrance, 10),
      floor: clean(input.floor, 10),
      apartment: clean(input.apartment, 10),
      landmark: clean(input.landmark, 150),
      hasLift: input.hasLift ?? null,
    };
  }

  /**
   * Asosiy manzil → karta. `keepOrders` yoki mijozning o'zi boshqa joyga
   * ko'chirganda ochiq buyurtmalar OLDINGI manzilida qoladi: ular kartadan
   * o'qiydi, yo'ldagi haydovchi birdan boshqa uyga ketib qolardi. Xodim shu
   * manzilning o'zini tuzatsa (xato yozilgan) — buyurtmalar tuzatilganini oladi.
   */
  private async writeCard(
    m: EntityManager,
    card: Customer,
    row: Row | null,
    actor: AddressActor,
    keepOrders = false,
  ): Promise<void> {
    const pin = {
      prevLat: card.locationLat,
      prevLng: card.locationLng,
      lat: row?.lat ?? null,
      lng: row?.lng ?? null,
    };
    const moved = pinMoved(pin);
    const otherPlace =
      moved || addressKey(card.address) !== addressKey(row?.address);
    if (
      hasPlace(card) &&
      otherPlace &&
      (keepOrders || actor.kind === 'customer')
    )
      await this.keepOpenOrders(m, card);
    card.address = row?.address ?? null;
    card.addressDetails = row ? detailsText(row) : null;
    card.locationLat = pin.lat;
    card.locationLng = pin.lng;
    card.locationSource =
      row?.lat != null ? (row.pinSource ?? 'customer') : null;
    if (moved || pin.lat == null) card.locationUnverifiedById = null;
    await m.save(card);
    if (moved && pin.lat != null && pin.lng != null) {
      await m.save(
        m.create(CustomerLocationUpdate, {
          companyId: card.companyId,
          customerId: card.id,
          locationLat: pin.lat,
          locationLng: pin.lng,
          source:
            actor.kind === 'staff'
              ? CustomerLocationSource.ERP
              : CustomerLocationSource.TELEGRAM_CUSTOMER,
          actorUserId: actor.kind === 'staff' ? actor.userId : null,
        }),
      );
    }
  }

  /** Kartadan o'qiydigan ochiq buyurtmalarga hozirgi manzil yozib qo'yiladi. */
  private async keepOpenOrders(m: EntityManager, card: Customer) {
    await m.query(
      `UPDATE orders o
          SET service_address = COALESCE(NULLIF(btrim(o.service_address), ''), c.address),
              service_address_details = COALESCE(NULLIF(btrim(o.service_address_details), ''), c.address_details),
              service_location_lat = c.location_lat,
              service_location_lng = c.location_lng,
              service_pin_source = c.location_source,
              service_pin_unverified_by_id = c.location_unverified_by_id
         FROM customers c
        WHERE c.id = o.customer_id AND c.company_id = o.company_id
          AND o.company_id = $1 AND o.customer_id = $2
          AND o.status::text NOT IN ('completed', 'cancelled')
          AND (o.service_location_lat IS NULL OR o.service_location_lng IS NULL)
          AND ${cardPlaceAppliesSql('o', 'c')}`,
      [card.companyId, card.id],
    );
  }
}
