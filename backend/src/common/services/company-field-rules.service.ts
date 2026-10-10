import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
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
