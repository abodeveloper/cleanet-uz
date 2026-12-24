import { CustomerGift } from '../../entities/customer-gift.entity';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BonusLot } from '../../entities/bonus-lot.entity';
import { BonusRedemption } from '../../entities/bonus-redemption.entity';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { BonusController } from './bonus.controller';
import { BonusListsService } from './bonus-lists.service';
import { BonusService } from './bonus.service';
import { CustomerGiftsService } from './customer-gifts.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { BonusSweepService } from './bonus-sweep.service';

/** Mijoz bonus dasturi — `docs/agents/orders/bonus.md`. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      BonusLot,
      BonusRedemption,
      Company,
      Customer,
      CustomerGift,
    ]),
    // Sovg'a va bonus xabarlari (mijozga, rahbarga).
    NotificationsModule,
  ],
  controllers: [BonusController],
  providers: [
    BonusService,
    BonusListsService,
    BonusSweepService,
    CustomerGiftsService,
  ],
  exports: [BonusService, CustomerGiftsService],
})
export class BonusModule {}
