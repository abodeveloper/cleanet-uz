import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationChannel } from '../../common/enums';
import { CompanyNotificationSettings } from '../../entities/company-notification-settings.entity';
import {
  NOTIFICATION_TOPICS,
  NotificationTopicKey,
  topicForType,
} from './notification-topics';

type Preferences = Record<string, Record<string, boolean>>;

interface CacheEntry {
  prefs: Preferences;
  expiresAt: number;
}

const CACHE_TTL_MS = 60_000;

@Injectable()
export class NotificationSettingsService {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    @InjectRepository(CompanyNotificationSettings)
    private readonly repo: Repository<CompanyNotificationSettings>,
  ) {}

  // ---- Filtrlash (router/scheduler chaqiradi) ----

  // In-app bildirishnoma turi bo'yicha: shu korxonada yoqilganmi?
  async isTypeEnabled(companyId: string, type: string): Promise<boolean> {
    const topic = topicForType(type);
    if (!topic) return true; // xaritada yo'q bo'lsa — xavfsizlik uchun ko'rsatiladi
    return this.isEnabled(companyId, topic, NotificationChannel.IN_APP);
  }

  async isEnabled(
    companyId: string,
    topic: NotificationTopicKey,
    channel: NotificationChannel,
  ): Promise<boolean> {
    const prefs = await this.getPrefs(companyId);
    // Standart — yoniq. Faqat aniq `false` bo'lsa o'chiriladi.
    return prefs[topic]?.[channel] !== false;
  }

  // ---- UI (controller chaqiradi) ----

  async getResolved(companyId: string) {
    const prefs = await this.getPrefs(companyId);
    const topics = NOTIFICATION_TOPICS.map((t) => ({
      key: t.key,
      audience: t.audience,
      channels: t.channels,
      examples: t.examples,
      values: Object.fromEntries(
        t.channels.map((ch) => [ch, prefs[t.key]?.[ch] !== false]),
      ),
    }));
    return { topics };
  }

  /**
   * Super admin korxona kartochkasi uchun qisqa snapshot.
   * To‘liq matritsa o‘rniga: nechta mavzu override qilingan, nechta kanal o‘chirilgan.
   */
  async getOverviewSummary(companyId: string) {
    const prefs = await this.getPrefs(companyId);
    const customizedTopics: string[] = [];
    let disabledChannelCount = 0;

    for (const topic of NOTIFICATION_TOPICS) {
      const row = prefs[topic.key];
      if (!row) continue;

      // «Sozlangan» = standartdan farq qiladi. Standart — hamma kanal yoniq,
      // shuning uchun faqat aniq `false` sanaladi: o'chirib, keyin qayta
      // yoqilgan mavzu kartochkada «sozlangan» bo'lib turmasin.
      let customized = false;
      for (const ch of topic.channels) {
        if (row[ch] !== false) continue;
        customized = true;
        disabledChannelCount += 1;
      }
      if (customized) customizedTopics.push(topic.key);
    }

    return {
      totalTopics: NOTIFICATION_TOPICS.length,
      customizedTopicCount: customizedTopics.length,
      disabledChannelCount,
      customizedTopics,
    };
  }

  async update(companyId: string, preferences: Preferences) {
    // Faqat ma'lum mavzu/kanallarni saqlaymiz (validatsiya).
    const clean: Preferences = {};
    for (const topic of NOTIFICATION_TOPICS) {
      const incoming = preferences[topic.key];
      if (!incoming) continue;
      const row: Record<string, boolean> = {};
      for (const ch of topic.channels) {
        if (typeof incoming[ch] === 'boolean') row[ch] = incoming[ch];
      }
      if (Object.keys(row).length) clean[topic.key] = row;
    }

    let entity = await this.repo.findOne({ where: { companyId } });
    if (entity) {
      entity.preferences = clean;
    } else {
      entity = this.repo.create({ companyId, preferences: clean });
    }
    await this.repo.save(entity);
    this.cache.delete(companyId);
    return this.getResolved(companyId);
  }

  // ---- Ichki: keshlangan o'qish ----

  private async getPrefs(companyId: string): Promise<Preferences> {
    const cached = this.cache.get(companyId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.prefs;
    }
    const entity = await this.repo.findOne({ where: { companyId } });
    const prefs = entity?.preferences ?? {};
    this.cache.set(companyId, { prefs, expiresAt: Date.now() + CACHE_TTL_MS });
    return prefs;
  }
}
