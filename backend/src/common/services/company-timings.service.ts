import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import {
  resolveAllTimings,
  resolveTiming,
  type CompanyTimingCode,
  type ResolvedTimings,
} from '../settings/timing-rules';

/**
 * Korxonaning vaqt qoidalarini o'qiydi.
 *
 * Rejalashtiruvchi (scheduler) bir tikda BARCHA korxonalarning buyurtmalarini
 * ko'rib chiqadi, shuning uchun `forCompanies` bilan bitta so'rovda hammasini
 * oladi — har buyurtma uchun alohida so'rov yozib bo'lmaydi.
 */
@Injectable()
export class CompanyTimingsService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
  ) {}

  async resolveAll(companyId: string): Promise<ResolvedTimings> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'timingRules'],
    });
    return resolveAllTimings(company?.timingRules ?? null);
  }

  async valueOf(
    companyId: string,
    code: CompanyTimingCode,
  ): Promise<number> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'timingRules'],
    });
    return resolveTiming(code, company?.timingRules ?? null);
  }

  /** Bir nechta korxona uchun — scheduler bitta tikda ishlatadi. */
  async forCompanies(
    companyIds: string[],
  ): Promise<Map<string, ResolvedTimings>> {
    const unique = [...new Set(companyIds)].filter(Boolean);
    const map = new Map<string, ResolvedTimings>();
    if (unique.length === 0) return map;
    const rows = await this.companyRepo.find({
      where: { id: In(unique) },
      select: ['id', 'timingRules'],
    });
    for (const row of rows) {
      map.set(row.id, resolveAllTimings(row.timingRules ?? null));
    }
    // Topilmagan korxona — defaultlar bilan ishlaydi.
    for (const id of unique) {
      if (!map.has(id)) map.set(id, resolveAllTimings(null));
    }
    return map;
  }
}
