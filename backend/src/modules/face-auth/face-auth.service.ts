import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'crypto';
import { Repository } from 'typeorm';
import { SecurityAuditEvent, UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { SecurityAlertService } from '../../common/services/security-alert.service';
import { SecurityAuditService } from '../../common/services/security-audit.service';
import type { ClientRequestMeta } from '../../common/utils/request-meta.util';
import { AuthFaceChallenge } from '../../entities/auth-face-challenge.entity';
import { Company } from '../../entities/company.entity';
import { UserFaceProfile } from '../../entities/user-face-profile.entity';
import { User } from '../../entities/user.entity';
import { FaceAttemptsService } from './face-attempts.service';
import { FaceEngineService } from './face-engine.service';
import { cosine } from './face-geometry';
import { toStoredFacePhoto } from './face-photo';
import {
  FACE_CHALLENGE_ACTIONS,
  FACE_CHALLENGE_MAX_ATTEMPTS,
  FACE_CHALLENGE_TTL_MS,
  FACE_MODEL_VERSION,
  FACE_REJECT_MESSAGES,
  isSecurityReject,
  judgeChallenge,
  judgeEnrollment,
  type FaceChallengeAction,
} from './face-rules';

/** Login javobida — token o'rniga. */
export interface FaceChallengeView {
  id: string;
  action: FaceChallengeAction;
  expiresAt: string;
}

/**
 * Yuz orqali kirish: kim tekshiriladi, sinov, kiritish.
 *
 * TOKEN BU YERDA BERILMAYDI — faqat `AuthService` beradi. Bu servis
 * «o'tdi» deb foydalanuvchini qaytaradi, xolos: token beradigan ikkinchi
 * joy paydo bo'lsa, qoidalar ajralib ketardi.
 */
@Injectable()
export class FaceAuthService {
  constructor(
    @InjectRepository(UserFaceProfile)
    private readonly profileRepo: Repository<UserFaceProfile>,
    @InjectRepository(AuthFaceChallenge)
    private readonly challengeRepo: Repository<AuthFaceChallenge>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly engine: FaceEngineService,
    private readonly securityAudit: SecurityAuditService,
    private readonly securityAlert: SecurityAlertService,
    private readonly attempts: FaceAttemptsService,
  ) {}

  /** Super admin platformaniki — korxona sozlamasi unga taalluqli emas. */
  requiresFace(user: Pick<User, 'role' | 'company'>): boolean {
    return (
      user.role !== UserRole.SUPER_ADMIN &&
      Boolean(user.company?.faceLoginRequired)
    );
  }

  /** Joriy model bilan olingan iz. Eski model izi «kiritilmagan» sanaladi. */
  private async currentProfile(userId: string) {
    const p = await this.profileRepo.findOne({ where: { userId } });
    return p && p.modelVersion === FACE_MODEL_VERSION ? p : null;
  }

  async hasProfile(userId: string): Promise<boolean> {
    return Boolean(await this.currentProfile(userId));
  }

  // ── Boshqa modullar uchun (davomat) ─────────────────────────────────────

  engineReady(): boolean {
    return this.engine.isReady();
  }

  /** Kadr tahlili. Hukm chaqiruvchida (`face-rules.ts` sof funksiyalari). */
  analyzeFrame(image: Buffer) {
    return this.engine.analyze(image);
  }

  /** Xodimning joriy yuz izi; kiritilmagan bo'lsa `null`. */
  async embeddingOf(userId: string): Promise<number[] | null> {
    return (await this.currentProfile(userId))?.embedding ?? null;
  }

  /** Korxonadagi kiritilgan yuzlar — qurilma kimligini shular ichidan topadi. */
  async companyEmbeddings(
    companyId: string,
  ): Promise<{ userId: string; embedding: number[] }[]> {
    const profiles = await this.profileRepo.find({ where: { companyId } });
    return profiles
      .filter((p) => p.modelVersion === FACE_MODEL_VERSION)
      .map((p) => ({ userId: p.userId, embedding: p.embedding }));
  }

  // ── Kirish ──────────────────────────────────────────────────────────────

  /**
   * Parol to'g'ri bo'lgandan keyin chaqiriladi. Yuzi kiritilmagan xodim
   * KIRA OLMAYDI — kiritilmagan har bir akkaunt himoyada teshik bo'lardi.
   */
  async openChallenge(
    user: User,
    meta: ClientRequestMeta,
  ): Promise<FaceChallengeView> {
    if (!(await this.currentProfile(user.id))) {
      await this.recordFailure(user, meta, 'face_not_enrolled');
      throw new ForbiddenException(
        'Yuzingiz tizimga kiritilmagan. Rahbaringizga murojaat qiling.',
      );
    }
    const action =
      FACE_CHALLENGE_ACTIONS[randomInt(FACE_CHALLENGE_ACTIONS.length)];
    const saved = await this.challengeRepo.save(
      this.challengeRepo.create({
        userId: user.id,
        companyId: user.companyId,
        action,
        expiresAt: new Date(Date.now() + FACE_CHALLENGE_TTL_MS),
      }),
    );
    return { id: saved.id, action, expiresAt: saved.expiresAt.toISOString() };
  }

  /**
   * Sinovni tekshiradi. O'tsa foydalanuvchini qaytaradi (token `AuthService`
   * da). Urinish kadr tahlilidan OLDIN sanaladi — og'ir model chaqiruvini
   * cheksiz takrorlab bo'lmasin.
   */
  async verifyChallenge(
    challengeId: string,
    frames: { front?: Buffer; action?: Buffer },
    meta: ClientRequestMeta,
  ): Promise<User> {
    if (!frames.front || !frames.action) {
      throw new BadRequestException('Ikkala kadr ham yuborilishi kerak');
    }

    // Atomar: muddati o'tmagan, ishlatilmagan va urinishi qolgan sinovgina.
    const raw: unknown = await this.challengeRepo.query(
      `UPDATE auth_face_challenges
          SET attempts = attempts + 1
        WHERE id = $1
          AND consumed_at IS NULL
          AND expires_at > now()
          AND attempts < $2
      RETURNING id, user_id, action, attempts, expires_at`,
      [challengeId, FACE_CHALLENGE_MAX_ATTEMPTS],
    );
    // Postgres drayveri UPDATE uchun `[qatorlar, soni]` qaytaradi.
    const rows = (
      Array.isArray(raw) && Array.isArray(raw[0]) ? raw[0] : raw
    ) as Array<{
      id: string;
      user_id: string;
      action: string;
      attempts: number;
      expires_at: Date;
    }>;
    const row = rows[0];
    if (!row) {
      throw new UnauthorizedException(
        'Tasdiqlash muddati tugadi. Telefon va parolni qaytadan kiriting.',
      );
    }

    const user = await this.userRepo.findOne({
      where: { id: row.user_id },
      relations: ['company'],
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException("Telefon yoki parol noto'g'ri");
    }
    const profile = await this.currentProfile(user.id);
    if (!profile) {
      await this.consume(row.id);
      throw new ForbiddenException(
        'Yuzingiz tizimga kiritilmagan. Rahbaringizga murojaat qiling.',
      );
    }

    const [front, action] = await Promise.all([
      this.engine.analyze(frames.front),
      this.engine.analyze(frames.action),
    ]);
    const verdict = judgeChallenge({
      front,
      action,
      challenge: row.action as FaceChallengeAction,
      enrolled: profile.embedding,
    });

    if (verdict.ok) {
      await this.consume(row.id);
      // Yaqinda rad etilgan urinish shu odamniki bo'lsa — hodisa o'zi yopiladi.
      await this.attempts.resolveOnSuccess(user.id, row.id, front.embedding);
      return user;
    }

    const lastAttempt = row.attempts >= FACE_CHALLENGE_MAX_ATTEMPTS;
    if (lastAttempt) await this.consume(row.id);

    await this.recordFailure(user, meta, `face_${verdict.reason}`, {
      similarity: verdict.similarity ?? null,
    });
    if (isSecurityReject(verdict.reason) && user.companyId) {
      // Parol to'g'ri, yuz esa emas — parol o'g'irlanganining belgisi.
      // Kadrlar DALIL bo'lib saqlanadi va hodisaga birlashadi; rahbarga
      // xabar hodisaga BITTA, sinov o'tmay tugaganda (`FaceAttemptsService`).
      await this.attempts.recordRejection({
        user,
        challenge: { id: row.id, expiresAt: new Date(row.expires_at) },
        reason: verdict.reason,
        // Hukm o'xshashlikni faqat «yuz mos emas» da qaytaradi; xavf bahosi
        // («ekrandagi rasm xodimniki») uchun u HAR DOIM kerak.
        similarity:
          verdict.similarity ??
          (front.embedding.length > 0
            ? cosine(front.embedding, profile.embedding)
            : null),
        frames: { front: frames.front, action: frames.action },
        embeddings: { front: front.embedding, action: action.embedding },
        meta,
        challengeFinished: lastAttempt,
      });
    }

    const message = FACE_REJECT_MESSAGES[verdict.reason];
    throw new UnauthorizedException(
      lastAttempt
        ? `${message} Urinishlar tugadi — telefon va parolni qaytadan kiriting.`
        : message,
    );
  }

  private async consume(id: string) {
    await this.challengeRepo.update({ id }, { consumedAt: new Date() });
  }

  private async recordFailure(
    user: User,
    meta: ClientRequestMeta,
    reason: string,
    extra: Record<string, unknown> = {},
  ) {
    await this.securityAudit.record({
      event: SecurityAuditEvent.LOGIN_FAILURE,
      success: false,
      companyId: user.companyId,
      actorId: user.id,
      actorRole: user.role,
      phoneAttempt: user.phone,
      meta,
      metadata: { reason, ...extra },
    });
    // Yuz xatolari ham bruteforce sanog'iga kiradi (bir telefon bo'yicha).
    await this.securityAlert.maybeNotifyBruteforce({
      companyId: user.companyId,
      phoneAttempt: user.phone,
      meta,
    });
  }

  // ── Kiritish (rahbar) ──────────────────────────────────────────────────

  async status(companyId: string) {
    const [company, profiles] = await Promise.all([
      this.companyRepo.findOne({ where: { id: companyId } }),
      this.profileRepo.find({ where: { companyId } }),
    ]);
    // `photo` ustuni `select: false` — rasmning o'zini emas, borligini so'raymiz.
    const withPhoto = new Set(
      (
        await this.profileRepo
          .createQueryBuilder('p')
          .select('p.userId', 'userId')
          .where('p.companyId = :companyId', { companyId })
          .andWhere('p.photo IS NOT NULL')
          .getRawMany<{ userId: string }>()
      ).map((r) => r.userId),
    );
    return {
      engineReady: this.engine.isReady(),
      required: Boolean(company?.faceLoginRequired),
      profiles: profiles
        .filter((p) => p.modelVersion === FACE_MODEL_VERSION)
        .map((p) => ({
          userId: p.userId,
          enrolledAt: p.updatedAt.toISOString(),
          consentAt: p.consentAt.toISOString(),
          hasPhoto: withPhoto.has(p.userId),
        })),
    };
  }

  /**
   * Kiritilgan yuzning rasmi — faqat o'z korxonasining rahbariga
   * (controller `@Roles`). Rasm kiritilmasdan oldingi izda `null`.
   */
  async photo(companyId: string, userId: string): Promise<Buffer | null> {
    const row = await this.profileRepo
      .createQueryBuilder('p')
      .addSelect('p.photo')
      .where('p.userId = :userId', { userId })
      .andWhere('p.companyId = :companyId', { companyId })
      .getOne();
    return row?.photo ?? null;
  }

  private async targetUser(companyId: string, userId: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId, companyId },
    });
    if (!user) throw new NotFoundException('Xodim topilmadi');
    return user;
  }

  async enroll(
    actor: AuthUser,
    userId: string,
    photo: Buffer | undefined,
    consent: boolean,
    meta: ClientRequestMeta,
  ) {
    const companyId = actor.companyId;
    if (!companyId) throw new ForbiddenException('Korxona konteksti topilmadi');
    if (!consent) {
      throw new BadRequestException(
        'Xodimning roziligi belgilanmagan. Yuz — biometrik ma’lumot, uni roziliksiz saqlab bo‘lmaydi.',
      );
    }
    if (!photo) throw new BadRequestException('Rasm yuborilmadi');
    if (!this.engine.isReady()) {
      throw new ServiceUnavailableException(
        'Yuz modeli serverda o‘rnatilmagan. Administratorga murojaat qiling.',
      );
    }
    const user = await this.targetUser(companyId, userId);

    const analysis = await this.engine.analyze(photo);
    const verdict = judgeEnrollment(analysis);
    if (!verdict.ok) {
      throw new BadRequestException(FACE_REJECT_MESSAGES[verdict.reason]);
    }

    const existing = await this.profileRepo.findOne({ where: { userId } });
    const profile = existing ?? this.profileRepo.create({ userId, companyId });
    profile.embedding = analysis.embedding;
    // Ko'rib tekshirish uchun kichik nusxa; EXIF (joy, qurilma) tashlanadi.
    profile.photo = await toStoredFacePhoto(photo);
    profile.modelVersion = FACE_MODEL_VERSION;
    profile.consentAt = new Date();
    profile.enrolledById = actor.userId;
    await this.profileRepo.save(profile);

    await this.securityAudit.record({
      event: SecurityAuditEvent.FACE_ENROLLED,
      success: true,
      companyId,
      actorId: actor.userId,
      actorRole: actor.role,
      phoneAttempt: user.phone,
      meta,
      metadata: { userId, replaced: Boolean(existing) },
    });
    return { userId, enrolledAt: new Date().toISOString() };
  }

  async remove(actor: AuthUser, userId: string, meta: ClientRequestMeta) {
    const companyId = actor.companyId;
    if (!companyId) throw new ForbiddenException('Korxona konteksti topilmadi');
    const user = await this.targetUser(companyId, userId);
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });

    // Majburiy rejimda o'z yuzini o'chirgan rahbar keyingi safar kira olmaydi.
    if (company?.faceLoginRequired && userId === actor.userId) {
      throw new BadRequestException(
        'Yuz orqali kirish yoqilganda o‘z yuzingizni o‘chirib bo‘lmaydi — keyingi safar kira olmay qolasiz. Avval uni almashtiring yoki sozlamani o‘chiring.',
      );
    }

    const res = await this.profileRepo.delete({ userId, companyId });
    if (res.affected) {
      await this.securityAudit.record({
        event: SecurityAuditEvent.FACE_REMOVED,
        success: true,
        companyId,
        actorId: actor.userId,
        actorRole: actor.role,
        phoneAttempt: user.phone,
        meta,
        metadata: { userId },
      });
    }
    return { userId, removed: Boolean(res.affected) };
  }

  /**
   * Yoqish shartlari. Rahbar o'z yuzisiz yoqsa — o'zini qulflab qo'yardi:
   * yoqilishi bilan uning sessiyasi ham yopiladi.
   */
  async assertCanEnable(actorUserId: string | null): Promise<void> {
    if (!this.engine.isReady()) {
      throw new BadRequestException(
        'Yuz modeli serverda o‘rnatilmagan — yuz orqali kirishni yoqib bo‘lmaydi.',
      );
    }
    if (!actorUserId || !(await this.currentProfile(actorUserId))) {
      throw new BadRequestException(
        'Avval o‘z yuzingizni kiriting («Sozlamalar» → «Yuz orqali kirish» → «Yuzni kiritish»). Aks holda yoqilgandan keyin o‘zingiz ham kira olmaysiz.',
      );
    }
  }
}
