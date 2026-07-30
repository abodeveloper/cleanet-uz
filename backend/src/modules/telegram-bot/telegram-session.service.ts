import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { TelegramBotSession } from '../../entities/telegram-bot-session.entity';
import {
  getTelegramBotRuntime,
  platformBotKey,
} from './telegram-bot-context';

const DEFAULT_TTL_MS = 30 * 60_000;

@Injectable()
export class TelegramSessionService {
  constructor(
    @InjectRepository(TelegramBotSession)
    private readonly repo: Repository<TelegramBotSession>,
  ) {}

  private currentBotKey(): string {
    return getTelegramBotRuntime()?.botKey ?? platformBotKey();
  }

  async get(chatId: string): Promise<TelegramBotSession | null> {
    const botKey = this.currentBotKey();
    const session = await this.repo.findOne({ where: { botKey, chatId } });
    if (!session) return null;
    if (session.expiresAt.getTime() < Date.now()) {
      await this.repo.remove(session);
      return null;
    }
    return session;
  }

  async set(
    chatId: string,
    state: string,
    payload: Record<string, unknown> | null = null,
    ttlMs = DEFAULT_TTL_MS,
  ): Promise<TelegramBotSession> {
    const botKey = this.currentBotKey();
    let session = await this.repo.findOne({ where: { botKey, chatId } });
    const expiresAt = new Date(Date.now() + ttlMs);
    if (!session) {
      session = this.repo.create({ botKey, chatId, state, payload, expiresAt });
    } else {
      session.state = state;
      session.payload = payload;
      session.expiresAt = expiresAt;
    }
    return this.repo.save(session);
  }

  async clear(chatId: string): Promise<void> {
    const botKey = this.currentBotKey();
    await this.repo.delete({ botKey, chatId });
  }

  async purgeExpired(): Promise<void> {
    await this.repo.delete({ expiresAt: LessThan(new Date()) });
  }
}
