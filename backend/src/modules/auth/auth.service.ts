import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { workshopSidesOf } from '../../common/utils/workshop-labor.util';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { deleteLocalUpload } from '../../common/utils/upload-files.util';
import {
  SecurityAuditEvent,
  SessionRevokeReason,
  SubscriptionAccessMode,
  UserRole,
} from '../../common/enums';
import { User } from '../../entities/user.entity';
import { CompanyAccessService } from '../../common/services/company-access.service';
import type { SubscriptionSnapshot } from '../../common/subscription/subscription-access';
import { SecurityAuditService } from '../../common/services/security-audit.service';
import { SecurityAlertService } from '../../common/services/security-alert.service';
import { UserPresenceService } from '../../common/services/user-presence.service';
import type { ClientRequestMeta } from '../../common/utils/request-meta.util';
import { LoginAttempts } from './login-attempts';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { FaceAuthService } from '../face-auth/face-auth.service';
import { RealtimeStreamService } from '../../common/services/realtime-stream.service';
import { SessionsService, type ClientDevice } from './sessions.service';

/** Joriy token qaysi sessiyaga tegishli — token QAYTA beriladigan joylar uchun. */
export interface CurrentSession {
  sid: string | null;
  face: boolean;
}

@Injectable()
export class AuthService {
  private readonly attempts = new LoginAttempts();

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly companyAccess: CompanyAccessService,
    private readonly securityAudit: SecurityAuditService,
    private readonly securityAlert: SecurityAlertService,
    private readonly presence: UserPresenceService,
    private readonly faceAuth: FaceAuthService,
    private readonly sessions: SessionsService,
    private readonly stream: RealtimeStreamService,
  ) {}

  private formatUser(user: User) {
    return {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role,
      // Yuvish/qadoqlashdan qaysilari ruxsat etilgan (menyu va sahifalar uchun).
      workshopJobs: workshopSidesOf(user),
      companyId: user.companyId,
      companyName: user.company?.name ?? null,
      companyLogoUrl: user.company?.logoUrl ?? null,
      avatarUrl: user.avatarUrl ?? null,
      preferredLocale: user.preferredLocale ?? null,
      themeMode: user.themeMode ?? null,
      telegramLinked: Boolean(user.telegramChatId),
      telegramUsername: user.telegramUsername ?? null,
    };
  }

  /**
   * `face` — token yuz tekshiruvidan o'tib olinganmi. Token QAYTA beriladigan
   * joylar (profil, avatar) joriy tokendagi belgini UZATISHI shart, aks holda
   * yuz majburiy korxonada profilni saqlash odamni tizimdan chiqarib yuborardi.
   * `sid` ham xuddi shunday UZATILADI: yangi token o'sha qurilma qatoriga
   * bog'lanib qolsin, aks holda profilni saqlash qurilmani ro'yxatdan
   * «yo'qotib» qo'yardi.
   */
  private async signToken(user: User, sid: string | null, face: boolean) {
    return this.jwtService.signAsync({
      sub: user.id,
      companyId: user.companyId,
      role: user.role,
      fullName: user.fullName,
      ...(face ? { face: true } : {}),
      ...(sid ? { sid } : {}),
    });
  }

  private expiryOf(token: string): Date {
    const { exp } = this.jwtService.decode<{ exp: number }>(token);
    return new Date(exp * 1000);
  }

  /** Yangi kirish: qurilma qatori + unga bog'langan token. */
  private async startSession(
    user: User,
    face: boolean,
    meta: ClientRequestMeta,
    client?: ClientDevice,
  ): Promise<string> {
    const sid = randomUUID();
    const token = await this.signToken(user, sid, face);
    await this.sessions.open({
      id: sid,
      user,
      face,
      expiresAt: this.expiryOf(token),
      meta,
      client,
    });
    return token;
  }

  /** Token qayta berildi — qurilma qatorining muddati ham suriladi. */
  private async extendSession(sid: string | null, token: string) {
    if (sid) await this.sessions.extend(sid, this.expiryOf(token));
  }

  /** Parol xeshi odatda o'qilmaydi (`select: false`) — faqat shu yerda so'raladi. */
  private async passwordMatches(
    userId: string,
    password: string,
  ): Promise<boolean> {
    const row = await this.userRepo.findOne({
      where: { id: userId },
      select: { id: true, companyId: true, passwordHash: true },
    });
    return !!row?.passwordHash && bcrypt.compare(password, row.passwordHash);
  }

  async login(dto: LoginDto, meta: ClientRequestMeta) {
    const allowed = this.attempts.take(dto.phone);
    const user = await this.userRepo.findOne({
      where: { phone: dto.phone },
      relations: ['company'],
    });

    // Chegara tugasa ham egasi odatdagi joyidan kira oladi — aks holda begona
    // odam ataylab xato terib, xodimni ishdan to'xtatib qo'yardi. Yo'q raqamga
    // ham javob bir xil: raqam tizimda borligi bilinmasin.
    if (
      !allowed &&
      !(
        user &&
        (await this.securityAudit.hasRecentLoginFrom(user.id, meta.ipAddress))
      )
    ) {
      throw new HttpException(
        "Juda ko'p noto'g'ri urinish. 15 daqiqadan keyin qayta urinib ko'ring.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (!user) {
      await this.securityAudit.record({
        event: SecurityAuditEvent.LOGIN_FAILURE,
        success: false,
        companyId: null,
        phoneAttempt: dto.phone,
        meta,
        metadata: { reason: 'user_not_found' },
      });
      throw new UnauthorizedException("Telefon yoki parol noto'g'ri");
    }

    if (!user.isActive) {
      await this.securityAudit.record({
        event: SecurityAuditEvent.LOGIN_FAILURE,
        success: false,
        companyId: user.companyId,
        actorId: user.id,
        actorRole: user.role,
        phoneAttempt: dto.phone,
        meta,
        metadata: { reason: 'inactive' },
      });
      await this.securityAlert.maybeNotifyBruteforce({
        companyId: user.companyId,
        phoneAttempt: dto.phone,
        meta,
      });
      throw new UnauthorizedException("Telefon yoki parol noto'g'ri");
    }

    const isValid = await this.passwordMatches(user.id, dto.password);
    if (!isValid) {
      await this.securityAudit.record({
        event: SecurityAuditEvent.LOGIN_FAILURE,
        success: false,
        companyId: user.companyId,
        actorId: user.id,
        actorRole: user.role,
        phoneAttempt: dto.phone,
        meta,
        metadata: { reason: 'wrong_password' },
      });
      await this.securityAlert.maybeNotifyBruteforce({
        companyId: user.companyId,
        phoneAttempt: dto.phone,
        meta,
      });
      throw new UnauthorizedException("Telefon yoki parol noto'g'ri");
    }

    if (allowed) this.attempts.giveBack(dto.phone);

    const subscription = await this.assertCompanyOpen(user, meta);

    // Yuz orqali kirish yoqilgan korxonada parol — faqat BIRINCHI qadam:
    // token o'rniga sinov qaytadi, token `loginWithFace` da beriladi.
    if (this.faceAuth.requiresFace(user)) {
      if (!dto.faceCapable) {
        // Eski mijoz (yangilanmagan mobil ilova) sinovni bilmaydi va
        // `accessToken` siz javobni «kirdim» deb saqlab qo'yardi.
        await this.securityAudit.record({
          event: SecurityAuditEvent.LOGIN_FAILURE,
          success: false,
          companyId: user.companyId,
          actorId: user.id,
          actorRole: user.role,
          phoneAttempt: dto.phone,
          meta,
          metadata: { reason: 'face_client_outdated' },
        });
        throw new ForbiddenException(
          'Bu korxonada yuz orqali kirish yoqilgan. Ilovani yangilang.',
        );
      }
      const challenge = await this.faceAuth.openChallenge(user, meta);
      return { faceRequired: true as const, challenge };
    }

    return this.completeLogin(user, meta, false, subscription, {
      platform: dto.clientPlatform,
      deviceName: dto.deviceName,
    });
  }

  /** Ikkinchi qadam: yuz sinovi o'tsa token beriladi. */
  async loginWithFace(
    challengeId: string,
    frames: { front?: Buffer; action?: Buffer },
    meta: ClientRequestMeta,
    client?: ClientDevice,
  ) {
    const user = await this.faceAuth.verifyChallenge(challengeId, frames, meta);
    // Sinov ochilgandan beri korxona yopilgan bo'lishi mumkin.
    const subscription = await this.assertCompanyOpen(user, meta);
    return this.completeLogin(user, meta, true, subscription, client);
  }

  /**
   * Obuna muddati tugagan bo'lsa ham kirishga ruxsat beriladi: rahbar
   * tizimga kirib nima bo'lganini va kimga to'lashini ko'rishi kerak.
   * Cheklov keyin, har bir so'rovda `CompanySubscriptionGuard` da qo'llanadi.
   * Faqat butunlay yopiq holat (bekor qilingan / o'chirilgan) kiritmaydi.
   */
  private async assertCompanyOpen(
    user: User,
    meta: ClientRequestMeta,
  ): Promise<SubscriptionSnapshot | null> {
    if (user.role === UserRole.SUPER_ADMIN || !user.companyId) return null;
    const subscription = await this.companyAccess.getSnapshot(user.companyId);
    if (subscription.mode === SubscriptionAccessMode.BLOCKED) {
      await this.securityAudit.record({
        event: SecurityAuditEvent.LOGIN_FAILURE,
        success: false,
        companyId: user.companyId,
        actorId: user.id,
        actorRole: user.role,
        phoneAttempt: user.phone,
        meta,
        metadata: { reason: 'company_blocked', state: subscription.state },
      });
      throw new ForbiddenException(
        subscription.message ?? 'Korxonaga kirish taqiqlangan.',
      );
    }
    return subscription;
  }

  /** Token berish va kirishdan keyingi hamma narsa — ikkala yo'l uchun bitta. */
  private async completeLogin(
    user: User,
    meta: ClientRequestMeta,
    face: boolean,
    subscription: SubscriptionSnapshot | null,
    client?: ClientDevice,
  ) {
    const token = await this.startSession(user, face, meta, client);

    // Birinchi kirish — atomar belgilanadi (ikki qurilmadan bir vaqtda
    // kirilsa ham bitta «birinchi» bo'ladi). Birinchi kirish «yangi
    // qurilma» EMAS: oldin hech qanday qurilma bo'lmagan.
    const firstLogin = await this.markFirstLogin(user.id);
    const newDevice =
      !firstLogin &&
      (await this.securityAudit.isNewDeviceLogin(user.id, meta.userAgent));

    await this.securityAudit.record({
      event: SecurityAuditEvent.LOGIN_SUCCESS,
      success: true,
      companyId: user.companyId,
      actorId: user.id,
      actorRole: user.role,
      phoneAttempt: user.phone,
      meta,
      metadata: { newDevice, firstLogin, face },
    });

    await this.presence.touchNow(user.id);

    if (firstLogin && user.companyId) {
      await this.securityAlert.notifyFirstLogin({
        companyId: user.companyId,
        userId: user.id,
        userName: user.fullName,
        phone: user.phone,
        meta,
      });
    } else if (newDevice && user.companyId) {
      await this.securityAlert.notifyNewDeviceLogin({
        companyId: user.companyId,
        userId: user.id,
        userName: user.fullName,
        phone: user.phone,
        meta,
      });
    }

    return {
      accessToken: token,
      user: this.formatUser(user),
      // Frontend banner/blokni birinchi so'rovni kutmasdan ko'rsatsin.
      subscription,
    };
  }

  /** `true` — shu kirish xodimning BIRINCHI kirishi (ustun hozir yozildi). */
  private async markFirstLogin(userId: string): Promise<boolean> {
    const res = await this.userRepo
      .createQueryBuilder()
      .update(User)
      .set({ firstLoginAt: () => 'now()' })
      .where('id = :userId AND first_login_at IS NULL', { userId })
      .execute();
    return (res.affected ?? 0) > 0;
  }

  /**
   * Profil o'zgardi — foydalanuvchining BOSHQA ochiq qurilmalari qayta
   * o'qisin. Mijoz profilni o'z xotirasida saqlaydi (token bilan birga),
   * shuning uchun signal bo'lmasa ikkinchi qurilmada eski rasm/ism keyingi
   * kirishgacha turardi. Ma'lumot yuborilmaydi — faqat «qayta so'ra».
   */
  private announceProfile(userId: string): void {
    this.stream.pushToUser(userId, { kind: 'profile' });
  }

  async getMe(userId: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['company'],
    });

    if (!user || !user.isActive) {
      throw new NotFoundException('Foydalanuvchi topilmadi');
    }

    return this.formatUser(user);
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
    face: boolean,
    sid: string | null,
  ) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['company'],
    });

    if (!user || !user.isActive) {
      throw new NotFoundException('Foydalanuvchi topilmadi');
    }

    if (!dto.fullName && !dto.phone) {
      throw new BadRequestException('Kamida bitta maydonni yangilang');
    }

    if (dto.phone && dto.phone !== user.phone) {
      // Telefon butun tizimda noyob (kirish telefon bilan). `exists` — yozuvni
      // YUKLAMAYDI: `findOne` boshqa korxonadagi egasini yuklab olar va
      // `TenantSubscriber` uni «boshqa korxona ma'lumoti» deb 403 berardi.
      const phoneTaken = await this.userRepo.exists({
        where: { phone: dto.phone },
      });
      if (phoneTaken) {
        throw new ConflictException(
          "Bu telefon raqam boshqa foydalanuvchida ro'yxatdan o'tgan",
        );
      }
      user.phone = dto.phone;
    }

    if (dto.fullName) {
      user.fullName = dto.fullName;
    }

    const saved = await this.userRepo.save(user);
    this.announceProfile(saved.id);
    const accessToken = await this.signToken(saved, sid, face);
    await this.extendSession(sid, accessToken);

    return {
      accessToken,
      user: this.formatUser(saved),
    };
  }

  /** Interfeys sozlamalari (til/mavzu) — har bir foydalanuvchi o'ziniki. */
  async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['company'],
    });

    if (!user || !user.isActive) {
      throw new NotFoundException('Foydalanuvchi topilmadi');
    }

    if (dto.preferredLocale !== undefined) {
      user.preferredLocale = dto.preferredLocale;
    }
    if (dto.themeMode !== undefined) {
      user.themeMode = dto.themeMode;
    }

    const saved = await this.userRepo.save(user);
    return this.formatUser(saved);
  }

  /**
   * Parol o'zgarganda JORIY qurilmadan boshqa hamma qurilma chiqadi —
   * parolni almashtirishdan maqsad aynan begonani chiqarish. Joriy token
   * eski (`sid` siz) bo'lsa u ham yopiladi, shuning uchun shu qurilmaga
   * yangi sessiya ochilib, token javobda qaytadi (mijoz uni saqlaydi).
   */
  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    meta: ClientRequestMeta,
    current: CurrentSession,
  ) {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Yangi parollar mos kelmadi');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'Yangi parol joriy paroldan farq qilishi kerak',
      );
    }

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new NotFoundException('Foydalanuvchi topilmadi');
    }

    const isValid = await this.passwordMatches(user.id, dto.currentPassword);
    if (!isValid) {
      throw new BadRequestException("Joriy parol noto'g'ri");
    }

    user.passwordHash = await this.hashPassword(dto.newPassword);
    await this.userRepo.save(user);

    const revokedSessions = await this.sessions.revokeAll(
      user.id,
      SessionRevokeReason.PASSWORD_CHANGE,
      { exceptSessionId: current.sid, actorId: user.id },
    );
    const accessToken = current.sid
      ? undefined
      : await this.startSession(user, current.face, meta);

    await this.securityAudit.record({
      event: SecurityAuditEvent.PASSWORD_CHANGE,
      success: true,
      companyId: user.companyId,
      actorId: user.id,
      actorRole: user.role,
      phoneAttempt: user.phone,
      meta,
      metadata: { revokedSessions },
    });

    return {
      message: 'Parol muvaffaqiyatli yangilandi',
      revokedSessions,
      ...(accessToken ? { accessToken } : {}),
    };
  }

  async updateAvatar(
    userId: string,
    avatarUrl: string,
    face: boolean,
    sid: string | null,
  ) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['company'],
    });

    if (!user || !user.isActive) {
      throw new NotFoundException('Foydalanuvchi topilmadi');
    }

    if (user.avatarUrl && user.avatarUrl !== avatarUrl) {
      deleteLocalUpload(user.avatarUrl);
    }

    user.avatarUrl = avatarUrl;
    const saved = await this.userRepo.save(user);
    this.announceProfile(saved.id);
    const accessToken = await this.signToken(saved, sid, face);
    await this.extendSession(sid, accessToken);

    return {
      accessToken,
      user: this.formatUser(saved),
    };
  }

  async removeAvatar(userId: string, face: boolean, sid: string | null) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['company'],
    });

    if (!user || !user.isActive) {
      throw new NotFoundException('Foydalanuvchi topilmadi');
    }

    deleteLocalUpload(user.avatarUrl);
    user.avatarUrl = null;
    const saved = await this.userRepo.save(user);
    this.announceProfile(saved.id);
    const accessToken = await this.signToken(saved, sid, face);
    await this.extendSession(sid, accessToken);

    return {
      accessToken,
      user: this.formatUser(saved),
    };
  }

  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, 10);
  }
}
