import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BonusLot } from '../../entities/bonus-lot.entity';
import { BonusRedemption } from '../../entities/bonus-redemption.entity';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { BonusController } from './bonus.controller';
import { BonusService } from './bonus.service';
import { BonusSweepService } from './bonus-sweep.service';

/** Mijoz bonus dasturi — `docs/agents/orders/bonus.md`. */
@Module({
  imports: [
    TypeOrmModule.forFeature([BonusLot, BonusRedemption, Company, Customer]),
  ],
  controllers: [BonusController],
  providers: [BonusService, BonusSweepService],
  exports: [BonusService],
})
export class BonusModule {}
