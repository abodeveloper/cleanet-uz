import { KabinetAiChatService } from './kabinet-ai-chat.service';
import { AiAssistantModule } from '../ai-assistant/ai-assistant.module';
import { PromotionsModule } from '../promotions/promotions.module';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { CustomerProfileService } from './customer-profile.service';
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerLocationUpdate } from '../../entities/customer-location-update.entity';
import { Order } from '../../entities/order.entity';
import { Service } from '../../entities/service.entity';
import { TelegramBotSession } from '../../entities/telegram-bot-session.entity';
import { TelegramLinkToken } from '../../entities/telegram-link-token.entity';
import { User } from '../../entities/user.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { TelegramChatPref } from '../../entities/telegram-chat-pref.entity';
import { PortfolioItem } from '../../entities/portfolio-item.entity';
import { Announcement } from '../../entities/announcement.entity';
import { CompanyRahmatModule } from '../rahmat/company-rahmat.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentsModule } from '../payments/payments.module';
import { CustomerBotRequestService } from './customer-bot-request.service';
import { CustomerRatingService } from './customer-rating.service';
import { TelegramCustomerFlowService } from './telegram-customer-flow.service';
import { OrdersModule } from '../orders/orders.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { GeoSearchCache } from '../../entities/geo-search-cache.entity';
import { GeocodeService } from '../driver-tracking/geocode.service';
import { TelegramApiService } from './telegram-api.service';
import { TelegramBotService } from './telegram-bot.service';
import { TelegramCustomerBotService } from './telegram-customer-bot.service';
import { StaffToCustomerService } from './staff-to-customer.service';
import { CustomerPayLinkService } from './customer-pay-link.service';
import { CustomerPayLinkController } from './customer-pay-link.controller';
import { Payment } from '../../entities/payment.entity';
import { TelegramLinkController } from './telegram-link.controller';
import { TelegramLinkService } from './telegram-link.service';
import { TelegramAiChatService } from './telegram-ai-chat.service';
import { TelegramOnSiteTasksService } from './telegram-onsite-tasks.service';
import { TelegramSessionService } from './telegram-session.service';
import { TelegramWebhookController } from './telegram-webhook.controller';
import { PlatformTelegramController } from './platform-telegram.controller';
import { CustomerBotAiBridge } from './customer-bot-ai.bridge';
import { CustomerBotAiReplyService } from './customer-bot-ai-reply.service';
import { TelegramChatController } from './telegram-chat.controller';
import { TelegramChatService } from './telegram-chat.service';
import { LeadBriefService } from './lead-brief.service';
import { TelegramChatMessage } from '../../entities/telegram-chat-message.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { CustomerAddress } from '../../entities/customer-address.entity';
import { CustomerAddressesService } from '../customer-app/customer-addresses.service';
import { CustomerAppTgLogin } from '../../entities/customer-app-tg-login.entity';
import { KabinetWebLoginService } from './kabinet-web-login.service';

@Module({
  imports: [
    // AI yordamchi → Telegram oqimi (erkin matn/ovoz). AiAssistantModule allaqachon
    // TelegramBotModule ni import qiladi; aylanmani buzish uchun forwardRef.
    forwardRef(() => AiAssistantModule),
    DomainAuditModule,
    PlatformSettingsModule,
    OrdersModule,
    PromotionsModule,
    PaymentsModule,
    CompanyRahmatModule,
    NotificationsModule,
    TypeOrmModule.forFeature([
      CustomerAppTgLogin,
      User,
      Customer,
      Company,
      Order,
      Service,
      CustomerLocationUpdate,
      TelegramBotSession,
      TelegramLinkToken,
      TelegramChatPref,
      PortfolioItem,
      Announcement,
      CustomerAddress,
      CustomerOrderRequest,
      TelegramChatMessage,
      NotificationReminder,
      Payment,
      // Matn manzil → pin (DriverTrackingModule emas — tsikl bo‘lmasin).
      GeoSearchCache,
    ]),
  ],
  controllers: [
    CustomerPayLinkController,
    TelegramWebhookController,
    TelegramLinkController,
    PlatformTelegramController,
    TelegramChatController,
  ],
  providers: [
    StaffToCustomerService,
    KabinetWebLoginService,
    KabinetAiChatService,
    CustomerProfileService,
    TelegramApiService,
    TelegramSessionService,
    TelegramLinkService,
    TelegramOnSiteTasksService,
    TelegramAiChatService,
    CustomerBotRequestService,
    CustomerRatingService,
    TelegramCustomerFlowService,
    TelegramBotService,
    TelegramCustomerBotService,
    CustomerPayLinkService,
    GeocodeService,
    CustomerAddressesService,
    CustomerBotAiBridge,
    CustomerBotAiReplyService,
    TelegramChatService,
    LeadBriefService,
  ],
  exports: [
    // AI yordamchi: «mijozga ayt, 10 daqiqada boraman».
    StaffToCustomerService,
    // AI pul amallari: «to'lov havolasini yubor».
    CustomerPayLinkService,
    KabinetWebLoginService,
    KabinetAiChatService,
    CustomerAddressesService,
    CustomerProfileService,
    TelegramApiService,
    TelegramBotService,
    TelegramLinkService,
    // Jim qolgan mijozga eslatma suhbatga yoziladi (`LeadNudgeService`).
    TelegramChatService,
    // Mijoz Mini App'i bot qoidalarini qayta ishlatadi (so'rov, to'lov, baho).
    TelegramCustomerFlowService,
    CustomerBotRequestService,
    CustomerRatingService,
    // AI moduli o'z ishlovchisini shu ko'prikka yozadi (modullar aylanasisiz).
    CustomerBotAiBridge,
    // Instagram AI agenti bot bilan bir MA'LUMOT manbasini ishlatadi.
    CustomerBotAiReplyService,
  ],
})
export class TelegramBotModule {}
