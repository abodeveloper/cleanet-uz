import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DomainAuditAction, DomainAuditEntityType } from '../../common/enums';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { TenantService } from '../../common/services/tenant.service';
import {
  AREA_NOT_ASKED,
  DEFAULT_AREA_ID,
  PLACE_AREAS_MAX,
  PLACE_STAGES,
  STAGE_FIELD,
  cleanAreaName,
  sanitizeLinePlaces,
  sanitizePlaceAreas,
  sanitizeStageLayout,
  stageAreas,
  type PlaceArea,
  type PlaceStage,
  type StoredPlaceAreas,
} from '../../common/settings/place-areas';
import { Company } from '../../entities/company.entity';
import { LinePlacesDto, SavePlaceAreaDto } from './dto/place-areas.dto';

const COMPANY_FIELDS_READ: (keyof Company)[] = [
  'id',
  'fieldRules',
  'intakeLocations',
  'dryingLocations',
  'packagingRacks',
  'placeAreas',
  'washLines',
];

/**
 * Sexdagi joy hududlari (`common/settings/place-areas.ts`). «Umumiy» hudud
 * korxonaning hozirgi joy sozlamasi — u shu ustunlarga yoziladi, qolganlari
 * `place_areas` da. Bo'limning tanlovi `wash_lines[].places` da.
 */
