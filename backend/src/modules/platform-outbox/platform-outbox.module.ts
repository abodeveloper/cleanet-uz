import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventOutbox } from '../../entities/event-outbox.entity';
import { PlatformOutboxController } from './platform-outbox.controller';
import { PlatformOutboxService } from './platform-outbox.service';

@Module({
  imports: [TypeOrmModule.forFeature([EventOutbox])],
  controllers: [PlatformOutboxController],
  providers: [PlatformOutboxService],
})
export class PlatformOutboxModule {}
