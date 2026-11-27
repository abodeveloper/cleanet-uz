import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnnouncementDelivery } from '../../entities/announcement-delivery.entity';
import { AnnouncementView } from '../../entities/announcement-view.entity';
import { Announcement } from '../../entities/announcement.entity';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import { TelegramBotModule } from '../telegram-bot/telegram-bot.module';
import { AnnouncementBroadcastService } from './announcement-broadcast.service';
import { AnnouncementsController } from './announcements.controller';
import { AnnouncementsService } from './announcements.service';

@Module({
  imports: [
    // Botga yuborish — korxona boti orqali (`TelegramApiService.sendAnnouncement`).
    TelegramBotModule,
    TypeOrmModule.forFeature([Announcement, AnnouncementDelivery, AnnouncementView, Company, Service]),
  ],
  controllers: [AnnouncementsController],
  providers: [AnnouncementsService, AnnouncementBroadcastService],
})
export class AnnouncementsModule {}
