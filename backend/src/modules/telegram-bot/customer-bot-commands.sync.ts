import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, IsNull, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { companyHasCustomerBot } from '../companies/company-telegram.util';
import { TelegramApiService } from './telegram-api.service';
import { CUSTOMER_BOT_COMMANDS } from './telegram-customer-copy';

/**
 * Server ishga tushganda korxona botlarining buyruqlar menyusini qayta
 * yozadi. Menyu Telegram tomonida saqlanadi va ilgari faqat rahbar bot
 * sozlamasini SAQLAGANDA yangilanardi: yangi buyruq qo'shilgach, eski
 * korxonalarda u botda ishlar, lekin menyuda ko'rinmasdi.
 *
 * Idempotent va yengil (har botga ikki so'rov). Ishga tushishni
 * to'xtatmaydi: xato faqat logga yoziladi.
 */
@Injectable()
export class CustomerBotCommandsSync implements OnApplicationBootstrap {
  private readonly logger = new Logger(CustomerBotCommandsSync.name);

  constructor(
    private readonly api: TelegramApiService,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
  ) {}

  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test') return;
    void this.syncAll().catch((err) =>
      this.logger.warn(`Bot buyruqlari yangilanmadi: ${String(err)}`),
    );
  }

  async syncAll(): Promise<number> {
    const companies = await this.companyRepo.find({
      where: { telegramBotToken: Not(IsNull()), isActive: true },
      select: ['id', 'telegramBotToken', 'telegramBotUsername'],
    });
    let synced = 0;
    for (const company of companies) {
      if (!companyHasCustomerBot(company)) continue;
      const token = company.telegramBotToken!.trim();
      const ok = await this.api.setMyCommands(CUSTOMER_BOT_COMMANDS.uz, token);
      await this.api.setMyCommands(CUSTOMER_BOT_COMMANDS.ru, token, 'ru');
      if (ok) synced += 1;
    }
    if (companies.length) {
      this.logger.log(
        `Korxona botlari buyruqlari: ${synced}/${companies.length}`,
      );
    }
    return synced;
  }
}
