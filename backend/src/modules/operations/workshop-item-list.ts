import { In, IsNull, Not, type EntityManager } from 'typeorm';
import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  TERMINAL_ITEM_STATUSES,
} from '../../common/enums';
import {
  areasForLine,
  dryingAreasFor,
  type PlaceArea,
  type PlaceAreaSource,
  type WashLine,
} from '../../common/settings/place-areas';
import {
  serviceBaseItemName,
  serviceItemKind,
} from '../../common/settings/service-catalog';
import {
  compareByQueueOrder,
  deadlineUrgencyOf,
  effectiveDeadline,
} from '../../common/utils/deadline-urgency.util';
import { dryReadyAtOf } from '../../common/utils/drying-ready.util';
import { intakePlaceOf } from '../../common/utils/intake-place.util';
import {
  itemPlaceOf,
  placeStageOf,
  READY_IN_BUILDING_STATUSES,
} from '../../common/utils/item-place.util';
import { loadPlaceAreaNames } from '../../common/utils/place-area-names.util';
import type { LiveItem } from '../../common/utils/workshop-items.query';
import type { WorkshopPace } from '../../common/utils/workshop-pace.util';
import { washLineOf } from '../../common/utils/workshop-worker';
import { Company } from '../../entities/company.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { User } from '../../entities/user.entity';
import { itemFactOf, pathOfLive } from './workshop-item-facts';
import {
  compareOrderDay,
  orderDueOf,
  orderStateOf,
} from './workshop-order-state';
import { holdersOf } from './workshop-team';

/** «Buyumlar» sahifasidagi yorliqlar. */
export type ItemGroup = 'waiting' | 'active' | 'drying' | 'ready';

export type ItemListData = {
  companyId: string;
  now: Date;
  lines: WashLine[];
  items: LiveItem[];
  pace: WorkshopPace;
  /** Boshlanishini kutayotganlar (`workshopStartsOf`). */
  waiting: { has(itemId: string): boolean };
  /** Kim ko'ryapti: tsex xodimiga hamkasbning qancha ushlab turgani aytilmaydi. */
  viewer: { id: string; worker: boolean };
};

/** Qadoqlangan, lekin hali binodan chiqmagan buyumlar (javonda yoki omborda). */
const loadReadyItems = (manager: EntityManager, companyId: string) =>
  manager.find(OrderItem, {
    where: {
      companyId,
      itemStatus: In(READY_IN_BUILDING_STATUSES),
      order: {
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        workshopReleasedAt: IsNull(),
        status: Not(
          In([OrderLifecycleStatus.COMPLETED, OrderLifecycleStatus.CANCELLED]),
        ),
      },
    },
    relations: ['order', 'order.customer', 'service', 'washers', 'packagers'],
  });

const isStarted = (entry: LiveItem | undefined) =>
  Boolean(entry?.works.some((w) => !w.doneAt));

function groupOf(entry: LiveItem | undefined): ItemGroup {
  const step = entry?.step;
  if (!step) return 'ready';
  if (step === 'drying') return 'drying';
  return step === 'washing' || step === 'packaging' || isStarted(entry)
    ? 'active'
    : 'waiting';
}

/**
 * Buyumning joyi SO'RALADIMI: `null` — yo'q, joyi bo'shligi kamchilik emas.
 *
 * Qabul va javonda faqat MAJBURIY joy sanaladi: ixtiyoriy joyni yozmaydigan
 * korxonada hamma buyum «joyi yozilmagan» bo'lib, ro'yxat hech narsa demay
 * qolardi. Quritishda esa ixtiyoriysi ham — ho'l buyum qayerdadir osilib turibdi
 * (egasi, 2026-12-22). Quruq chiqqan buyumning quritish joyi bo'lmaydi.
 */
export function askedPlaces(
  item: OrderItem,
  step: LiveItem['step'],
  company: PlaceAreaSource,
  line: WashLine | null,
): PlaceArea[] | null {
  const stage = placeStageOf(item, item.order);
  let areas: PlaceArea[] | null = null;
  if (stage === 'drying') {
    const wet = step === 'drying' || Boolean(dryReadyAtOf(item, 0));
    if (!wet) return null;
    areas = dryingAreasFor(
      company,
      line,
      (item.service?.dryingMinutes ?? 0) > 0,
    );
  } else if (stage === 'intake' || stage === 'rack') {
    areas = areasForLine(stage, company, line);
    if (!areas?.some((a) => a.mode === 'required')) return null;
  }
  const offered = (areas ?? []).filter((a) => a.mode !== 'off');
  return offered.length ? offered : null;
}

