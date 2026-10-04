import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DomainAuditModule } from '../../common/services/domain-audit.module';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { PayrollSettings } from '../../entities/payroll-settings.entity';
import { RewashRuleVersion } from '../../entities/rewash-rule-version.entity';
import { LedgerModule } from '../ledger/ledger.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RewashPenaltyService } from './rewash-penalty.service';
import { RewashRuleService } from './rewash-rule.service';

/**
 * Qayta yuvish jarimasi — ATAYLAB kichik va mustaqil modul.
 *
 * Uni `PayrollModule` ichiga qo'ysak, buyurtma sohalari jarima yozish
 * uchun butun ish haqi modulini (yo'qotish, bildirishnoma, defter…)
 * import qilishga majbur bo'lardi va aylanma bog'lanish chiqardi.
 * Bu modul faqat defterni va qoida versiyalarini biladi; buyurtma
 * modulini BILMAYDI.
 */
@Module({
  imports: [
    LedgerModule,
    DomainAuditModule,
    // Qoida o'zgarganda sex xodimlariga xabar (`RewashRuleService.notifyStaff`).
    NotificationsModule,
    TypeOrmModule.forFeature([RewashRuleVersion, PayrollSettings, OrderItemWorkLog]),
  ],
  providers: [RewashPenaltyService, RewashRuleService],
  exports: [RewashPenaltyService, RewashRuleService],
})
export class RewashPenaltyModule {}
