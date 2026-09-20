import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { RewashPenaltyService } from './rewash-penalty.service';

/**
 * Qayta yuvish jarimasi — ATAYLAB kichik va mustaqil modul.
 *
 * Uni `PayrollModule` ichiga qo'ysak, buyurtma sohalari jarima yozish
 * uchun butun ish haqi modulini (yo'qotish, bildirishnoma, defter…)
 * import qilishga majbur bo'lardi va aylanma bog'lanish chiqardi.
 * Bu modul faqat defterni biladi; buyurtma modulini BILMAYDI.
 */
@Module({
  imports: [LedgerModule],
  providers: [RewashPenaltyService],
  exports: [RewashPenaltyService],
})
export class RewashPenaltyModule {}