@Injectable()
export class PlaceAreasService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly tenantService: TenantService,
    private readonly domainAudit: DomainAuditService,
  ) {}

  async overview() {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.companyRepo.findOneOrFail({
      where: { id: companyId },
      select: COMPANY_FIELDS_READ,
    });
    return this.present(company);
  }

  /** `id` null — yangi hudud; `default` — korxonaning hozirgi sozlamasi. */
  async saveArea(stage: string, id: string | null, dto: SavePlaceAreaDto) {
    const s = this.stage(stage);
    return this.change((company) => {
      const layout = sanitizeStageLayout(s, dto.layout);
      if (id === DEFAULT_AREA_ID) {
        company.fieldRules = {
          ...(company.fieldRules ?? {}),
          [STAGE_FIELD[s]]: dto.mode,
        };
        if (s === 'intake') company.intakeLocations = layout as never;
        else if (s === 'drying') company.dryingLocations = layout as never;
        else company.packagingRacks = layout as never;
        return;
      }
      const name = cleanAreaName(dto.name);
      if (!name) throw new BadRequestException('Hudud nomini kiriting');
      const stored = sanitizePlaceAreas(company.placeAreas);
      const list = [...((stored[s] ?? []) as PlaceArea[])];
      const sameName = (a: PlaceArea) =>
        a.id !== id &&
        a.name.toLocaleLowerCase('uz') === name.toLocaleLowerCase('uz');
      if (list.some(sameName) || name.toLocaleLowerCase('uz') === 'umumiy') {
        throw new ConflictException('Bunday hudud bor');
      }
      const area: PlaceArea = {
        id: id ?? randomUUID(),
        name,
        mode: dto.mode,
        layout,
      };
      if (id) {
        const at = list.findIndex((a) => a.id === id);
        if (at < 0) throw new NotFoundException('Hudud topilmadi');
        list[at] = area;
      } else {
        if (list.length >= PLACE_AREAS_MAX) {
          throw new BadRequestException(
            `Bitta bosqichda ko‘pi bilan ${PLACE_AREAS_MAX} ta hudud`,
          );
        }
        list.push(area);
      }
      company.placeAreas = { ...stored, [s]: list } as StoredPlaceAreas;
    });
  }

  /** Hudud o'chsa uni tanlagan bo'limlar «Umumiy»ga qaytadi. */
  async removeArea(stage: string, id: string) {
    const s = this.stage(stage);
    if (id === DEFAULT_AREA_ID) {
      throw new BadRequestException('«Umumiy» hudud o‘chirilmaydi');
    }
    return this.change((company) => {
      const stored = sanitizePlaceAreas(company.placeAreas);
      const list = (stored[s] ?? []) as PlaceArea[];
      if (!list.some((a) => a.id === id)) {
        throw new NotFoundException('Hudud topilmadi');
      }
      company.placeAreas = {
        ...stored,
        [s]: list.filter((a) => a.id !== id),
      } as StoredPlaceAreas;
      company.washLines = (company.washLines ?? []).map((line) => {
        if (line.places?.[s] !== id) return line;
        const places = { ...line.places };
        delete places[s];
        return { ...line, places };
      });
    });
  }

  async setLinePlaces(lineId: string, dto: LinePlacesDto) {
    return this.change((company) => {
      const lines = company.washLines ?? [];
      const line = lines.find((l) => l.id === lineId);
      if (!line) throw new NotFoundException('Bo‘lim topilmadi');
      for (const [stage, value] of Object.entries(dto.places ?? {})) {
        const known =
          value === DEFAULT_AREA_ID ||
          value === AREA_NOT_ASKED ||
          (PLACE_STAGES.includes(stage as PlaceStage) &&
            stageAreas(stage as PlaceStage, company).some(
              (a) => a.id === value,
            ));
        if (!known) throw new BadRequestException('Hudud topilmadi');
      }
      company.washLines = lines.map((l) =>
        l.id === lineId
          ? {
              ...l,
              places: sanitizeLinePlaces(dto.places, company),
              dryingHours:
                dto.dryingHours === undefined
                  ? (l.dryingHours ?? null)
                  : dto.dryingHours,
            }
          : l,
      );
    });
  }

  private stage(stage: string): PlaceStage {
    if (!PLACE_STAGES.includes(stage as PlaceStage)) {
      throw new BadRequestException('Bunday bosqich yo‘q');
    }
    return stage as PlaceStage;
  }

  /** Korxona qatori qulflanadi — ikki rahbar bir vaqtda yozsa biri yo'qolmasin. */
  private async change(run: (company: Company) => void) {
    const companyId = this.tenantService.requireCompanyId();
    const [before, after, company] = await this.companyRepo.manager.transaction(
      async (manager) => {
        const row = await manager.findOneOrFail(Company, {
          where: { id: companyId },
          select: COMPANY_FIELDS_READ,
          lock: { mode: 'pessimistic_write' },
        });
        const was = this.summary(row);
        run(row);
        await manager.update(Company, companyId, {
          fieldRules: row.fieldRules,
          intakeLocations: row.intakeLocations,
          dryingLocations: row.dryingLocations,
          packagingRacks: row.packagingRacks,
          placeAreas: row.placeAreas,
          washLines: row.washLines,
        });
        return [was, this.summary(row), row] as const;
      },
    );
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      await this.domainAudit.record({
        entityType: DomainAuditEntityType.COMPANY,
        entityId: companyId,
        action: DomainAuditAction.UPDATE,
        snapshot: { before, after },
      } as Parameters<DomainAuditService['record']>[0]);
    }
    return this.present(company);
  }

  /** Jurnal uchun bir qator matn: «Quritish: Umumiy (majburiy, 5), Rotor (ixtiyoriy, 6)». */
  private summary(company: Company) {
    const out: Record<string, string> = {};
    for (const s of PLACE_STAGES) {
      out[`placeAreas.${s}`] = stageAreas(s, company)
        .map(
          (a) =>
            `${a.name} (${a.mode}, ${a.layout.rows * (a.layout.columns || 1)})`,
        )
        .join(', ');
    }
    for (const line of company.washLines ?? []) {
      out[`washLine.${line.name}`] = JSON.stringify({
        places: line.places ?? {},
        dryingHours: line.dryingHours ?? null,
      });
    }
    return out;
  }

  private present(company: Company) {
    // O'chirilgan hududga ishora — «Umumiy» (o'qishdagi qoida bilan bir xil).
    const lines = (company.washLines ?? []).map((l) => ({
      ...l,
      places: sanitizeLinePlaces(l.places, company),
    }));
    const stages = Object.fromEntries(
      PLACE_STAGES.map((s) => [
        s,
        stageAreas(s, company).map((area) => ({
          ...area,
          isDefault: area.id === DEFAULT_AREA_ID,
          lineIds: lines
            .filter((l) => (l.places?.[s] ?? DEFAULT_AREA_ID) === area.id)
            .map((l) => l.id),
        })),
      ]),
    );
    return {
      stages,
      lines: lines.map((l) => ({
        id: l.id,
        name: l.name,
        places: Object.fromEntries(
          PLACE_STAGES.map((s) => [s, l.places?.[s] ?? DEFAULT_AREA_ID]),
        ),
        dryingHours: l.dryingHours ?? null,
      })),
    };
  }
}
