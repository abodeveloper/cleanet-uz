import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { User } from '../../entities/user.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { OperationsController } from './operations.controller';
import { OperationsService } from './operations.service';
import { OpsStreamListener } from './ops-stream.listener';
import { LogisticsAttentionNotifier } from './logistics-attention-notifier.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Order, OrderItem, User, NotificationReminder]),
    NotificationsModule,
  ],
  controllers: [OperationsController],
  providers: [OperationsService, OpsStreamListener, LogisticsAttentionNotifier],
  exports: [OperationsService],
})
export class OperationsModule {}
