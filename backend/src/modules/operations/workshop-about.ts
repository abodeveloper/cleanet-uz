import {
  serviceBaseItemName,
  serviceItemKind,
} from '../../common/settings/service-catalog';
import {
  areasForLine,
  dryingAreasFor,
  type LinePlaces,
  type PlaceArea,
  type PlaceAreaSource,
} from '../../common/settings/place-areas';
import { ServiceFulfillmentScope } from '../../common/enums';
import { workDoers } from '../../common/utils/item-works.util';
import { isWorkshopLeg, workKey } from '../../common/utils/service-addons.util';
import { paceWork, type PaceJob } from '../../common/utils/workshop-pace.util';
import {
  lineKeyOf,
  workerStepsIn,
  type WorkshopMineData,
} from './workshop-mine';
import type { WorkshopStaff } from './workshop-team';

const uniq = (names: (string | null | undefined)[]) => [
  ...new Set(names.flatMap((n) => n?.trim() || [])),
];

type CatalogRow = WorkshopMineData['catalog'][number];

/** Buyum yo'lidagi bitta qadam. */
export type AboutStep = {
  job: 'work' | 'wash' | 'dry' | 'pack';
  workName: string | null;
  /** `usual` — odatda qilinadi, `asked` — mijoz so'raganda; `null` — doim. */
  when: 'usual' | 'asked' | null;
  /** Shu xodimning ishimi. */
  mine: boolean;
  /** Odatdagi vaqt; tarix kam bo'lsa `null`. Turlari farq qilsa — oraliq. */
  minutes: { from: number; to: number } | null;
};

type Company = PlaceAreaSource & {
  washLines?: { id: string; places?: LinePlaces | null }[] | null;
};

/**
 * «Bo'lim haqida» — xodim o'z bo'limida nima yuvilishini, buyum qanday yo'l
 * bosishini, qayerga qo'yilishini va kim nima qilishini ko'radi (egasi,
 * 2026-12-23). Shu ma'lumot faqat rahbar pasportida edi (`WashLinesController`):
 * uning ruxsati kengaytirilmadi, chunki javobida sozlamalar va boshqa
 * bo'limlarning xodimlari ham bor. Narx, haq va telefon bu yerda yo'q.
 */
export function workshopAbout(
  data: WorkshopMineData,
  company: Company,
  userId: string,
  lineKey: string,
) {
  const { lines, allStaff, team, pace } = data;
  const lineIds = lines.map((l) => l.id);
  const line = lines.find((l) => l.id === lineKey) ?? null;
  if (!line && lineKey !== (lines.length ? 'none' : 'all')) return null;
  const me = allStaff.find((w) => w.id === userId);
  if (!me) return null;
  const lineId = line?.id ?? null;

  const kinds = new Map<string, CatalogRow[]>();
  for (const row of data.catalog) {
    if (
      lineKeyOf(row.service, lines) !== lineKey ||
      row.service.fulfillmentScope === ServiceFulfillmentScope.ON_SITE
    ) {
      continue;
    }
    kinds.set(row.kindKey, [...(kinds.get(row.kindKey) ?? []), row]);
  }

  const usually = (kind: string, job: PaceJob) => {
    const usual = pace.usual(kind, job, 'active');
    return usual === null ? null : { from: usual, to: usual };
  };
  const doersOf = (kind: string, work: { name: string; leg: string }) =>
    workDoers(
      allStaff,
      work,
      { categoryKey: kind, washLineId: lineId },
      lineIds,
    );

  const pathOf = (kind: string, rows: CatalogRow[]): AboutStep[] => {
    const addons = rows
      .flatMap((r) => r.service.addons ?? [])
      .filter((a) => isWorkshopLeg(a.leg));
    const works = (leg: 'before_wash' | 'after_wash'): AboutStep[] =>
      [
        ...new Map(
          addons
            .filter((a) => a.leg === leg)
            .map((a) => [workKey(a.name), a] as const),
        ).entries(),
      ].map(([key, work]) => {
        const same = addons.filter((a) => workKey(a.name) === key);
        return {
          job: 'work',
          workName: work.name,
          when: same.some((a) => a.always)
            ? null
            : same.some((a) => a.usual)
              ? 'usual'
              : 'asked',
          mine: doersOf(kind, work).includes(me),
          minutes: usually(kind, paceWork(work.name)),
        };
      });
    const drying = rows.flatMap((r) => r.service.dryingMinutes || []);
    const side = (job: 'wash' | 'pack'): AboutStep => ({
      job,
      workName: null,
      when: null,
      mine: team.covers(me, job, lineId),
      minutes: usually(kind, job),
    });
    return [
      ...works('before_wash'),
      side('wash'),
      ...(drying.length
        ? [
            {
              job: 'dry' as const,
              workName: null,
              when: null,
              mine: false,
              minutes: { from: Math.min(...drying), to: Math.max(...drying) },
            },
          ]
        : []),
      ...works('after_wash'),
      side('pack'),
    ];
  };

  const jobsOf = (worker: WorkshopStaff) => {
    const works = new Map<string, string>();
    for (const [kind, rows] of kinds) {
      for (const a of rows.flatMap((r) => r.service.addons ?? [])) {
        if (isWorkshopLeg(a.leg) && doersOf(kind, a).includes(worker)) {
          works.set(workKey(a.name), a.name);
        }
      }
    }
    return {
      jobs: (['wash', 'pack'] as const).filter((job) =>
        team.covers(worker, job, lineId),
      ),
      works: [...works.values()],
    };
  };

  const stored = company.washLines?.find((l) => l.id === lineId) ?? null;
  const dries = [...kinds.values()].some((rows) =>
    rows.some((r) => r.hasDrying),
  );
  const names = (areas: PlaceArea[] | null) =>
    (areas ?? [])
      .filter((a) => a.mode !== 'off')
      // «Umumiy» joyning nomi ekranda tarjima qilinadi.
      .map((a) => ({
        name: a.id === 'default' ? null : a.name,
        optional: a.mode === 'optional',
      }));

  return {
    id: lineKey,
    name: line?.name ?? null,
    kinds: [...kinds].map(([key, rows]) => ({
      key,
      name: serviceBaseItemName(rows[0].service),
      itemKind: serviceItemKind(rows[0].service),
      sizes: uniq(rows.map((r) => r.service.sizeName)),
      // Ikkala qismi bo'sh eski yozuvda faqat `variantName` bor.
      types: uniq(
        rows.map((r) =>
          r.service.sizeName || r.service.typeName
            ? r.service.typeName
            : r.service.variantName,
        ),
      ),
      path: pathOf(key, rows),
    })),
    /** Bo'sh ro'yxat — bu bosqichda joy so'ralmaydi. */
    places: {
      intake: names(areasForLine('intake', company, stored)),
      drying: names(dryingAreasFor(company, stored, dries)),
      rack: names(areasForLine('rack', company, stored)),
    },
    me: jobsOf(me),
    people: allStaff
      .filter((w) => w !== me && workerStepsIn(data, w, lineKey).length > 0)
      .map((w) => ({
        id: w.id,
        name: w.fullName,
        avatarUrl: w.avatarUrl,
        ...jobsOf(w),
      })),
  };
}
