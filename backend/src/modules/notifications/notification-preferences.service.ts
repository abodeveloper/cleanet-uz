import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from '../../entities/user.entity';
import {
  defaultWatchPreferences,
  resolveWatchPreferences,
  sanitizeWatchPreferences,
  StoredWatchPreferences,
  WATCH_LEVELS,
  WatchPreferences,
} from './notification-levels';

/**
 * Xodimning O'Z bildirishnoma sozlamasi — faqat kuzatuvchi xabarlari.
 * Korxona sozlamasi (`NotificationSettingsService`) ustidan chegara bo'lib
 * qoladi: korxona o'chirgan mavzu shaxsiy sozlama bilan yoqilmaydi.
 */
@Injectable()
export class NotificationPreferencesService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async getMine(companyId: string, userId: string) {
    const user = await this.load(companyId, userId);
    return this.toView(user);
  }

  async updateMine(companyId: string, userId: string, input: unknown) {
    const user = await this.load(companyId, userId);
    const defaults = defaultWatchPreferences(user.role);
    const next = sanitizeWatchPreferences(input);
    // Faqat defaultdan FARQ qiladigan daraja saqlanadi: rol defaulti keyin
    // yaxshilansa, tegilmagan darajalar o'zi yangilanadi.
    const stored: StoredWatchPreferences = {};
    for (const level of WATCH_LEVELS) {
      const value = next[level];
      if (!value) continue;
      const base = defaults[level];
      if (value.inApp !== base.inApp || value.phone !== base.phone) {
        stored[level] = value;
      }
    }
    const prefs = Object.keys(stored).length ? stored : null;
    await this.userRepo.update(
      { id: userId, companyId },
      { notificationPrefs: prefs },
    );
    return this.toView({ ...user, notificationPrefs: prefs });
  }

  /** `deliver` uchun: bir so'rov bilan hamma kuzatuvchining sozlamasi. */
  async forRecipients(
    companyId: string,
    userIds: string[],
  ): Promise<Map<string, WatchPreferences>> {
    const map = new Map<string, WatchPreferences>();
    if (userIds.length === 0) return map;
    const users = await this.userRepo.find({
      where: { companyId, id: In([...new Set(userIds)]) },
      select: ['id', 'role', 'notificationPrefs'],
    });
    for (const u of users) {
      map.set(u.id, resolveWatchPreferences(u.role, u.notificationPrefs));
    }
    return map;
  }

  private async load(companyId: string, userId: string) {
    return this.userRepo.findOneOrFail({
      where: { id: userId, companyId },
      select: ['id', 'role', 'notificationPrefs'],
    });
  }

  private toView(user: Pick<User, 'role' | 'notificationPrefs'>) {
    const defaults = defaultWatchPreferences(user.role);
    const values = resolveWatchPreferences(user.role, user.notificationPrefs);
    return {
      levels: WATCH_LEVELS.map((key) => ({
        key,
        inApp: values[key].inApp,
        phone: values[key].phone,
        defaultInApp: defaults[key].inApp,
        defaultPhone: defaults[key].phone,
      })),
    };
  }
}
