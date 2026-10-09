import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, MoreThan, Repository } from 'typeorm';
import {
  SecurityAuditEvent,
  SessionRevokeReason,
  UserRole,
} from '../../common/enums';
import { RealtimeStreamService } from '../../common/services/realtime-stream.service';
import { SecurityAuditService } from '../../common/services/security-audit.service';
import {
  inferClientPlatform,
  type ClientPlatform,
} from '../../common/utils/device-fingerprint.util';
import type { ClientRequestMeta } from '../../common/utils/request-meta.util';
import { User } from '../../entities/user.entity';
import { UserPushToken } from '../../entities/user-push-token.entity';
import { UserSession } from '../../entities/user-session.entity';

/**
 * Sessiya tekshiruvi natijasi shuncha vaqt keshlanadi (`JwtStrategy`).
 * Ro'yxat sahifalari bir yo'la o'nlab so'rov yuboradi. Sessiya yopilganda
 * kesh DARHOL tozalanadi (`forgetUser`), ya'ni bu kechikish faqat bazaga
 * boshqa yo'l bilan yozilgan o'zgarishga (nofaol qilish) taalluqli.
 */
export const SESSION_CHECK_TTL_MS = 30_000;

/** `last_seen_at` shundan tez-tez yozilmaydi — har so'rov UPDATE bo'lmasin. */
const LAST_SEEN_WRITE_MS = 5 * 60_000;

/** Mijoz kirishda o'zi aytadigan qurilma ma'lumoti (ixtiyoriy). */
export interface ClientDevice {
  platform?: ClientPlatform | null;
  deviceName?: string | null;
}

/** Ekranga chiqadigan qurilma qatori. */
export interface SessionView {
  id: string;
  platform: string;
  deviceName: string | null;
  userAgent: string | null;
  ipAddress: string | null;
  face: boolean;
  createdAt: Date;
  lastSeenAt: Date;
  current: boolean;
}

interface RevokeActor {
  userId: string;
  role: UserRole;
}

/**
 * Kirilgan qurilmalar (`user_sessions`).
 *
 * Sessiyani yopish UCH narsani birga qiladi, aks holda «chiqarildi»
 * yarim bo'lib qolardi:
 * 1. qator yopiladi va tekshiruv keshi tozalanadi — keyingi REST so'rov 401;
 * 2. ochiq real vaqt oqimiga `session_revoked` yuboriladi va u uziladi —
 *    ochiq turgan ekran so'rov kutmasdan login'ga o'tadi;
 * 3. shu sessiya ro'yxatdan o'tkazgan push token o'chiriladi — aks holda
 *    chiqarilgan telefon buyurtma xabarlarini olishda davom etardi.
 *
 * Token BERISH bu yerda emas — faqat `AuthService.signToken` da. Bu servis
 * qatorni ochadi va yopadi, xolos.
 */
