import { BonusModule } from '../bonus/bonus.module';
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
import { CompanyRahmatModule } from '../rahmat/company-rahmat.module';
import { CustomerAppController } from './customer-app.controller';
import { CustomerAppService } from './customer-app.service';
import { CustomerEtaService } from '../notifications/customer-eta.service';
import { RoutingService } from '../driver-tracking/routing.service';
import { CustomerFeedService } from '../notifications/customer-feed.service';
import { CustomerAppMessage } from '../../entities/customer-app-message.entity';
import { CustomerAddress } from '../../entities/customer-address.entity';
import { DriverTrackingModule } from '../driver-tracking/driver-tracking.module';
import { CustomerFamilyModule } from '../customer-family/customer-family.module';
import { SmsModule } from '../sms/sms.module';
import { CustomerAppCode } from '../../entities/customer-app-code.entity';
import { CustomerAppSession } from '../../entities/customer-app-session.entity';
import { CustomerAppLoginService } from './customer-app-login.service';
import { CustomerAppSessionsService } from './customer-app-sessions.service';
import { CustomerAppAnnouncementsService } from './customer-app-announcements.service';
import { Announcement } from '../../entities/announcement.entity';
import { Article } from '../../entities/article.entity';
import { CustomerAppArticlesService } from './customer-app-articles.service';
import { PromotionsModule } from '../promotions/promotions.module';

@Module({
  imports: [
    ConfigModule,
    // Sir har chaqiruvda beriladi — xodim tokeni sozlamasidan mustaqil.
    JwtModule.register({}),
    CompanyRahmatModule,
    TelegramBotModule,
    PortfolioModule,
    CustomerFamilyModule,
    // Brauzerda kirish kodi — Cleanet Eskiz hisobi, sarf korxonaga.
    SmsModule,
    // Manzil qidirish va xaritadagi nuqtaning nomi — xodim formasi bilan BITTA servis (navbat, kesh).
    DriverTrackingModule,
    // Promokod tekshiruvi va kanal bonusi — xodim va bot bilan BITTA qoida.
    PromotionsModule,
    // Bonus balansi va ro'yxatdan o'tgani uchun sovg'a.
    BonusModule,
    TypeOrmModule.forFeature([Company, Customer, Order, Service, TelegramChatPref, CustomerAppMessage, CustomerAddress, CustomerAppCode, CustomerAppSession, Announcement, Article]),
  ],
  controllers: [CustomerAppController],
  // Yo'l taxmini — botdagi «yo'lga chiqdi» xabari bilan BIR hisob. Modullar
  // import qilinmaydi (tsikl bo'lmasin) — ikkala servis ham mustaqil.
  providers: [CustomerAppService, CustomerAppAnnouncementsService, CustomerAppArticlesService, CustomerAppLoginService, CustomerAppSessionsService, CustomerEtaService, RoutingService, CustomerFeedService],
})
export class CustomerAppModule {}
