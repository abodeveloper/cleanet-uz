import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../entities/user.entity';

/** DB yozuvini kamaytirish — bir xodim uchun eng ko‘pi 1 daqiqada bir marta. */
const TOUCH_THROTTLE_MS = 60_000;

/**
 * Xodim «oxirgi faollik» izi.
 * Onlayn holat RealtimeStreamService.isOnline dan; bu yerda faqat last_seen_at.
 */
@Injectable()
export class UserPresenceService {
  private readonly lastTouchAt = new Map<string, number>();

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  /** Login / SSE / so‘rov — throttle bilan last_seen_at yangilanadi. */
  touch(userId: string): void {
    const now = Date.now();
    const prev = this.lastTouchAt.get(userId) ?? 0;
    if (now - prev < TOUCH_THROTTLE_MS) return;
    this.lastTouchAt.set(userId, now);

    void this.userRepo
      .update({ id: userId }, { lastSeenAt: new Date(now) })
      .catch(() => {
        // Presence yozuvi asosiy so‘rovni buzmasin.
        this.lastTouchAt.delete(userId);
      });
  }

  /** Login kabi aniq hodisa — throttle’siz darhol yoziladi. */
  async touchNow(userId: string): Promise<void> {
    const now = Date.now();
    this.lastTouchAt.set(userId, now);
    await this.userRepo.update({ id: userId }, { lastSeenAt: new Date(now) });
  }
}
