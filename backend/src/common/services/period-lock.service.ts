import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { TenantService } from './tenant.service';

const BUSINESS_OFFSET_MS = 5 * 60 * 60 * 1000; // UTC+5

/**
 * Davr blokirovkasi: kassa yopilgan (closed_at) biznes kunga orqadan moliyaviy
 * yozuv (chiqim, xodim to'lovi, ish haqi) kiritish/o'zgartirishni bloklaydi —
 * aks holda yopilgan kun hisobi jimgina noto'g'ri bo'lib qoladi.
 */
@Injectable()
export class PeriodLockService {
  constructor(
    @InjectRepository(CashCloseRecord)
    private readonly cashCloseRepo: Repository<CashCloseRecord>,
    private readonly tenantService: TenantService,
  ) {}

  /** Sana (timestamp) qaysi biznes kunga (YYYY-MM-DD, UTC+5) tegishli. */
  businessDateOf(at: Date): string {
    return new Date(at.getTime() + BUSINESS_OFFSET_MS)
      .toISOString()
      .slice(0, 10);
  }

  /**
   * Berilgan sana yopilgan kassa kuniga tushsa — xatolik tashlaydi.
   * `label` — xatoda ko'rsatiladigan yozuv turi (masalan "chiqim").
   */
  async assertOpen(at: Date, label = 'yozuv'): Promise<void> {
    const companyId = this.tenantService.requireCompanyId();
    const businessDate = this.businessDateOf(at);
    // Faqat ESKI korxona bo'yicha yopish (`place_id` null) butun kunni
    // qulflaydi. Kassa bo'yicha yopish qulflamaydi: bitta kassir o'z kunini
    // yopgani boshqa kassa yoki rahbarning chiqimini to'smasin. Yopishda
    // kutilgan summa snapshot qilinadi, keyingi harakatlar esa ertangi
    // kun boshidagi qoldiqqa tushadi — hisob buzilmaydi.
    const record = await this.cashCloseRepo.findOne({
      where: { companyId, businessDate, placeId: IsNull() },
      select: { id: true, closedAt: true },
    });
    if (record?.closedAt) {
      throw new BadRequestException(
        `${businessDate} kuni kassa yopilgan — bu sanaga ${label} kiritib/o'zgartirib bo'lmaydi. Avval kassani qayta oching.`,
      );
    }
  }
}
