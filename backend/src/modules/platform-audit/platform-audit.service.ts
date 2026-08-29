import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Repository } from 'typeorm';
import { DomainAuditEntityType } from '../../common/enums';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { Company } from '../../entities/company.entity';
import { DomainAuditLog } from '../../entities/domain-audit-log.entity';
import { PlatformAuditQueryDto } from './dto/platform-audit-query.dto';

/**
 * Platforma nazorat jurnali — super admin uchun.
 *
 * Korxona darajasidagi jurnal tenant bo'yicha cheklangan, shuning uchun
 * platformaning O'Z amallari (korxona yaratildi/arxivlandi/o'chirildi, obuna
 * uzaytirildi, rahbar tayinlandi) hech kimga ko'rinmasdi: yozuv bor edi-yu,
 * uni ochadigan sahifa yo'q edi. Bu servis shu bo'shliqni yopadi.
 */
@Injectable()
export class PlatformAuditService {
  /** Faqat platforma darajasidagi turlar (mijoz/xizmat yozuvlari emas). */
  private static readonly TYPES = [
    DomainAuditEntityType.COMPANY,
    DomainAuditEntityType.SUBSCRIPTION,
  ];

  constructor(
    @InjectRepository(DomainAuditLog)
    private readonly auditRepo: Repository<DomainAuditLog>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
  ) {}

  async findPaginated(query: PlatformAuditQueryDto) {
    const { page, limit, skip } = resolvePagination(query);
    const dateRange = resolveDateRange(query);
    const search = query.search?.trim();

    const applyFilters = (
      qb: ReturnType<Repository<DomainAuditLog>['createQueryBuilder']>,
    ) => {
      qb.where('a.entityType IN (:...types)', {
        types: query.entityType ? [query.entityType] : PlatformAuditService.TYPES,
      });

      if (query.action) {
        qb.andWhere('a.action = :action', { action: query.action });
      }
      // Ikkala turda ham `entityId` — maqsad korxona (obuna yozuvi ham
      // korxonaga bog'langan), shuning uchun filtr shu ustun bo'yicha.
      if (query.companyId) {
        qb.andWhere('a.entityId = :companyId', { companyId: query.companyId });
      }
      if (dateRange) {
        qb.andWhere('a.createdAt BETWEEN :dateFrom AND :dateTo', {
          dateFrom: dateRange.from,
          dateTo: dateRange.to,
        });
      }
      if (search) {
        const pattern = `%${search}%`;
        qb.andWhere(
          new Brackets((sub) => {
            sub
              .where('actor.fullName ILIKE :pattern', { pattern })
              .orWhere('a.note ILIKE :pattern', { pattern })
              // Korxona nomi bo'yicha — jadvaldan. O'chirilgan korxonada nom
              // faqat snapshotda qoladi, shuning uchun aynan `name` maydoni
              // ham tekshiriladi. Butun JSON bo'yicha qidirish yaramaydi:
              // «Max» so'rovi `waiverMaxAmount` ga ham tushib ketardi.
              .orWhere(
                `a.entity_id IN (SELECT c.id FROM companies c WHERE c.name ILIKE :pattern)`,
                { pattern },
              )
              .orWhere(`a.snapshot->>'name' ILIKE :pattern`, { pattern })
              .orWhere(`a.snapshot->'before'->>'name' ILIKE :pattern`, {
                pattern,
              });
          }),
        );
      }
      return qb;
    };

    const countQb = this.auditRepo.createQueryBuilder('a');
    if (search) countQb.leftJoin('a.actor', 'actor');
    const total = await applyFilters(countQb).getCount();

    const rows = await applyFilters(
      this.auditRepo
        .createQueryBuilder('a')
        .leftJoinAndSelect('a.actor', 'actor'),
    )
      .orderBy('a.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getMany();

    const names = await this.companyNames(rows.map((r) => r.entityId));

    const data = rows.map((row) => ({
      id: row.id,
      entityType: row.entityType,
      entityId: row.entityId,
      action: row.action,
      actorName: row.actor?.fullName ?? null,
      actorRole: row.actorRole,
      note: row.note,
      snapshot: row.snapshot,
      createdAt: row.createdAt,
      // Korxona o'chirilgan bo'lsa nomi jadvalda qolmaydi — o'sha paytdagi
      // nom snapshotda saqlanadi, jurnal esa nomsiz qolmasligi kerak.
      companyName:
        names.get(row.entityId) ?? this.nameFromSnapshot(row.snapshot),
      companyExists: names.has(row.entityId),
    }));

    return buildPaginatedResult(data, total, page, limit);
  }

  private async companyNames(ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter(Boolean))];
    if (unique.length === 0) return new Map();
    const rows = await this.companyRepo.find({
      where: { id: In(unique) },
      select: ['id', 'name'],
    });
    return new Map(rows.map((c) => [c.id, c.name]));
  }

  private nameFromSnapshot(
    snapshot: Record<string, unknown> | null,
  ): string | null {
    if (!snapshot) return null;
    const direct = snapshot.name;
    if (typeof direct === 'string') return direct;
    const before = snapshot.before as Record<string, unknown> | undefined;
    if (before && typeof before.name === 'string') return before.name;
    return null;
  }
}
