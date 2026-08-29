import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import {
  normalizeFieldValue,
  resolveAllFieldModes,
  resolveFieldMode,
  type CompanyFieldCode,
  type CompanyFieldRules,
  type FieldMode,
} from '../settings/field-rules';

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

  private async stored(companyId: string): Promise<CompanyFieldRules | null> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'fieldRules'],
    });
    return company?.fieldRules ?? null;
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
}
