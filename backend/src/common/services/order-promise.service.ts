import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { COMPANY_TIMINGS, resolveAllTimings } from '../settings/timing-rules';
import {
  computePromisedAt,
  type PromiseOrderInput,
} from '../utils/promise-deadline.util';

/**
 * Va'da muddatini korxona sozlamasi bo'yicha hisoblaydi.
 *
 * Sozlama ikki qismdan iborat: `companies.auto_promise_enabled` (umuman
 * hisoblansinmi) va `timing_rules` dagi kun/soat qiymatlari. Ikkalasi bitta
 * so'rovda o'qiladi — hisoblash buyurtma yaratish/qabul qilish oqimida turadi,
 * u yerda ortiqcha so'rovga joy yo'q.
 */
@Injectable()
export class OrderPromiseService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
  ) {}

  /**
   * Va'da qoidasi mijozga ko'rsatish uchun: necha kun va qaysi soat.
   * Qabul formasi shu bilan «qachonga va'da qilinadi» ni YOZMASDAN ko'rsatadi
   * — sanani operator qo'lda kiritmaydi, u turdan kelib chiqadi.
   */
  async rules(companyId: string): Promise<{
    autoPromiseEnabled: boolean;
    standardLeadDays: number;
    expressLeadDays: number;
    promiseHour: number;
  }> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'timingRules', 'autoPromiseEnabled'],
    });
    const timings = resolveAllTimings(company?.timingRules ?? null);
    return {
      autoPromiseEnabled: company?.autoPromiseEnabled ?? true,
      standardLeadDays: timings[COMPANY_TIMINGS.STANDARD_LEAD_DAYS],
      expressLeadDays: timings[COMPANY_TIMINGS.EXPRESS_LEAD_DAYS],
      promiseHour: timings[COMPANY_TIMINGS.PROMISE_HOUR],
    };
  }

  /**
   * Hisoblangan va'da. `null` — korxonada avtomatik va'da o'chirilgan yoki
   * hisoblab bo'lmadi (joyida yuvish tashrifi rejalashtirilmagan).
   */
  async compute(
    companyId: string,
    order: PromiseOrderInput,
  ): Promise<Date | null> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'timingRules', 'autoPromiseEnabled'],
    });
    if (company && !company.autoPromiseEnabled) return null;
    return computePromisedAt(
      order,
      resolveAllTimings(company?.timingRules ?? null),
    );
  }

  /**
   * Buyurtma qatoriga yangi va'dani qo'yadi va o'zgargan-o'zgarmaganini
   * qaytaradi (jurnalga `changes` yozish uchun).
   *
   * Qo'lda kiritilgan va'da (`promiseManual`) HECH QACHON bosilmaydi:
   * operator mijoz bilan boshqa sanaga kelishgan bo'lishi mumkin.
   */
  async refresh<
    T extends PromiseOrderInput & {
      companyId: string;
      promisedAt: Date | null;
      promiseManual: boolean;
    },
  >(order: T): Promise<{ from: Date | null; to: Date | null } | null> {
    if (order.promiseManual) return null;
    const next = await this.compute(order.companyId, order);
    if (!next) return null;
    const from = order.promisedAt ?? null;
    if (from && from.getTime() === next.getTime()) return null;
    order.promisedAt = next;
    return { from, to: next };
  }
}
