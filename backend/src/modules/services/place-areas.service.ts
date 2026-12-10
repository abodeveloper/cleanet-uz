import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  OrderLifecycleStatus,
} from '../../common/enums';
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
  linePlaceIds,
  MULTI_PLACE_STAGES,
  sanitizePlaceAreas,
  sanitizeStageLayout,
  stageAreas,
  type PlaceArea,
  type PlaceStage,
  type StoredPlaceAreas,
  type WashLine,
} from '../../common/settings/place-areas';
import { Company } from '../../entities/company.entity';
import {
  slotCodes,
  slotKey,
  type SlotLayout,
} from '../../common/settings/slot-layouts';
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

/** Buyum shu bosqichda qaysi hududda turgani (`order_items`). */
const AREA_COLUMN: Record<PlaceStage, string> = {
  intake: 'intake_area_id',
  drying: 'drying_area_id',
  rack: 'rack_area_id',
};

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
    return this.change(async (company, manager) => {
      const layout = sanitizeStageLayout(s, dto.layout);
      // Joy nomi o'zgarsa ichida turgan buyumlar ham yangi nomga o'tadi,
      // aks holda ular eski nom bilan «ro'yxatdan tashqari» qolardi.
      const before = stageAreas(s, company).find(
        (a) => a.id === (id ?? ''),
      )?.layout;
      if (id && before) {
        await this.renameSlots(manager, company.id, s, id, before, layout);
      }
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
      if (!name) throw new BadRequestException('Nomini kiriting');
      const stored = sanitizePlaceAreas(company.placeAreas);
      const list = [...((stored[s] ?? []) as PlaceArea[])];
      const sameName = (a: PlaceArea) =>
        a.id !== id &&
        a.name.toLocaleLowerCase('uz') === name.toLocaleLowerCase('uz');
      if (list.some(sameName) || name.toLocaleLowerCase('uz') === 'umumiy') {
        throw new ConflictException('Bu nom band');
      }
      const previous = id ? list.find((a) => a.id === id) : undefined;
      // Yuborilmasa avvalgisi qoladi (tahrirlash oynasi tugmaga tegmaydi).
      const active = dto.active ?? previous?.active !== false;
      const area: PlaceArea = {
        id: id ?? randomUUID(),
        name,
        mode: dto.mode,
        layout,
        ...(active ? {} : { active: false }),
      };
      if (id) {
        const at = list.findIndex((a) => a.id === id);
        if (at < 0) throw new NotFoundException('Joy topilmadi');
        list[at] = area;
      } else {
        if (list.length >= PLACE_AREAS_MAX) {
          throw new BadRequestException(
            `Bitta bosqichda ko‘pi bilan ${PLACE_AREAS_MAX} ta joy`,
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
      throw new BadRequestException('«Umumiy» joy o‘chirilmaydi');
    }
    return this.change(async (company, manager) => {
      const stored = sanitizePlaceAreas(company.placeAreas);
      const list = (stored[s] ?? []) as PlaceArea[];
      if (!list.some((a) => a.id === id)) {
        throw new NotFoundException('Joy topilmadi');
      }
      // Ichidagi buyumlar ham «Umumiy»ga o'tadi (bo'limlar bilan bir qoida):
      // yo'q hududga ishora qilgan buyum hech bir xaritada ko'rinmay qolardi.
      // Rad etildi: buyumi bor joyni o'chirishni taqiqlash — rahbar buyumlarni
      // birma-bir ko'chirguncha kutardi; kodi «Umumiy»da bo'lmasa ham u
      // xaritaning «ro'yxatdan tashqari» qismida ko'rinadi.
      await manager.query(
        `UPDATE order_items SET ${AREA_COLUMN[s]} = NULL
          WHERE company_id = $1 AND ${AREA_COLUMN[s]} = $2`,
        [company.id, id],
      );
      company.placeAreas = {
        ...stored,
        [s]: list.filter((a) => a.id !== id),
      } as StoredPlaceAreas;
      // Tanlagan bo'limlardan olib tashlanadi; boshqa joyi qolmasa — «Umumiy».
      company.washLines = (company.washLines ?? []).map((line) => {
        const ids = linePlaceIds(s, line);
        if (!ids.includes(id)) return line;
        const places = { ...line.places };
        const rest = ids.filter((v) => v !== id);
        if (rest.length && MULTI_PLACE_STAGES.includes(s)) places[s] = rest;
        else delete places[s];
        return { ...line, places };
      });
    });
  }

  async setLinePlaces(lineId: string, dto: LinePlacesDto) {
    return this.change((company) => {
      const lines = company.washLines ?? [];
      const line = lines.find((l) => l.id === lineId);
      if (!line) throw new NotFoundException('Bo‘lim topilmadi');
      for (const [stage, raw] of Object.entries(dto.places ?? {})) {
        const values = Array.isArray(raw) ? raw : [raw];
        if (!values.length) throw new BadRequestException('Joyni tanlang');
        if (
          values.length > 1 &&
          !MULTI_PLACE_STAGES.includes(stage as PlaceStage)
        ) {
          throw new BadRequestException('Qabulda bitta joy tanlanadi');
        }
        for (const value of values) {
          const known =
            value === DEFAULT_AREA_ID ||
            value === AREA_NOT_ASKED ||
            (PLACE_STAGES.includes(stage as PlaceStage) &&
              stageAreas(stage as PlaceStage, company).some(
                (a) => a.id === value,
              ));
          if (!known) throw new BadRequestException('Joy topilmadi');
        }
      }
      company.washLines = lines.map((l) =>
        l.id === lineId
          ? {
              // Eski `dryingHours` (bo'lim quritish vaqti) olib tashlanadi —
              // u endi buyum turida (`Service.dryingMinutes`).
              ...withoutDryingHours(l),
              places: sanitizeLinePlaces(dto.places, company),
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
  private async change(
    run: (company: Company, manager: EntityManager) => void | Promise<void>,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const [before, after, company] = await this.companyRepo.manager.transaction(
      async (manager) => {
        const row = await manager.findOneOrFail(Company, {
          where: { id: companyId },
          select: COMPANY_FIELDS_READ,
          lock: { mode: 'pessimistic_write' },
        });
        const was = this.summary(row);
        await run(row, manager);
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

  /**
   * Joy tartibi bo'yicha eski → yangi kod (faqat o'zgarganlari). Bitta
   * CASE bilan: almashtirish (A ↔ B) ham to'g'ri chiqadi. Faqat shu joyda
   * HOZIR turgan buyumlar — bandlik bilan bir xil holatlar; tarix tegilmaydi.
   */
  private async renameSlots(
    manager: EntityManager,
    companyId: string,
    stage: PlaceStage,
    areaId: string,
    before: SlotLayout,
    after: SlotLayout,
  ) {
    const was = slotCodes(before);
    const now = slotCodes(after);
    const pairs: [string, string][] = [];
    for (let i = 0; i < Math.min(was.length, now.length); i += 1) {
      if (slotKey(was[i]) !== slotKey(now[i])) pairs.push([was[i], now[i]]);
    }
    if (!pairs.length) return;
    const params: unknown[] = [companyId, areaId, DEFAULT_AREA_ID];
    const whens: string[] = [];
    const keys: string[] = [];
    for (const [from, to] of pairs) {
      params.push(slotKey(from), to);
      const k = `$${params.length - 1}`;
      keys.push(k);
      whens.push(`WHEN ${k} THEN $${params.length}`);
    }
    // `slotKey` bilan bir xil kalit: registr va ortiqcha bo'shliq farq qilmaydi.
    const keyOf = (col: string) =>
      `UPPER(REGEXP_REPLACE(TRIM(${col}), '\\s+', ' ', 'g'))`;
    const swap = (col: string) =>
      `CASE ${keyOf(col)} ${whens.join(' ')} ELSE ${col} END`;
    const match = (col: string) => `${keyOf(col)} IN (${keys.join(', ')})`;
    const S = OrderLifecycleStatus;
    const statusList = (list: string[]) => list.map((v) => `'${v}'`).join(', ');
    if (stage === 'drying') {
      await manager.query(
        `UPDATE order_items SET drying_location = ${swap('drying_location')}
          WHERE company_id = $1 AND COALESCE(drying_area_id, $3) = $2
            AND item_status IN (${statusList([S.WASHED])})
            AND ${match('drying_location')}`,
        params,
      );
    } else if (stage === 'rack') {
      const placed = statusList([
        S.PACKAGING,
        S.PACKAGED,
        S.PENDING_STORAGE,
        S.READY_FOR_DELIVERY,
      ]);
      await manager.query(
        `UPDATE order_items SET rack_number = ${swap('rack_number')}
          WHERE company_id = $1 AND COALESCE(rack_area_id, $3) = $2
            AND item_status IN (${placed})
            AND ${match('rack_number')}`,
        params,
      );
    } else {
      const atIntake = statusList([S.QUEUED, S.WASHING]);
      // Qabul joyi buyumda yoki (bo'sh bo'lsa) buyurtmada turadi.
      await manager.query(
        `UPDATE orders o SET intake_location = ${swap('o.intake_location')}
          WHERE o.company_id = $1 AND ${match('o.intake_location')}
            AND EXISTS (SELECT 1 FROM order_items i
                         WHERE i.order_id = o.id AND i.intake_location IS NULL
                           AND COALESCE(i.intake_area_id, $3) = $2
                           AND i.item_status IN (${atIntake}))`,
        params,
      );
      await manager.query(
        `UPDATE order_items SET intake_location = ${swap('intake_location')}
          WHERE company_id = $1 AND COALESCE(intake_area_id, $3) = $2
            AND item_status IN (${atIntake})
            AND ${match('intake_location')}`,
        params,
      );
    }
  }

  /** Jurnal uchun bir qator matn: «Quritish: Umumiy (majburiy, 5), Rotor (ixtiyoriy, 6)». */
  private summary(company: Company) {
    const out: Record<string, string> = {};
    for (const s of PLACE_STAGES) {
      out[`placeAreas.${s}`] = stageAreas(s, company)
        .map(
          (a) =>
            `${a.name} (${a.mode}, ${a.layout.rows * (a.layout.columns || 1)}${a.active === false ? ', o‘chirilgan' : ''})`,
        )
        .join(', ');
    }
    for (const line of company.washLines ?? []) {
      out[`washLine.${line.name}`] = JSON.stringify({
        places: line.places ?? {},
      });
    }
    return out;
  }

  private present(company: Company) {
    const placesOf = (
      l: { places?: Company['washLines'][number]['places'] },
      s: PlaceStage,
    ) => {
      const ids = linePlaceIds(s, l);
      return ids.length ? ids : [DEFAULT_AREA_ID];
    };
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
          active: area.active !== false,
          // Belgilagan bo'limlar (joy o'chirilgan bo'lsa ham — qayta yoqilsa
          // ular yana ishlatadi).
          lineIds: lines
            .filter((l) => placesOf(l, s).includes(area.id))
            .map((l) => l.id),
        })),
      ]),
    );
    return {
      stages,
      lines: lines.map((l) => ({
        id: l.id,
        name: l.name,
        // Qabul — bitta id; quritish/javon — ro'yxat (bo'sh emas).
        places: Object.fromEntries(
          PLACE_STAGES.map((s) => [
            s,
            MULTI_PLACE_STAGES.includes(s) ? placesOf(l, s) : placesOf(l, s)[0],
          ]),
        ),
      })),
    };
  }
}

function withoutDryingHours(line: WashLine): WashLine {
  const { dryingHours: _legacy, ...rest } = line as WashLine & {
    dryingHours?: unknown;
  };
  return rest;
}
