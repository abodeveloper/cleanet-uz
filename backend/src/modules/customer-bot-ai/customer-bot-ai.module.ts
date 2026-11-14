import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerBotAiMessage } from '../../entities/customer-bot-ai-message.entity';
import { AiAssistantModule } from '../ai-assistant/ai-assistant.module';
import { TelegramBotModule } from '../telegram-bot/telegram-bot.module';
import { CustomerBotAiController } from './customer-bot-ai.controller';
import { CustomerBotAiService } from './customer-bot-ai.service';

/**
 * Mijoz botidagi AI. Bot moduli bu modulni BILMAYDI (aylana bo'lardi) —
 * bu modul ishga tushganda `CustomerBotAiBridge` ga o'zini yozadi.
 */
@Module({
  imports: [
    AiAssistantModule,
    TelegramBotModule,
    TypeOrmModule.forFeature([CustomerBotAiMessage]),
  ],
  controllers: [CustomerBotAiController],
  providers: [CustomerBotAiService],
})
export class CustomerBotAiModule {}