/**
 * «TSEX → BUYUMLAR» va «JOYLAR» (egasi, 2026-12-23, maket
 * `2026-12-22-buyumlar-joylar`): binodagi HAR buyum — qayerda, kimda, ulguradimi.
 * Ikkala sahifa shu bitta ro'yxatdan sanaydi: joydagi «4 ta» bosilganda aynan 4 ta
 * chiqsin. Maydonlar qo'lda tanlanadi — narx va mijoz telefoni bu yerda YO'Q,
 * chunki javobni tsex xodimi ham o'qiydi.
 */
export async function loadItemList(manager: EntityManager, data: ItemListData) {
  const { companyId, now, lines, pace, viewer } = data;
  const [ready, company, areaNames] = await Promise.all([
    loadReadyItems(manager, companyId),
    manager.findOne(Company, {
      where: { id: companyId },
      select: [
        'id',
        'fieldRules',
        'intakeLocations',
        'dryingLocations',
        'packagingRacks',
        'placeAreas',
      ],
    }),
    loadPlaceAreaNames(manager, companyId),
  ]);
  const live = new Map(data.items.map((l) => [l.item.id, l]));
  const all = [
    ...data.items.filter((l) => l.step).map((l) => l.item),
    ...ready,
  ];

  /** Hozir kimning qo'lida; hech kimda bo'lmasa — oxirgi ishlagan odam. */
  const holderOf = (item: OrderItem) => {
    const entry = live.get(item.id);
    const work = entry?.works.find((w) => !w.doneAt);
    if (work) {
      return {
        kind: 'active' as const,
        ids: work.workerId ? [work.workerId] : [],
        since: work.startedAt ?? null,
      };
    }
    const of = (side: 'wash' | 'pack') =>
      [...holdersOf(item, side)]
        .sort((a, b) => Number(b.isLead) - Number(a.isLead))
        .map((h) => h.workerId);
    switch (entry?.step) {
      case 'before_work':
      case 'wash_queue':
        return null;
      case 'washing':
        return {
          kind: 'active' as const,
          ids: of('wash'),
          since: item.washingStartedAt ?? null,
        };
      case 'packaging':
        return {
          kind: 'active' as const,
          ids: of('pack'),
          since: item.packagingStartedAt ?? null,
        };
      case 'drying':
      case 'after_work':
      case 'pack_queue':
        return {
          kind: 'washed' as const,
          ids: of('wash'),
          since: item.washedAt ?? null,
        };
      default:
        return {
          kind: 'packed' as const,
          ids: of('pack'),
          since: item.packagedAt ?? null,
        };
    }
  };
  const holders = new Map(all.map((item) => [item.id, holderOf(item)]));
  const ids = [...new Set([...holders.values()].flatMap((h) => h?.ids ?? []))];
  // `isActive` filtrisiz: bloklangan xodim yuvgani ham yozuvda qoladi.
  const people = new Map(
    (ids.length
      ? await manager.find(User, {
          where: { companyId, id: In(ids) },
          select: ['id', 'fullName', 'avatarUrl'],
        })
      : []
    ).map((u) => [u.id, u]),
  );

  const rows = all.map((item) => {
    const entry = live.get(item.id);
    const { order, service } = item;
    const line = washLineOf(service, lines) ?? null;
    const deadline = effectiveDeadline(order);
    const group = groupOf(entry);
    const fact = itemFactOf(item, entry, {
      order,
      pace,
      now,
      waiting: data.waiting,
    });
    const place = itemPlaceOf(item, order);
    const asked =
      place || group === 'active'
        ? null
        : askedPlaces(item, entry?.step ?? null, company ?? {}, line);
    const holder = holders.get(item.id);
    const mine = holder?.ids.includes(viewer.id);
    const names = areaNames(item);
    return {
      itemId: item.id,
      shortId: item.shortId,
      orderId: item.orderId,
      orderNumber: order.orderNumber,
      customerName: order.customer?.fullName ?? null,
      kindName: service ? serviceBaseItemName(service) : '—',
      itemKind: service ? serviceItemKind(service) : null,
      lineId: line?.id ?? (lines.length ? 'none' : 'all'),
      group,
      step: entry?.step ?? null,
      workName: entry?.work?.name ?? null,
      started: isStarted(entry),
      dryUntil:
        group === 'drying' ? (item.dryReadyAt?.toISOString() ?? null) : null,
      status: item.itemStatus,
      placeStage: placeStageOf(item, order),
      place: place
        ? {
            ...place,
            areaName:
              place.stage === 'warehouse' || place.areaId === 'default'
                ? null
                : names[`${place.stage}AreaName`],
          }
        : null,
      /** Joyi yozilmagan: qaysi joylardan tanlasa bo'ladi. `null` — kamchilik yo'q. */
      askPlace:
        asked?.map((a) => ({ id: a.id, name: a.name, mode: a.mode })) ?? null,
      who: holder
        ? {
            kind: holder.kind,
            people: holder.ids.flatMap((id) => {
              const u = people.get(id);
              return u ? [{ name: u.fullName, avatarUrl: u.avatarUrl }] : [];
            }),
            since:
              viewer.worker && holder.kind === 'active' && !mine
                ? null
                : (holder.since?.toISOString() ?? null),
          }
        : null,
      waitingSince:
        group === 'waiting' && entry?.delay?.stage === 'waiting'
          ? entry.delay.since.toISOString()
          : null,
      orderType: order.orderType,
      isUrgent: Boolean(order.isUrgent),
      deadlineAt: deadline?.toISOString() ?? null,
      urgency: deadlineUrgencyOf(deadline, now),
      due: orderDueOf(deadline, now),
      state: orderStateOf([fact], deadline, now),
    };
  });
  // Tayyori doim oxirida: omborda haftalab turgani «kechikkan» bo'lib,
  // boshlanishi kerak bo'lgan buyumni pastga surmasin.
  rows.sort(
    (a, b) =>
      Number(a.group === 'ready') - Number(b.group === 'ready') ||
      compareOrderDay(a, b) ||
      compareByQueueOrder(a, b) ||
      a.shortId.localeCompare(b.shortId, undefined, { numeric: true }),
  );
  return { rows, byId: new Map(all.map((i) => [i.id, i])), live, people };
}

