import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../../entities/company.entity';
import { MarketingCampaign } from '../../entities/marketing-campaign.entity';
import { MarketingSpend } from '../../entities/marketing-spend.entity';
import { MarketingVisit } from '../../entities/marketing-visit.entity';
import { MarketingController } from './marketing.controller';
import { MarketingService } from './marketing.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MarketingCampaign,
      MarketingSpend,
      // Ishlatilmasa ham ro'yxatda: bot va javobsiz qo'ng'iroq unga xom SQL
      // bilan yozadi; ro'yxatsiz lokal sxema (synchronize) uni yaratmasdi.
      MarketingVisit,
      Company,
    ]),
  ],
  controllers: [MarketingController],
  providers: [MarketingService],
  // AI: «qaysi reklama foyda beryapti» (`ads_report`).
  exports: [MarketingService],
})
export class MarketingModule {}
