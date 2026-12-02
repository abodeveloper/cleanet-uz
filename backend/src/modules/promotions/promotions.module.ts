import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderPromotion } from '../../entities/order-promotion.entity';
import { Promotion } from '../../entities/promotion.entity';
import { PromotionsAdminService } from './promotions-admin.service';
import { PromotionsController } from './promotions.controller';
import { PromotionsService } from './promotions.service';

/**
 * Aksiyalar (promokod, kanal bonusi) — `docs/agents/orders/promotions.md`.
 * `PromotionsService` buyurtma tranzaksiyasida ishlaydi (orders moduli
 * chaqiradi); `PromotionsAdminService` — «Aksiyalar» sahifasi.
 */
@Module({
  // `autoLoadEntities`: entity faqat shu yerda ro'yxatdan o'tadi. `OrderPromotion`
  // ni boshqa modullar (`order-promo-rule.ts`) xom `EntityManager` bilan o'qiydi —
  // u bu ro'yxatda bo'lmasa ilova «No metadata» bilan yiqiladi (int testlar
  // entity'larni glob bilan yuklagani uchun buni ko'rmaydi).
  imports: [TypeOrmModule.forFeature([Promotion, OrderPromotion])],
  controllers: [PromotionsController],
  providers: [PromotionsService, PromotionsAdminService],
  exports: [PromotionsService],
})
export class PromotionsModule {}
