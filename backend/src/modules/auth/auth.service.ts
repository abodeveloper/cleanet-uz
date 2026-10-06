import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { deleteLocalUpload } from '../../common/utils/upload-files.util';
import {
  SecurityAuditEvent,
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
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { FaceAuthService } from '../face-auth/face-auth.service';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly companyAccess: CompanyAccessService,
    private readonly securityAudit: SecurityAuditService,
    private readonly securityAlert: SecurityAlertService,
    private readonly presence: UserPresenceService,
    private readonly faceAuth: FaceAuthService,
  ) {}

  private formatUser(user: User) {
    return {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role,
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
   */
  private async signToken(user: User, face: boolean) {
    return this.jwtService.signAsync({
      sub: user.id,
      companyId: user.companyId,
      role: user.role,
      fullName: user.fullName,
      ...(face ? { face: true } : {}),
    });
  }

  async login(dto: LoginDto, meta: ClientRequestMeta) {
    const user = await this.userRepo.findOne({
      where: { phone: dto.phone },
      relations: ['company'],
    });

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

    const isValid = await bcrypt.compare(dto.password, user.passwordHash);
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

    return this.completeLogin(user, meta, false, subscription);
  }

  /** Ikkinchi qadam: yuz sinovi o'tsa token beriladi. */
  async loginWithFace(
    challengeId: string,
    frames: { front?: Buffer; action?: Buffer },
    meta: ClientRequestMeta,
  ) {
    const user = await this.faceAuth.verifyChallenge(challengeId, frames, meta);
    // Sinov ochilgandan beri korxona yopilgan bo'lishi mumkin.
    const subscription = await this.assertCompanyOpen(user, meta);
    return this.completeLogin(user, meta, true, subscription);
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
  ) {
    const token = await this.signToken(user, face);

    const newDevice = await this.securityAudit.isNewDeviceLogin(
      user.id,
      meta.userAgent,
    );

    await this.securityAudit.record({
      event: SecurityAuditEvent.LOGIN_SUCCESS,
      success: true,
      companyId: user.companyId,
      actorId: user.id,
      actorRole: user.role,
      phoneAttempt: user.phone,
      meta,
      metadata: { newDevice, face },
    });

    await this.presence.touchNow(user.id);

    if (newDevice && user.companyId) {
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

  async updateProfile(userId: string, dto: UpdateProfileDto, face: boolean) {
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
    const accessToken = await this.signToken(saved, face);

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

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    meta: ClientRequestMeta,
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

    const isValid = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );
    if (!isValid) {
      throw new BadRequestException("Joriy parol noto'g'ri");
    }

    user.passwordHash = await this.hashPassword(dto.newPassword);
    await this.userRepo.save(user);

    await this.securityAudit.record({
      event: SecurityAuditEvent.PASSWORD_CHANGE,
      success: true,
      companyId: user.companyId,
      actorId: user.id,
      actorRole: user.role,
      phoneAttempt: user.phone,
      meta,
    });

    return { message: 'Parol muvaffaqiyatli yangilandi' };
  }

  async updateAvatar(userId: string, avatarUrl: string, face: boolean) {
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
    const accessToken = await this.signToken(saved, face);

    return {
      accessToken,
      user: this.formatUser(saved),
    };
  }

  async removeAvatar(userId: string, face: boolean) {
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
    const accessToken = await this.signToken(saved, face);

    return {
      accessToken,
      user: this.formatUser(saved),
    };
  }

  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, 10);
  }
}