@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);
  /** `JwtStrategy` keshi: kalit → amal qilish muddati. */
  private readonly checked = new Map<string, number>();

  constructor(
    @InjectRepository(UserSession)
    private readonly repo: Repository<UserSession>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(UserPushToken)
    private readonly pushRepo: Repository<UserPushToken>,
    private readonly stream: RealtimeStreamService,
    private readonly securityAudit: SecurityAuditService,
  ) {}

  // ── Tekshiruv keshi (JwtStrategy) ────────────────────────────────────

  isFresh(key: string): boolean {
    const until = this.checked.get(key);
    return Boolean(until && until > Date.now());
  }

  remember(key: string): void {
    if (this.checked.size > 10_000) this.checked.clear();
    this.checked.set(key, Date.now() + SESSION_CHECK_TTL_MS);
  }

  forget(key: string): void {
    this.checked.delete(key);
  }

  /** Kalitlar `<userId>:` bilan boshlanadi (`JwtStrategy`). */
  private forgetUser(userId: string): void {
    const prefix = `${userId}:`;
    for (const key of this.checked.keys()) {
      if (key.startsWith(prefix)) this.checked.delete(key);
    }
  }

  /** So'rov kelgan qurilmaning oxirgi ko'rinishi — kamdan-kam yoziladi. */
  touch(sessionId: string, lastSeenAt: Date | null, ip: string | null): void {
    if (lastSeenAt && Date.now() - lastSeenAt.getTime() < LAST_SEEN_WRITE_MS) {
      return;
    }
    void this.repo
      .update({ id: sessionId }, { lastSeenAt: new Date(), lastIp: ip })
      .catch((err) =>
        this.logger.warn(`last_seen yozilmadi: ${String(err?.message ?? err)}`),
      );
  }

  // ── Ochish ───────────────────────────────────────────────────────────

  /** `id` oldindan yaratiladi: u imzolanadigan tokenga `sid` bo'lib kiradi. */
  async open(input: {
    id: string;
    user: User;
    face: boolean;
    expiresAt: Date;
    meta: ClientRequestMeta;
    client?: ClientDevice;
  }): Promise<void> {
    const now = new Date();
    await this.repo.insert({
      id: input.id,
      companyId: input.user.companyId,
      userId: input.user.id,
      platform:
        input.client?.platform ?? inferClientPlatform(input.meta.userAgent),
      deviceName: input.client?.deviceName?.trim().slice(0, 120) || null,
      userAgent: input.meta.userAgent,
      ipAddress: input.meta.ipAddress,
      face: input.face,
      lastSeenAt: now,
      lastIp: input.meta.ipAddress,
      expiresAt: input.expiresAt,
    });
  }

  /** Token qayta berilganda (profil, avatar) muddat ham suriladi. */
  async extend(sessionId: string, expiresAt: Date): Promise<void> {
    await this.repo.update({ id: sessionId }, { expiresAt });
  }

  // ── Ro'yxat ──────────────────────────────────────────────────────────

  async list(
    userId: string,
    currentSessionId: string | null,
  ): Promise<SessionView[]> {
    const rows = await this.repo.find({
      where: {
        userId,
        revokedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
      },
      order: { lastSeenAt: 'DESC' },
    });
    return rows.map((s) => ({
      id: s.id,
      platform: s.platform,
      deviceName: s.deviceName,
      userAgent: s.userAgent,
      ipAddress: s.lastIp ?? s.ipAddress,
      face: s.face,
      createdAt: s.createdAt,
      lastSeenAt: s.lastSeenAt,
      current: s.id === currentSessionId,
    }));
  }

  // ── Yopish ───────────────────────────────────────────────────────────

  /**
   * Bitta qurilmani chiqarish. Qator SHU foydalanuvchiniki bo'lishi shart —
   * boshqa odamning sessiya raqamini bilgan kishi uni yopa olmasin.
   */
  async revokeOne(
    userId: string,
    sessionId: string,
    reason: SessionRevokeReason,
    actor: RevokeActor,
    meta?: ClientRequestMeta,
  ): Promise<void> {
    const session = await this.repo.findOne({
      where: { id: sessionId, userId, revokedAt: IsNull() },
    });
    if (!session) throw new NotFoundException('Qurilma topilmadi');

    await this.close(userId, [session.id], reason, actor.userId);

    // Oddiy «Chiqish» jurnalga yozilmaydi — u har kuni bo'ladigan ish.
    if (reason !== SessionRevokeReason.LOGOUT) {
      await this.securityAudit.record({
        event: SecurityAuditEvent.SESSION_REVOKED,
        success: true,
        companyId: session.companyId,
        actorId: actor.userId,
        actorRole: actor.role,
        targetUserId: userId,
        meta,
        metadata: {
          reason,
          platform: session.platform,
          deviceName: session.deviceName,
        },
      });
    }
  }

  /**
   * Foydalanuvchining hamma qurilmasini chiqarish (`exceptSessionId` dan
   * tashqari). `sid` siz eski tokenlar ham yopiladi — ular qatorga
   * bog'lanmagan, shuning uchun foydalanuvchida vaqt chegarasi qo'yiladi.
   *
   * Qaytaradi: yopilgan qurilmalar soni (eski tokenlar sanalmaydi — ular
   * qanchaligi noma'lum).
   */
  async revokeAll(
    userId: string,
    reason: SessionRevokeReason,
    opts: { exceptSessionId?: string | null; actorId?: string | null } = {},
  ): Promise<number> {
    const except = opts.exceptSessionId ?? null;
    const rows = await this.repo
      .createQueryBuilder('s')
      .select('s.id', 'id')
      .where('s.user_id = :userId', { userId })
      .andWhere('s.revoked_at IS NULL')
      .andWhere(except ? 's.id <> :except' : '1=1', { except })
      .getRawMany<{ id: string }>();
    const ids = rows.map((r) => r.id);

    await this.userRepo.update(
      { id: userId },
      { legacyTokensInvalidBefore: new Date() },
    );
    await this.close(userId, ids, reason, opts.actorId ?? null, {
      legacy: true,
    });
    return ids.length;
  }

  /**
   * Qo'lda «Hammasidan chiqarish» (o'zi yoki rahbar) — jurnalga yoziladi.
   * Parol oqimlari `revokeAll` ni to'g'ridan-to'g'ri chaqiradi: ularning
   * o'z hodisasi bor.
   */
  async revokeAllByHand(
    target: { id: string; companyId: string },
    reason: SessionRevokeReason.SELF | SessionRevokeReason.ADMIN,
    actor: RevokeActor,
    meta: ClientRequestMeta,
    exceptSessionId: string | null = null,
  ): Promise<number> {
    const count = await this.revokeAll(target.id, reason, {
      exceptSessionId,
      actorId: actor.userId,
    });
    await this.securityAudit.record({
      event: SecurityAuditEvent.SESSION_REVOKED,
      success: true,
      companyId: target.companyId,
      actorId: actor.userId,
      actorRole: actor.role,
      targetUserId: target.id,
      meta,
      metadata: { reason, all: true, count },
    });
    return count;
  }

  private async close(
    userId: string,
    sessionIds: string[],
    reason: SessionRevokeReason,
    revokedById: string | null,
    opts: { legacy?: boolean } = {},
  ): Promise<void> {
    if (sessionIds.length > 0) {
      await this.repo.update(
        { id: In(sessionIds), revokedAt: IsNull() },
        { revokedAt: new Date(), revokedReason: reason, revokedById },
      );
      await this.pushRepo.delete({ sessionId: In(sessionIds) });
    }
    if (opts.legacy) {
      // Sessiyasiz ro'yxatdan o'tgan push tokenlar — eski kirishlarniki.
      // Joriy qurilmaniki ham shu yerga tushishi mumkin: u ilova keyingi
      // ochilganda o'zini qayta ro'yxatdan o'tkazadi.
      await this.pushRepo.delete({ userId, sessionId: IsNull() });
    }

    this.forgetUser(userId);

    const event = { kind: 'session_revoked', reason };
    for (const id of sessionIds) {
      this.stream.close(RealtimeStreamService.sessionChannel(id), event);
    }
    if (opts.legacy) {
      this.stream.close(RealtimeStreamService.legacySessionChannel(userId), event);
    }
  }
}
