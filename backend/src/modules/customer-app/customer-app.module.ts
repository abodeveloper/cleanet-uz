import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { Service } from '../../entities/service.entity';
import { TelegramChatPref } from '../../entities/telegram-chat-pref.entity';
import { TelegramBotModule } from '../telegram-bot/telegram-bot.module';
import { PortfolioModule } from '../portfolio/portfolio.module';
import { CompanyClickModule } from '../click/company-click.module';
import { CustomerAppController } from './customer-app.controller';
import { CustomerAppService } from './customer-app.service';

@Module({
  imports: [
    ConfigModule,
    // Sir har chaqiruvda beriladi — xodim tokeni sozlamasidan mustaqil.
    JwtModule.register({}),
    CompanyClickModule,
    TelegramBotModule,
    PortfolioModule,
    TypeOrmModule.forFeature([Company, Customer, Order, Service, TelegramChatPref]),
  ],
  controllers: [CustomerAppController],
  providers: [CustomerAppService],
})
export class CustomerAppModule {}