/** Buyum sahifasi (tsex xodimi va operator): narx va mijoz telefonisiz. */
export async function loadItemCard(
  manager: EntityManager,
  data: ItemListData,
  itemId: string,
) {
  const { rows, byId, live } = await loadItemList(manager, data);
  const row = rows.find((r) => r.itemId === itemId);
  const item = byId.get(itemId);
  if (!row || !item) return null;
  const { companyId } = data;
  const [siblings, areaNames] = await Promise.all([
    manager.find(OrderItem, {
      where: {
        companyId,
        orderId: item.orderId,
        id: Not(itemId),
        itemStatus: Not(In(TERMINAL_ITEM_STATUSES)),
      },
      relations: ['service'],
    }),
    loadPlaceAreaNames(manager, companyId),
  ]);
  const team = {
    wash: holdersOf(item, 'wash').map((h) => h.workerId),
    pack: item.packagedAt ? holdersOf(item, 'pack').map((h) => h.workerId) : [],
  };
  const users = [...team.wash, ...team.pack].length
    ? await manager.find(User, {
        where: { companyId, id: In([...team.wash, ...team.pack]) },
        select: ['id', 'fullName'],
      })
    : [];
  const namesOf = (ids: string[]) =>
    ids.flatMap((id) => users.find((u) => u.id === id)?.fullName ?? []);
  const kinds = new Map<string, number>();
  for (const s of siblings) {
    const name = s.service ? serviceBaseItemName(s.service) : '—';
    kinds.set(name, (kinds.get(name) ?? 0) + 1);
  }
  const names = areaNames(item);
  const entry = live.get(itemId);
  return {
    ...row,
    path: entry ? pathOfLive(entry, data.now) : [],
    measure: {
      unitType: item.service?.unitType ?? null,
      quantity: item.quantity,
      area: item.area,
      width: item.width,
      length: item.length,
    },
    isRewash: item.isRewash,
    washers: item.washedAt ? namesOf(team.wash) : [],
    washedAt: item.washedAt?.toISOString() ?? null,
    packagers: namesOf(team.pack),
    packagedAt: item.packagedAt?.toISOString() ?? null,
    /** Qayerlarda turgani — hozirgisidan boshqa ham (`collectItemPhysicalLocations`). */
    trace: {
      intakeLocation: intakePlaceOf(item, item.order),
      dryingLocation: item.dryingLocation ?? null,
      rackNumber: item.rackNumber ?? null,
      ...names,
    },
    siblings: [...kinds].map(([kindName, count]) => ({ kindName, count })),
  };
}
