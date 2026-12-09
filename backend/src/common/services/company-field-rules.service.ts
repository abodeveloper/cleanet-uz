import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import {
  DEFAULT_AREA_ID,
  areaForLine,
  areasForLine,
  stageAreas,
  type PlaceArea,
  type PlaceStage,
} from '../settings/place-areas';
import {
  normalizeFieldValue,
  resolveAllFieldModes,
  resolveFieldMode,
  COMPANY_FIELDS,
  type CompanyFieldCode,
  type CompanyFieldRules,
  type FieldMode,
} from '../settings/field-rules';
import {
  isSlotLayoutConfigured,
  normalizeSlotCode,
  resolveExpressSlots,
  resolvePackagingRacks,
  resolveWarehouseLocations,
  slotCode,
  type ExpressSlotLayout,
  type PackagingRackLayout,
  type WarehouseLocationLayout,
  type SlotLayout,
} from '../settings/slot-layouts';

/**
 * «Jismoniy joy» maydonlarining rejimini o'qiydi va kiritilgan qiymatni
 * shu rejim bo'yicha tekshiradi. Kesh yo'q — birlamchi kalit bo'yicha bitta
 * o'qish, sozlama esa darhol kuchga kirishi kerak.
 */
@Injectable()
export class CompanyFieldRulesService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
  ) {}

  /** Hamma sozlama bitta o'qishda — maydon rejimi va sxemasi birga kerak. */
  private async settings(companyId: string): Promise<{
    fieldRules: CompanyFieldRules | null;
    grid: PackagingRackLayout;
    drying: ExpressSlotLayout;
    intake: ExpressSlotLayout;
    warehouse: WarehouseLocationLayout;
  }> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: [
        'id',
        'fieldRules',
        'packagingRacks',
        'dryingLocations',
        'intakeLocations',
        'warehouseLocations',
      ],
    });
    return {
      fieldRules: company?.fieldRules ?? null,
      grid: resolvePackagingRacks(company?.packagingRacks),
      drying: resolveExpressSlots(company?.dryingLocations),
      intake: resolveExpressSlots(company?.intakeLocations),
      warehouse: resolveWarehouseLocations(company?.warehouseLocations),
    };
  }

  private async stored(companyId: string): Promise<CompanyFieldRules | null> {
    return (await this.settings(companyId)).fieldRules;
  }

  /** Qadoqlash javoni sxemasi; sozlanmagan bo'lsa `rows: 0`. */
  async packagingGrid(companyId: string): Promise<PackagingRackLayout> {
    return (await this.settings(companyId)).grid;
  }

  /** Quritish joylari sxemasi (chiziqli + tezkor belgilari). */
  async dryingLayout(companyId: string): Promise<ExpressSlotLayout> {
    return (await this.settings(companyId)).drying;
  }

  /** Sexdagi qabul joyi sxemasi (chiziqli + tezkor belgilari). */
  async intakeLayout(companyId: string): Promise<ExpressSlotLayout> {
    return (await this.settings(companyId)).intake;
  }

  /** Ombor joylari sxemasi (chiziqli, tezkor belgisisiz). */
  async warehouseLayout(companyId: string): Promise<WarehouseLocationLayout> {
    return (await this.settings(companyId)).warehouse;
  }

  async modeFor(
    companyId: string,
    field: CompanyFieldCode,
  ): Promise<FieldMode> {
    return resolveFieldMode(field, await this.stored(companyId));
  }

  async resolveAll(
    companyId: string,
  ): Promise<Record<CompanyFieldCode, FieldMode>> {
    return resolveAllFieldModes(await this.stored(companyId));
  }

  /**
   * Kiritilgan joyni rejim bo'yicha tekshirib saqlanadigan qiymatga aylantiradi.
   * Majburiy bo'lib bo'sh kelsa — 400 (`emptyMessage` matni bilan).
   */
  async normalize(
    companyId: string,
    field: CompanyFieldCode,
    value: string | null | undefined,
    emptyMessage: string,
  ): Promise<string | null> {
    const mode = await this.modeFor(companyId, field);
    const result = normalizeFieldValue(mode, value);
    if (!result.ok) {
      throw new BadRequestException(emptyMessage);
    }
    return result.value;
  }

  /**
   * Qadoqlash javoni — rejim (majburiy/ixtiyoriy/o'chirilgan) VA to'r
   * bo'yicha tekshiradi. To'r sozlangan bo'lsa qiymat aynan mavjud joy
   * kodi bo'lishi shart (`a1` → `A1` ga keltiriladi), aks holda erkin matn.
   *
   * To'rdan tashqaridagi kod jimgina saqlanib qolsa, buyum yo'q joyda
   * «turgan» bo'lardi va uni izlagan odam javonni behuda aylanardi.
   */
  async normalizePackagingRack(
    companyId: string,
    value: string | null | undefined,
    emptyMessage: string,
  ): Promise<string | null> {
    const { fieldRules, grid } = await this.settings(companyId);
    const mode = resolveFieldMode(COMPANY_FIELDS.PACKAGING_RACK, fieldRules);
    const result = normalizeFieldValue(mode, value);
    if (!result.ok) {
      throw new BadRequestException(emptyMessage);
    }
    return matchSlot(grid, result.value);
  }

  /**
   * To'r sozlangan bo'lsa joy kodini tekshiradi (rejimga tegmaydi) —
   * javon ixtiyoriy bo'lgan chaqiruvlar uchun.
   */
  async assertRackSlot(
    companyId: string,
    value: string | null | undefined,
  ): Promise<string | null> {
    return matchSlot(await this.packagingGrid(companyId), value);
  }

  /**
   * Quritish joyi — rejim VA sxema bo'yicha tekshiradi (javon bilan bir xil
   * qoida). Sxema sozlanmagan bo'lsa qiymat erkin matn bo'lib qolaveradi.
   */
  async normalizeDryingLocation(
    companyId: string,
    value: string | null | undefined,
    emptyMessage: string,
  ): Promise<string | null> {
    const { fieldRules, drying } = await this.settings(companyId);
    const mode = resolveFieldMode(COMPANY_FIELDS.DRYING_LOCATION, fieldRules);
    const result = normalizeFieldValue(mode, value);
    if (!result.ok) {
      throw new BadRequestException(emptyMessage);
    }
    return matchSlot(drying, result.value, 'Quritish joyi');
  }

  /**
   * Sexdagi qabul joyi — rejim VA sxema bo'yicha (quritish bilan bir xil).
   */
  async normalizeIntakeLocation(
    companyId: string,
    value: string | null | undefined,
    emptyMessage: string,
  ): Promise<string | null> {
    const { fieldRules, intake } = await this.settings(companyId);
    const mode = resolveFieldMode(COMPANY_FIELDS.INTAKE_LOCATION, fieldRules);
    const result = normalizeFieldValue(mode, value);
    if (!result.ok) {
      throw new BadRequestException(emptyMessage);
    }
    return matchSlot(intake, result.value, 'Sexdagi qabul joyi');
  }

  /** Ombor joyi — rejim VA sxema bo'yicha (quritish bilan bir xil). */
  async normalizeWarehouseLocation(
    companyId: string,
    value: string | null | undefined,
    emptyMessage: string,
  ): Promise<string | null> {
    const { fieldRules, warehouse } = await this.settings(companyId);
    const mode = resolveFieldMode(
      COMPANY_FIELDS.WAREHOUSE_LOCATION,
      fieldRules,
    );
    const result = normalizeFieldValue(mode, value);
    if (!result.ok) {
      throw new BadRequestException(emptyMessage);
    }
    return matchSlot(warehouse, result.value, 'Ombor joyi');
  }

  /**
   * Bosqichning hamma hududi («Umumiy» birinchi) va bo'limlar — hudud
   * bo'yicha joy tanlash, bandlik va navbat kartalari uchun bitta o'qish.
   */
  async placeSource(companyId: string) {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: [
        'id',
        'fieldRules',
        'packagingRacks',
        'dryingLocations',
        'intakeLocations',
        'placeAreas',
        'washLines',
      ],
    });
    const source = company ?? ({ washLines: [] } as unknown as Company);
    const lines = source.washLines ?? [];
    /** Bo'lim id'si (xizmatdan) → shu bosqich hududi; `null` — so'ralmaydi. */
    const areaOfLine = <S extends PlaceStage>(
      stage: S,
      lineId: string | null | undefined,
    ): PlaceArea<S> | null =>
      areaForLine(stage, source, lines.find((l) => l.id === lineId) ?? null);
    /** Bo'limning shu bosqichdagi hamma hududi (taklif tartibida); `null` — so'ralmaydi. */
    const areasOfLine = <S extends PlaceStage>(
      stage: S,
      lineId: string | null | undefined,
    ): PlaceArea<S>[] | null =>
      areasForLine(stage, source, lines.find((l) => l.id === lineId) ?? null);
    return { company: source, areaOfLine, areasOfLine };
  }

  /** Bosqich hududi id bo'yicha; noma'lum — «Umumiy». */
  async stageArea<S extends PlaceStage>(
    companyId: string,
    stage: S,
    areaId: string | null | undefined,
  ): Promise<PlaceArea<S>> {
    const { company } = await this.placeSource(companyId);
    const areas = stageAreas(stage, company);
    return areas.find((a) => a.id === (areaId || DEFAULT_AREA_ID)) ?? areas[0];
  }

  /** Buyum bo'limining shu bosqichdagi hududlari; `null` — so'ralmaydi. */
  private async serviceAreaList<S extends PlaceStage>(
    companyId: string,
    stage: S,
    serviceId: string,
  ): Promise<PlaceArea<S>[] | null> {
    const service = await this.companyRepo.manager.findOne(Service, {
      where: { id: serviceId },
      select: ['id', 'washLineId'],
    });
    const { areasOfLine } = await this.placeSource(companyId);
    return areasOfLine(stage, service?.washLineId);
  }

  /**
   * Xodim tanlagan hudud (`areaId`) bo'lim ro'yxatida bo'lishi kerak:
   * o'chirib qo'yilgan yoki boshqa bo'limniki — rad. Yuborilmasa (eski
   * mijoz, mobil) — birinchi hudud.
   */
  private pickArea<S extends PlaceStage>(
    areas: PlaceArea<S>[],
    areaId: string | null | undefined,
  ): PlaceArea<S> {
    if (!areaId) return areas[0];
    const area = areas.find((a) => a.id === areaId);
    if (!area) {
      throw new BadRequestException(
        'Bu joy bo‘limda ishlatilmaydi yoki o‘chirib qo‘yilgan',
      );
    }
    return area;
  }

  /** Xizmat → shu bosqich hududi (bo'limidan); `null` — so'ralmaydi. */
  async serviceAreas<S extends PlaceStage>(
    companyId: string,
    stage: S,
    serviceIds: string[],
  ): Promise<Map<string, PlaceArea<S> | null>> {
    const ids = [...new Set(serviceIds)];
    const services = ids.length
      ? await this.companyRepo.manager.find(Service, {
          where: { id: In(ids) },
          select: ['id', 'washLineId'],
        })
      : [];
    const { areaOfLine } = await this.placeSource(companyId);
    const lineOf = new Map(services.map((s) => [s.id, s.washLineId]));
    return new Map(ids.map((id) => [id, areaOfLine(stage, lineOf.get(id))]));
  }

  /** Buyum bo'limining quritish vaqti (soat); `null` — korxona bo'yicha. */
  async lineDryingHours(
    companyId: string,
    serviceId: string,
  ): Promise<number | null> {
    const service = await this.companyRepo.manager.findOne(Service, {
      where: { id: serviceId },
      select: ['id', 'washLineId'],
    });
    if (!service?.washLineId) return null;
    const { company } = await this.placeSource(companyId);
    const hours = (company.washLines ?? []).find(
      (l) => l.id === service.washLineId,
    )?.dryingHours;
    return typeof hours === 'number' && hours >= 0 ? hours : null;
  }

  /** Hudud rejimi va sxemasi bo'yicha qiymat (hudud allaqachon ma'lum bo'lsa). */
  normalizeInArea(
    area: PlaceArea,
    value: string | null | undefined,
    emptyMessage: string,
    label: string,
  ): string | null {
    const result = normalizeFieldValue(area.mode, value);
    if (!result.ok) throw new BadRequestException(emptyMessage);
    return matchSlot(area.layout, result.value, label);
  }

  /**
   * Quritish joyi / javon — buyum bo'limining HUDUDI bo'yicha: rejim va sxema
   * o'shaniki. Bo'limda bu bosqich so'ralmasa joy yozilmaydi.
   */
  async normalizeAreaPlace(
    companyId: string,
    stage: 'drying' | 'rack',
    serviceId: string,
    value: string | null | undefined,
    emptyMessage: string,
    areaId?: string | null,
  ): Promise<AreaPlace> {
    // «So'ralmaydi» rejimidagi hudud tanlovda yo'q — qolganlari ichidan.
    const areas = (
      (await this.serviceAreaList(companyId, stage, serviceId)) ?? []
    ).filter((a) => a.mode !== 'off');
    if (!areas.length) return { areaId: null, code: null };
    const area = this.pickArea(areas, areaId);
    // Bittasi majburiy bo'lsa joy so'raladi: xodim qaysi biriga qo'ysa ham.
    const mode = areas.some((a) => a.mode === 'required')
      ? 'required'
      : 'optional';
    const result = normalizeFieldValue(mode, value);
    if (!result.ok) throw new BadRequestException(emptyMessage);
    if (!result.value) return { areaId: null, code: null };
    return {
      areaId: area.id === DEFAULT_AREA_ID ? null : area.id,
      code: matchSlot(area.layout, result.value, AREA_LABEL[stage]),
    };
  }

  /** Hudud sxemasi bo'yicha kodni tekshiradi (rejimsiz) — ixtiyoriy joylar uchun. */
  async assertAreaSlot(
    companyId: string,
    stage: 'drying' | 'rack',
    serviceId: string,
    value: string | null | undefined,
    areaId?: string | null,
  ): Promise<AreaPlace> {
    const areas = await this.serviceAreaList(companyId, stage, serviceId);
    if (!areas) return { areaId: null, code: null };
    if (!value?.trim()) return { areaId: null, code: null };
    const area = this.pickArea(areas, areaId);
    return {
      areaId: area.id === DEFAULT_AREA_ID ? null : area.id,
      code: matchSlot(area.layout, value, AREA_LABEL[stage]),
    };
  }

  /** Sxema sozlangan bo'lsa quritish joyi kodini tekshiradi (rejimsiz). */
  async assertDryingSlot(
    companyId: string,
    value: string | null | undefined,
  ): Promise<string | null> {
    return matchSlot(
      await this.dryingLayout(companyId),
      value,
      'Quritish joyi',
    );
  }
}

/** Hudud bo'yicha yozilgan joy: `areaId` null — «Umumiy» hudud. */
export interface AreaPlace {
  areaId: string | null;
  code: string | null;
}

const AREA_LABEL: Record<'drying' | 'rack', string> = {
  drying: 'Quritish joyi',
  rack: 'Javon joyi',
};

/** Bo'sh — tekshirilmaydi; sxema yo'q — erkin matn; bor — aynan joy kodi. */
function matchSlot(
  layout: SlotLayout,
  value: string | null | undefined,
  label = 'Javon joyi',
): string | null {
  const raw = value?.trim() || '';
  if (!raw) return null;
  if (!isSlotLayoutConfigured(layout)) return raw;
  const slot = normalizeSlotCode(layout, raw);
  if (!slot) {
    throw new BadRequestException(
      // Namuna sxemadan olinadi: matritsada «A1», chiziqli javonda «A».
      `${label} ro‘yxatdan tanlanishi kerak (masalan ${slotCode(layout, 0)})`,
    );
  }
  return slot;
}
