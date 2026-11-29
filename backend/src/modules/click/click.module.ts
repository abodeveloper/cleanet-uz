import { Module, forwardRef } from '@nestjs/common';
import { SmsBalanceModule } from '../sms-balance/sms-balance.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { PaymentsModule } from '../payments/payments.module';
import { ClickWebhookController } from './click-webhook.controller';
import { ClickWebhookService } from './click-webhook.service';
import { CompanyClickModule } from './company-click.module';

@Module({
  imports: [
    PlatformSettingsModule,
    CompanyClickModule,
    SmsBalanceModule,
    forwardRef(() => SubscriptionsModule),
    forwardRef(() => PaymentsModule),
  ],
  controllers: [ClickWebhookController],
  providers: [ClickWebhookService],
})
export class ClickModule {}
