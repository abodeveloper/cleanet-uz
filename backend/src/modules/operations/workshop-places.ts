import type { EntityManager } from 'typeorm';
import {
  COMPANY_FIELDS,
  resolveFieldMode,
} from '../../common/settings/field-rules';
import {
  areasForLine,
  DEFAULT_AREA_ID,
  dryingAreasFor,
  PLACE_STAGES,
  stageAreas,
  type PlaceStage,
} from '../../common/settings/place-areas';
import {
  resolveWarehouseLocations,
  type ExpressSlotLayout,
  type SlotLayout,
} from '../../common/settings/slot-layouts';
import { Company } from '../../entities/company.entity';

/**
 * «JOYLAR» sahifasining SXEMASI: qaysi bosqichda qanday joylar bor va ularni qaysi
 * bo'lim ishlatadi. Nima turgani bu yerda EMAS — u «Buyumlar» ro'yxatidan sanaladi
 * (`loadItemList`), ikki sahifadagi son bir-biriga teng chiqsin.
 */
export async function loadPlaceMap(manager: EntityManager, companyId: string) {
  const company = await manager.findOne(Company, {
    where: { id: companyId },
    select: [
      'id',
      'fieldRules',
      'intakeLocations',
      'dryingLocations',
      'packagingRacks',
      'warehouseLocations',
      'placeAreas',
      'washLines',
    ],
  });
  const source = company ?? {};
  const lines = company?.washLines ?? [];
  const usedBy = (stage: PlaceStage, areaId: string) =>
    lines
      .filter((line) =>
        (stage === 'drying'
          ? dryingAreasFor(source, line, true)
          : areasForLine(stage, source, line)
        )?.some((a) => a.id === areaId),
      )
      .map((line) => line.name);
  const layoutOf = (layout: SlotLayout | ExpressSlotLayout) => ({
    mode: layout.mode,
    rows: layout.rows,
    columns: layout.columns,
    names: layout.names ?? [],
    express: 'express' in layout ? layout.express : [],
  });
  return {
    stages: [
      ...PLACE_STAGES.map((stage) => ({
        stage,
        areas: stageAreas(stage, source).map((area) => ({
          id: area.id,
          /** `null` — «Umumiy»: nomi ekranda tarjima qilinadi. */
          name: area.id === DEFAULT_AREA_ID ? null : area.name,
          mode: area.mode,
          active: area.active !== false,
          layout: layoutOf(area.layout),
          lines: usedBy(stage, area.id),
        })),
      })),
      {
        stage: 'warehouse' as const,
        areas: [
          {
            id: DEFAULT_AREA_ID,
            name: null,
            mode: resolveFieldMode(
              COMPANY_FIELDS.WAREHOUSE_LOCATION,
              company?.fieldRules,
            ),
            active: true,
            layout: layoutOf(
              resolveWarehouseLocations(company?.warehouseLocations),
            ),
            lines: [] as string[],
          },
        ],
      },
    ],
  };
}
