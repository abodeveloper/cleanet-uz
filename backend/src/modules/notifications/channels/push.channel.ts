import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, Repository } from 'typeorm';
import { UserPushToken } from '../../../entities/user-push-token.entity';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/** Expo bir so'rovda 100 tagacha xabar qabul qiladi. */
const BATCH_SIZE = 100;

/** Shundan uzoq vaqt ko'rinmagan qurilma o'chiriladi (ilova o'chirilgan). */
const STALE_DAYS = 90;

interface PushPayload {
  title: string;
  body?: string | null;
  data?: Record<string, unknown> | null;
}

/**
 * Mobil ilova push xabarlari (Expo Push Service).
 *
 * Nega alohida servis, `ExternalChannel` emas: tashqi kanallar bitta
 * manzilga (telefon/chat_id) matn yuboradi, push esa BITTA XODIMNING
 * barcha qurilmalariga ketadi va manzil bazadan olinadi. Shuning uchun
 * u `NotificationsService` ichidan, in-app yozuv yaratilgan joyda
 * chaqiriladi — o'sha yerda qabul qiluvchi ham, mavzu sozlamasi ham bor.
 *
 * Xatolik asosiy oqimni buzmaydi: push yetmasa ham bildirishnoma ilovada
 * va SSE orqali baribir ko'rinadi.
 */
@Injectable()
export class PushChannel {
  private readonly logger = new Logger(PushChannel.name);

  constructor(
    @InjectRepository(UserPushToken)
    private readonly repo: Repository<UserPushToken>,
  ) {}

  /** Qurilmani ro'yxatdan o'tkazish (ilovaga kirganda). */
  async register(
    companyId: string,
    userId: string,
    token: string,
    platform?: string,
    sessionId?: string | null,
  ): Promise<void> {
    const existing = await this.repo.findOne({ where: { token } });

    if (existing) {
      // Bir telefonga boshqa xodim kirgan bo'lishi mumkin — token yangi egasiga.
      existing.companyId = companyId;
      existing.userId = userId;
      existing.platform = platform ?? existing.platform;
      existing.sessionId = sessionId ?? null;
      existing.lastSeenAt = new Date();
      await this.repo.save(existing);
      return;
    }

    await this.repo.save(
      this.repo.create({
        companyId,
        userId,
        token,
        platform: platform ?? null,
        sessionId: sessionId ?? null,
        lastSeenAt: new Date(),
      }),
    );
  }

  /** Chiqishda qurilmani o'chirish — boshqa xodimga xabar bormasin. */
  async unregister(token: string): Promise<void> {
    await this.repo.delete({ token });
  }

  async sendToUser(userId: string, payload: PushPayload): Promise<void> {
    const devices = await this.repo.find({ where: { userId } });
    if (devices.length === 0) return;

    await this.send(
      devices.map((device) => device.token),
      payload,
    );
  }

  private async send(tokens: string[], payload: PushPayload): Promise<void> {
    for (let i = 0; i < tokens.length; i += BATCH_SIZE) {
      const batch = tokens.slice(i, i + BATCH_SIZE);
      const messages = batch.map((to) => ({
        to,
        title: payload.title,
        body: payload.body ?? undefined,
        data: payload.data ?? undefined,
        sound: 'default',
        channelId: 'default',
      }));

      try {
        const response = await fetch(EXPO_PUSH_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(messages),
        });

        if (!response.ok) {
          this.logger.warn(`Expo push xatosi: HTTP ${response.status}`);
          continue;
        }

        const result = (await response.json()) as {
          data?: { status: string; details?: { error?: string } }[];
        };

        // «DeviceNotRegistered» — ilova o'chirilgan yoki token eskirgan.
        const dead = (result.data ?? [])
          .map((item, index) =>
            item.details?.error === 'DeviceNotRegistered' ? batch[index] : null,
          )
          .filter((token): token is string => Boolean(token));

        if (dead.length > 0) {
          await this.repo.delete({ token: In(dead) });
        }
      } catch (err) {
        this.logger.error(`Push yuborilmadi: ${String(err)}`);
      }
    }
  }

  /** Uzoq vaqt ishlatilmagan qurilmalarni tozalash (kunlik vazifa). */
  async purgeStale(): Promise<number> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - STALE_DAYS);
    const result = await this.repo.delete({ lastSeenAt: LessThan(cutoff) });
    return result.affected ?? 0;
  }
}
