import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';
import databaseConfig from '../config/database.config';
import { TenantSubscriber } from '../common/subscribers/tenant.subscriber';
import {
  Company,
  Customer,
  CustomerFollowUp,
  CustomerCallLog,
  Order,
  OrderItem,
  ItemLabelEvent,
  OrderContractPhoto,
  OrderSequence,
  OrderActivityLog,
  Payment,
  Service,
  User,
  Expense,
  Notification,
  NotificationReminder,
  EventOutbox,
  CompanyNotificationSettings,
} from '../entities';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [databaseConfig],
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        ...configService.get<TypeOrmModuleOptions>('database'),
        entities: [
          Company,
          User,
          Customer,
          CustomerFollowUp,
          CustomerCallLog,
          Service,
          Order,
          OrderItem,
          ItemLabelEvent,
          OrderContractPhoto,
          Payment,
          OrderSequence,
          OrderActivityLog,
          Expense,
          Notification,
          NotificationReminder,
          EventOutbox,
          CompanyNotificationSettings,
        ],
        subscribers: [TenantSubscriber],
      }),
    }),
  ],
})
export class DatabaseModule {}
