import { Module } from '@nestjs/common';
import { PromotionsService } from './promotions.service';

/**
 * Aksiyalar (promokod, kanal bonusi). 1-bosqich asosi: hozircha HTTP yo'q —
 * aksiya yaratish va buyurtmaga bog'lash ekranlari keyingi PR'da, ruxsat
 * amali bilan birga (`docs/agents/orders/promotions.md`).
 */
@Module({
  providers: [PromotionsService],
  exports: [PromotionsService],
})
export class PromotionsModule {}
