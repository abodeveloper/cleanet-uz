import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SubscriptionInvoice } from '../../entities/subscription-invoice.entity';
import { PlatformPaymentsController } from './platform-payments.controller';
import { PlatformPaymentsService } from './platform-payments.service';

@Module({
  imports: [TypeOrmModule.forFeature([SubscriptionInvoice])],
  controllers: [PlatformPaymentsController],
  providers: [PlatformPaymentsService],
})
export class PlatformPaymentsModule {}
