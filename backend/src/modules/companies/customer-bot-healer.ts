import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { CompaniesService } from './companies.service';

/**
 * Production server ishga tushganda korxona mijoz botlarini tekshiradi va
 * farq bo'lsa tuzatadi (`CompaniesService.healCustomerBots`): webhook,
 * buyruqlar, tavsif, nom.
 *
 * FAQAT production'da: lokal muhit ishga tushganda botlarni o'ziga
 * ko'chirib, ishlayotgan serverni uzib qo'ymasin (lokal bazada production
 * tokeni bo'lishi mumkin). Ishga tushishni to'xtatmaydi — xato logga.
 */
@Injectable()
export class CustomerBotHealer implements OnApplicationBootstrap {
  private readonly logger = new Logger(CustomerBotHealer.name);

  constructor(private readonly companies: CompaniesService) {}

  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV !== 'production') return;
    void this.companies
      .healCustomerBots()
      .then(({ checked, fixed }) => {
        if (checked) {
          this.logger.log(`Korxona botlari: ${checked} ta tekshirildi, ${fixed} tasi yangilandi`);
        }
      })
      .catch((err) =>
        this.logger.warn(`Korxona botlari tekshirilmadi: ${String(err)}`),
      );
  }
}
